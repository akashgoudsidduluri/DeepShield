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


def main() -> None:
    sample = Path(__file__).resolve().parent.parent / "ai_image.png"
    result = gx.explain_image_file(str(sample))
    image = np.asarray(
        Image.open(
            io.BytesIO(base64.b64decode(result["heatmap"].split(",", 1)[1]))
        ).convert("RGB")
    ).astype(float)
    score = image[:, :, 0] - image[:, :, 2]  # JET: hot = red, cold = blue
    y, x = np.unravel_index(int(np.argmax(score)), score.shape)
    crop = result["analysed_crop"]
    fx = (x / image.shape[1] - crop["x"] / result["image_width"]) / (
        crop["width"] / result["image_width"]
    )
    fy = (y / image.shape[0] - crop["y"] / result["image_height"]) / (
        crop["height"] / result["image_height"]
    )
    print(
        f"pred={result['local_prediction']} fake%={result['fake_probability']} "
        f"hotspot_in_crop x={fx:.2f} y={fy:.2f} "
        "(0,0)=top-left of crop, (1,1)=bottom-right"
    )


if __name__ == "__main__":
    main()
