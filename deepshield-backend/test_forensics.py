"""Tests for local image forensics (services/forensics.py) and its wiring
into services/analyzer.py analyze_file.

Forensics is evidence only: it must never change the risk score, verdict,
or confidence. All fixtures are built locally with Pillow — no provider
calls, no network, no API credits.
"""

import asyncio
import io
import time

import numpy as np
import pytest
from fastapi import HTTPException
from PIL import Image, ImageDraw

from services.analyzer import analyze_file
from services.bitmind import ProviderError
from services.forensics import analyze_image_forensics


FIXTURE_JPG = "test.jpg"  # actually a PNG (1920x1080, no EXIF)


def _photo_like(width: int = 800, height: int = 600, seed: int = 7) -> Image.Image:
    """Deterministic photo-like image: gradient + shapes + sensor noise."""
    rng = np.random.default_rng(seed)
    arr = np.zeros((height, width, 3), dtype=np.uint8)
    for y in range(height):
        arr[y, :, 0] = int(30 + 120 * y / height)
        arr[y, :, 1] = int(90 + 60 * (1 - y / height))
        arr[y, :, 2] = 140
    arr = arr + rng.integers(0, 18, (height, width, 3)).astype(np.uint8)
    image = Image.fromarray(arr)
    draw = ImageDraw.Draw(image)
    draw.ellipse([100, 100, 350, 400], fill=(200, 60, 60))
    draw.rectangle([450, 250, 700, 450], fill=(60, 180, 90))
    draw.polygon(
        [(300, 500), (500, 480), (650, 580), (250, 580)],
        fill=(220, 200, 40),
    )
    return image


def _jpeg_bytes(image: Image.Image, quality: int = 95, exif=None) -> bytes:
    buffer = io.BytesIO()
    kwargs = {"format": "JPEG", "quality": quality}
    if exif is not None:
        kwargs["exif"] = exif
    image.save(buffer, **kwargs)
    return buffer.getvalue()


def _write(tmp_path, name: str, data: bytes) -> str:
    path = tmp_path / name
    path.write_bytes(data)
    return str(path)


class TestExif:
    def test_exif_tags_extracted_from_jpeg(self, tmp_path):
        exif = Image.Exif()
        exif[271] = "TestCamera"  # Make
        exif[272] = "TC-100"  # Model
        exif[305] = "TestSoft 1.0"  # Software
        exif[36867] = "2026:12:01 10:00:00"  # DateTimeOriginal
        path = _write(
            tmp_path, "with_exif.jpg",
            _jpeg_bytes(_photo_like(), quality=95, exif=exif),
        )

        result = analyze_image_forensics(path)

        assert result["available"] is True
        assert result["format"] == "JPEG"
        assert result["exif"]["present"] is True
        tags = result["exif"]["tags"]
        assert tags["Make"] == "TestCamera"
        assert tags["Model"] == "TC-100"
        assert tags["Software"] == "TestSoft 1.0"
        assert tags["DateTimeOriginal"] == "2026:12:01 10:00:00"
        assert any("TestCamera" in s for s in result["signals"])

    def test_absent_exif_is_reported_neutrally(self, tmp_path):
        path = _write(tmp_path, "no_exif.jpg", _jpeg_bytes(_photo_like()))

        result = analyze_image_forensics(path)

        assert result["available"] is True
        assert result["exif"]["present"] is False
        assert result["exif"]["tags"] == {}
        assert any(
            "No EXIF metadata found" in s and "proves nothing" in s
            for s in result["signals"]
        )


class TestEla:
    def test_ela_runs_on_fixture_with_sane_stats(self):
        start = time.perf_counter()
        result = analyze_image_forensics(FIXTURE_JPG)
        elapsed = time.perf_counter() - start

        assert result["available"] is True
        assert result["format"] == "PNG"
        assert result["width"] == 1920
        assert result["height"] == 1080
        ela = result["ela"]
        assert 0 <= ela["mean"] < 50
        assert 0 <= ela["std"] < 50
        assert ela["max"] >= ela["mean"]
        assert len(ela["grid"]) == 4
        assert all(len(row) == 4 for row in ela["grid"])
        assert ela["signal"] in ("none", "localized")
        assert ela["thumbnail"] is None or (
            ela["thumbnail"].startswith("data:image/png;base64,")
            and len(ela["thumbnail"]) <= 100_000
        )
        # A 1920x1080 upload must stay well under the 2s budget.
        assert elapsed < 2.0

    def test_ela_distinguishes_spliced_from_untouched(self, tmp_path):
        base = _photo_like()
        clean = _write(tmp_path, "clean.jpg", _jpeg_bytes(base, quality=95))

        # Untouched content, compressed twice: no region should stand out.
        recompressed = _write(
            tmp_path, "recomp.jpg",
            _jpeg_bytes(Image.open(io.BytesIO(_jpeg_bytes(base, 95))), 90),
        )

        # Spliced: a region from a donor saved at low quality (q50) is
        # pasted into the q95 base, and the composite is saved losslessly
        # so both compression histories survive to the ELA re-save.
        rng = np.random.default_rng(3)
        donor = Image.fromarray(
            rng.integers(0, 255, (200, 200, 3)).astype(np.uint8)
        )
        donor = Image.open(io.BytesIO(_jpeg_bytes(donor, quality=50)))
        spliced_image = Image.open(io.BytesIO(_jpeg_bytes(base, 95))).convert("RGB")
        spliced_image.paste(donor, (450, 80))  # rows 0-1, cols 2-3 of the grid
        spliced_path = str(tmp_path / "spliced.png")
        spliced_image.save(spliced_path, format="PNG")

        clean_result = analyze_image_forensics(clean)
        recomp_result = analyze_image_forensics(recompressed)
        spliced_result = analyze_image_forensics(spliced_path)

        assert clean_result["ela"]["signal"] == "none"
        assert clean_result["ela"]["hotspots"] == []
        assert recomp_result["ela"]["signal"] == "none"
        assert recomp_result["ela"]["hotspots"] == []

        assert spliced_result["ela"]["signal"] == "localized"
        hotspots = {
            (h["row"], h["col"]) for h in spliced_result["ela"]["hotspots"]
        }
        # The pasted 200x200 region covers grid rows 0-1, cols 2-3.
        assert hotspots & {(0, 2), (0, 3), (1, 2), (1, 3)}
        assert any(
            "hint of inconsistent compression" in s
            for s in spliced_result["signals"]
        )


