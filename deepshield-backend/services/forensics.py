"""Local file forensics for images: EXIF/metadata + JPEG error-level analysis.

This is DeepShield's own analysis — it runs entirely on this server with
Pillow + numpy, calls no external provider, and costs nothing per request.
It is EVIDENCE ONLY: it never changes the risk score, verdict, or
confidence, which still come from the provider (BitMind).

Design constraints:
- Pure Pillow + numpy. No torch, no opencv, no new dependencies, so it
  runs on the Render Free tier alongside the existing Pillow install.
- Never raises. Any failure (corrupt file, unsupported format, unexpected
  Pillow behaviour) returns {"available": False, "reason": ...}.
- Fast: ELA work is done on a copy downscaled to at most 800 px on the
  long edge, so a typical upload finishes well under 2 seconds.
- Honest wording throughout. ELA is a hint of inconsistent compression,
  never proof of fakery; absent EXIF is a neutral observation, never proof
  of AI generation. Every "signal" string is strictly true of what was
  measured.
"""

import base64
import io
import logging

import numpy as np
from PIL import Image
from PIL.ExifTags import TAGS

logger = logging.getLogger(__name__)

# Long edge of the working copy used for ELA. Keeps the numpy diff cheap
# and bounds memory on large uploads.
_MAX_ELA_EDGE = 800

# JPEG quality used for the ELA re-save.
_ELA_QUALITY = 90

# Width of the ELA thumbnail shown in the UI.
_MAX_THUMBNAIL_WIDTH = 480

# The thumbnail is inlined as a base64 data URI; keep the whole string
# under ~100 KB so the /analyze response stays small.
_MAX_THUMBNAIL_CHARS = 100_000

# Grid resolution for the ELA block means.
_GRID_ROWS = 4
_GRID_COLS = 4

# A block is a hotspot only when it is an outlier among the 16 block means
# AND large in absolute terms, so uniform images (clean or noisy) and
# near-lossless recompressions do not flag. A pasted region carries a
# different compression history from its surroundings, which shows up as
# exactly this kind of block-level outlier.
_HOTSPOT_Z_SCORE = 2.0
_HOTSPOT_MIN_MEAN = 4.0

# EXIF tags surfaced to the UI, in display order. Tag 34853 (GPSInfo) is
# reported as presence-only: coordinates are location data and are never
# surfaced or stored.
_EXIF_TAGS = (
    (271, "Make"),
    (272, "Model"),
    (305, "Software"),
    (306, "DateTime"),
    (36867, "DateTimeOriginal"),
    (36868, "DateTimeDigitized"),
    (315, "Artist"),
    (33434, "ExposureTime"),
    (33437, "FNumber"),
    (34855, "ISOSpeedRatings"),
    (37386, "FocalLength"),
    (42036, "LensModel"),
    (40961, "ColorSpace"),
    (274, "Orientation"),
)


def _safe_exif_value(value) -> str:
    """Render an EXIF value as a short, JSON-safe string."""
    try:
        if isinstance(value, bytes):
            text = value.decode("utf-8", errors="ignore").strip("\x00").strip()
        elif isinstance(value, tuple):
            text = ", ".join(_safe_exif_value(v) for v in value[:4])
            if len(value) > 4:
                text += ", …"
        elif hasattr(value, "numerator") and hasattr(value, "denominator"):
            # IFDRational: render as a plain float.
            text = f"{float(value):.4g}"
        else:
            text = str(value)
    except Exception:
        return ""
    return text[:120].strip()


def _extract_exif(image: Image.Image) -> dict:
    """Read EXIF tags from an open Pillow image.

    Returns {"present": bool, "tags": {label: value}, "gps_present": bool}.
    Absent/empty EXIF is a normal outcome, not an error.
    """
    result = {"present": False, "tags": {}, "gps_present": False}
    try:
        exif = image.getexif()
    except Exception:
        return result
    if not exif:
        return result

    tags = {}
    for tag_id, label in _EXIF_TAGS:
        try:
            value = exif.get(tag_id)
        except Exception:
            continue
        if value is None:
            continue
        text = _safe_exif_value(value)
        if text:
            tags[label] = text

    gps_present = False
    try:
        gps = exif.get(34853)
        gps_present = bool(gps)
    except Exception:
        gps_present = False

    result["present"] = bool(tags) or gps_present
    result["tags"] = tags
    result["gps_present"] = gps_present
    return result


def _ela_thumbnail(diff: np.ndarray) -> str | None:
    """Amplified ELA difference image as a base64 PNG data URI.

    The raw difference is small, so it is amplified (x10) and rendered in
    grayscale. Width is reduced until the data URI fits the size budget.
    Returns None if encoding fails.
    """
    amplified = np.clip(diff * 10.0, 0, 255).astype(np.uint8)
    for width in (_MAX_THUMBNAIL_WIDTH, 360, 240, 160):
        try:
            thumb = Image.fromarray(amplified, mode="L")
            scale = width / thumb.width
            height = max(1, int(round(thumb.height * scale)))
            thumb = thumb.resize((width, height), Image.LANCZOS)
            buffer = io.BytesIO()
            thumb.save(buffer, format="PNG", optimize=True)
            data_uri = (
                "data:image/png;base64,"
                + base64.b64encode(buffer.getvalue()).decode("ascii")
            )
            if len(data_uri) <= _MAX_THUMBNAIL_CHARS:
                return data_uri
        except Exception:
            continue
    return None


