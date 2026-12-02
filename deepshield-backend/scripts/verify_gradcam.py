"""One-off live check for the predicted-class Grad-CAM fix.

Run on the VM after `git pull` (the model path comes from the
DEEPSHIELD_MODEL_PATH env var the service uses):

    DEEPSHIELD_MODEL_PATH=/opt/deepshield-explain/models/best_model.pt \
        /opt/deepshield-explain/venv/bin/python scripts/verify_gradcam.py

Prints the prediction and the heatmap peak as fractions inside the analysed
face crop, so a corner blob (x or y near 0 or 1) is distinguishable from a
hotspot on the face. Not part of the test suite; the real-model pytest
covers the contract.
"""

import base64
import io
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import numpy as np
from PIL import Image

from services import gradcam_explainer as gx


def _hotspot(result, image) -> tuple:
    """Peak of the JET heatmap as fractions inside the analysed crop."""
    score = image[:, :, 0] - image[:, :, 2]  # JET: hot = red, cold = blue
    y, x = np.unravel_index(int(np.argmax(score)), score.shape)
    crop = result["analysed_crop"]
    fx = (x / image.shape[1] - crop["x"] / result["image_width"]) / (
        crop["width"] / result["image_width"]
    )
    fy = (y / image.shape[0] - crop["y"] / result["image_height"]) / (
        crop["height"] / result["image_height"]
    )
    return round(float(fx), 2), round(float(fy), 2)


def _heatmap_array(result):
    return np.asarray(
        Image.open(
            io.BytesIO(base64.b64decode(result["heatmap"].split(",", 1)[1]))
        ).convert("RGB")
    ).astype(float)


def main() -> None:
    sample = Path(__file__).resolve().parent.parent / "ai_image.png"
    result = gx.explain_image_file(str(sample))
    fx, fy = _hotspot(result, _heatmap_array(result))
    print(
        f"pred={result['local_prediction']} fake%={result['fake_probability']} "
        f"hotspot_in_crop x={fx:.2f} y={fy:.2f} "
        "(0,0)=top-left of crop, (1,1)=bottom-right"
    )

    # Flip test: if the hotspot mirrors (x -> 1-x) it follows the image
    # content; if it stays in the same corner it is a positional artefact
    # of the model/map, not evidence about the image.
    flipped_path = Path("/tmp/ai_image_flipped.png")
    Image.open(sample).transpose(Image.FLIP_LEFT_RIGHT).save(flipped_path)
    flipped = gx.explain_image_file(str(flipped_path))
    fx2, fy2 = _hotspot(flipped, _heatmap_array(flipped))
    print(
        f"flipped: pred={flipped['local_prediction']} "
        f"fake%={flipped['fake_probability']} "
        f"hotspot_in_crop x={fx2:.2f} y={fy2:.2f}"
    )


if __name__ == "__main__":
    main()