class TestFailureModes:
    def test_corrupt_file_returns_available_false(self, tmp_path):
        path = _write(tmp_path, "corrupt.jpg", b"this is not an image")

        result = analyze_image_forensics(path)

        assert result == {
            "available": False,
            "reason": (
                "Local forensics could not read this file "
                "(unsupported or damaged image)."
            ),
        }

    def test_missing_file_returns_available_false(self):
        result = analyze_image_forensics("/tmp/does-not-exist-12345.jpg")

        assert result["available"] is False
        assert result["reason"]

    def test_never_raises_on_garbage_input(self, tmp_path):
        path = _write(tmp_path, "empty.jpg", b"")

        # Must return a dict, not raise, whatever the input is.
        result = analyze_image_forensics(path)

        assert isinstance(result, dict)
        assert result["available"] is False


class TestAnalyzerWiring:
    # analyze_file is async; the suite has no async-test plugin, so drive
    # it with asyncio.run() instead of async test functions.
    def test_forensics_present_in_analyze_file_for_image(
        self, monkeypatch
    ):
        # Canned BitMind payload: confidence 0.866, not AI -> risk 13.4.
        monkeypatch.setattr(
            "services.analyzer.analyze_image",
            lambda file_path, filename: {"isAI": False, "confidence": 0.866},
        )

        payload = asyncio.run(analyze_file(FIXTURE_JPG, "test.jpg", "image"))

        # Provider scoring is untouched by forensics.
        assert payload["risk_score"] == 13.4
        assert payload["prediction"] == "LIKELY_AUTHENTIC"
        assert payload["provider"] == "BitMind"

        forensics = payload["forensics"]
        assert forensics["available"] is True
        assert forensics["format"] == "PNG"
        assert forensics["width"] == 1920
        assert forensics["ela"]["mean"] >= 0
        assert forensics["signals"]
        assert all(isinstance(s, str) and s for s in forensics["signals"])

    def test_forensics_survives_provider_failure(self, monkeypatch):
        def _fail(file_path, filename):
            raise ProviderError(
                method="POST",
                url="https://api.bitmind.ai/detect-image",
                status_code=500,
                file=filename,
                body="Internal Server Error",
            )

        monkeypatch.setattr("services.analyzer.analyze_image", _fail)

        with pytest.raises(HTTPException) as exc_info:
            asyncio.run(analyze_file(FIXTURE_JPG, "test.jpg", "image"))

        assert exc_info.value.status_code == 424
        forensics = exc_info.value.detail["forensics"]
        assert forensics["available"] is True
        assert forensics["format"] == "PNG"

    def test_forensics_survives_missing_key_error(self, monkeypatch):
        # A missing BITMIND_API_KEY raises RuntimeError before any HTTP
        # call; that must still surface as a sanitized 424 carrying the
        # local forensics, never a bare 500 that discards them.
        def _fail(file_path, filename):
            raise RuntimeError("BITMIND_API_KEY is not configured")

        monkeypatch.setattr("services.analyzer.analyze_image", _fail)

        with pytest.raises(HTTPException) as exc_info:
            asyncio.run(analyze_file(FIXTURE_JPG, "test.jpg", "image"))

        assert exc_info.value.status_code == 424
        detail = exc_info.value.detail
        assert detail["provider"] == "BitMind"
        assert "API key" in detail["message"]
        assert "BITMIND_API_KEY" not in detail["message"]
        forensics = detail["forensics"]
        assert forensics["available"] is True
        assert forensics["format"] == "PNG"

    def test_no_forensics_for_video_or_audio(self, monkeypatch):
        monkeypatch.setattr(
            "services.analyzer.analyze_video",
            lambda file_path, filename: {"isAI": False, "confidence": 0.9},
        )

        payload = asyncio.run(
            analyze_file("test_ai.mp4", "test_ai.mp4", "video")
        )

        assert "forensics" not in payload
        assert payload["risk_score"] == 10.0