def _error_level_analysis(image: Image.Image) -> dict:
    """JPEG error-level analysis on a downscaled RGB copy.

    Re-saves at quality 90 and measures the per-pixel absolute difference
    against the working copy. Returns stats, a 4x4 grid of block means,
    hotspot blocks, and a thumbnail data URI.
    """
    work = image.convert("RGB")
    if max(work.width, work.height) > _MAX_ELA_EDGE:
        scale = _MAX_ELA_EDGE / max(work.width, work.height)
        work = work.resize(
            (max(1, int(round(work.width * scale))),
             max(1, int(round(work.height * scale)))),
            Image.LANCZOS,
        )

    buffer = io.BytesIO()
    work.save(buffer, format="JPEG", quality=_ELA_QUALITY)
    buffer.seek(0)
    resaved = Image.open(buffer).convert("RGB")

    original = np.asarray(work, dtype=np.float32)
    recompressed = np.asarray(resaved, dtype=np.float32)
    diff = np.abs(original - recompressed).mean(axis=2)

    mean = float(diff.mean())
    std = float(diff.std())
    maximum = float(diff.max())

    rows, cols = diff.shape
    grid = []
    for r in range(_GRID_ROWS):
        row_vals = []
        for c in range(_GRID_COLS):
            block = diff[
                r * rows // _GRID_ROWS:(r + 1) * rows // _GRID_ROWS,
                c * cols // _GRID_COLS:(c + 1) * cols // _GRID_COLS,
            ]
            row_vals.append(round(float(block.mean()), 1) if block.size else 0.0)
        grid.append(row_vals)

    threshold = _HOTSPOT_MIN_MEAN
    block_values = [v for row in grid for v in row]
    block_mean = float(np.mean(block_values)) if block_values else 0.0
    block_std = float(np.std(block_values)) if block_values else 0.0
    if block_std > 0:
        threshold = max(
            _HOTSPOT_MIN_MEAN,
            block_mean + _HOTSPOT_Z_SCORE * block_std,
        )
    hotspots = [
        {"row": r, "col": c, "mean": grid[r][c]}
        for r in range(_GRID_ROWS)
        for c in range(_GRID_COLS)
        if grid[r][c] > threshold
    ]

    return {
        "mean": round(mean, 2),
        "max": round(maximum, 2),
        "std": round(std, 2),
        "grid": grid,
        "grid_max": max(block_values) if block_values else 0.0,
        "hotspot_threshold": round(threshold, 2),
        "hotspots": hotspots,
        "signal": "localized" if hotspots else "none",
        "thumbnail": _ela_thumbnail(diff),
    }


def analyze_image_forensics(file_path: str) -> dict:
    """Run local forensics on an image file.

    Returns a JSON-safe dict. On any failure returns
    {"available": False, "reason": "<short honest reason>"} and never raises.
    """
    try:
        with Image.open(file_path) as image:
            image.load()
            fmt = (image.format or "unknown").upper()
            width, height = image.size
            mode = image.mode
            exif = _extract_exif(image)
            ela = _error_level_analysis(image)
    except Exception as error:
        logger.info("local forensics unavailable for %s: %s", file_path, error)
        return {
            "available": False,
            "reason": (
                "Local forensics could not read this file "
                "(unsupported or damaged image)."
            ),
        }

    signals = [f"{fmt} image, {width} × {height} pixels."]

    if exif["present"]:
        camera = []
        if exif["tags"].get("Make"):
            camera.append(exif["tags"]["Make"])
        if exif["tags"].get("Model"):
            camera.append(exif["tags"]["Model"])
        if camera:
            signals.append(
                "Camera metadata (EXIF) present: " + " ".join(camera) + "."
            )
        else:
            signals.append("EXIF metadata present in this file.")
        if exif["tags"].get("DateTimeOriginal"):
            signals.append(
                "Recorded creation date: "
                f"{exif['tags']['DateTimeOriginal']}."
            )
        if exif["tags"].get("Software"):
            signals.append(
                "Software recorded in metadata: "
                f"{exif['tags']['Software']}."
            )
        if exif["gps_present"]:
            signals.append(
                "GPS location data is present in the metadata "
                "(coordinates are not shown)."
            )
    else:
        signals.append(
            "No EXIF metadata found in this file. That is common for "
            "AI-generated images and for images whose metadata was "
            "stripped, and on its own it proves nothing."
        )

    if fmt != "JPEG":
        signals.append(
            f"This file is a {fmt}, not a JPEG, so it was never "
            "JPEG-compressed. The error-level check below measures how "
            "it responds to a first JPEG save, which is less "
            "informative than for a JPEG."
        )

    signals.append(
        "Error-level analysis (re-saving at JPEG quality 90): average "
        f"pixel difference {ela['mean']}, highest region average "
        f"{ela['grid_max']}."
    )
    if ela["hotspots"]:
        locations = ", ".join(
            f"row {h['row'] + 1}, column {h['col'] + 1}"
            for h in ela["hotspots"]
        )
        signals.append(
            f"Region(s) at {locations} compress very differently from "
            "the rest of the image — a hint of inconsistent compression "
            "(local editing or splicing), not proof of fakery."
        )
    else:
        signals.append(
            "Compression error is fairly even across the image; "
            "no region stands out."
        )

    return {
        "available": True,
        "format": fmt,
        "width": width,
        "height": height,
        "mode": mode,
        "exif": exif,
        "ela": ela,
        "signals": signals,
    }
