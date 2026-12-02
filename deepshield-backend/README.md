# DeepShield API

FastAPI backend that classifies an uploaded image / video / audio file and routes
it to the appropriate deepfake-detection provider.

## Setup

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

## Environment variables

Copy these into a local `.env` file (never commit it):

| Variable | Required | Purpose |
|---|---|---|
| `BITMIND_API_KEY` | Yes | BitMind deepfake detection for images and videos |
| `REALITY_DEFENDER_API_KEY` | Yes | Reality Defender audio deepfake detection |
| `CORS_ORIGINS` | No | Comma-separated allowed origins (defaults to localhost:5173/3000) |
| `MAX_UPLOAD_MB` | No | Upload size cap in MB (default `100`) |
| `RD_POLL_MAX_ATTEMPTS` | No | Reality Defender poll attempts (default `150` ≈ 5 min) |
| `RD_POLL_INTERVAL_MS` | No | Reality Defender poll interval in ms (default `2000`) |
| `RATE_LIMIT_MAX_REQUESTS` | No | Analyses allowed per client per window (default `30`) |
| `RATE_LIMIT_WINDOW_SECONDS` | No | Rate-limit window length (default `600`) |
| `RATE_LIMIT_MAX_CONCURRENT` | No | Analyses allowed to run at once (default `3`) |

`/analyze` returns `429` with a `Retry-After` header when a client exceeds the
request budget or when too many analyses are already running. Counters are
in-process, so they are per-worker: a multi-worker or multi-instance deployment
needs a shared store instead.

## Local forensics (images only, no new dependencies)

`services/forensics.py` runs on every image upload, before the provider call,
using only Pillow + numpy (already in `requirements.txt`). It returns a
`forensics` object on the `/analyze` success payload — and on the `424`
provider-error detail, so the evidence survives a provider outage:

- **EXIF/metadata**: format, dimensions, mode, camera/software/date tags as
  found (absent EXIF is reported neutrally, never as proof of AI generation;
  GPS is presence-only, coordinates are never surfaced).
- **JPEG error-level analysis (ELA)**: the image is re-saved at JPEG quality
  90 on a ≤800 px copy; per-pixel difference gives mean/max/std, a 4×4 grid
  of region averages, hotspot blocks (>2σ outlier and ≥4.0), and an amplified
  base64 PNG thumbnail (≤100 KB). ELA is a hint of inconsistent compression,
  never proof of fakery.
- **Evidence only**: forensics never changes the risk score, verdict, or
  confidence — BitMind remains the scorer.

The module is imported lazily, so the app still boots (and `/explain` still
answers) on installs without numpy: a missing import just means forensics
reports `available: false`.

## Visual explanations (`POST /explain`, optional)

Separate from `/analyze`: a local EfficientNet-B4 face classifier produces a
genuine Grad-CAM heatmap (`honi05/deepfake-detection`, MIT, Celeb-DF v2 face
crops). The provider flow is untouched — a missing checkpoint or a failed
inference only affects this endpoint.

```bash
pip install -r requirements.txt -r requirements-gradcam.txt
python3 scripts/download_model.py   # 72.8 MB, public, no token required
```

Weights are never committed (see `.gitignore`) and are loaded once per process
on the first request. Without the ML extras installed, `POST /explain` returns
`503 model_unavailable` and the rest of the API behaves exactly as before.

The model's own prediction (`FAKE`/`REAL`) is reported separately from the
provider verdict and never replaces it. The heatmap is drawn for the
predicted class — the FAKE logit, or its negation for a REAL verdict — so a
confident REAL image highlights the face instead of stretching a nearly-flat
fake-evidence map into a corner blob. Measured on 1 vCPU / 1.9 GB: ~1.0 s
torch import, ~1.4 s model load, ~0.5-2 s per image, ~750 MB peak RSS.

### Deploying `/explain` on Render

Pillow and numpy are now in `requirements.txt`, so the Pillow 503 is gone,
but a real heatmap still needs all three of these — do not enable it on
Render Free (512 MB), which is below the ~750 MB peak:

1. Build command: `pip install -r requirements.txt -r requirements-gradcam.txt && python3 scripts/download_model.py`
2. The 72.8 MB checkpoint (`models/best_model.pt`, downloaded, never committed)
3. At least 1 GB RAM

Without them, `POST /explain` returns `503 model_unavailable` and `/health`
reports `explain_available: false` with the missing pieces named.

### Split deployment: Render keeps the API, the VM runs the model

Render Free cannot hold the model, so the recommended deployment splits the
work: the public `POST /explain` endpoint stays on Render, and the torch
inference runs on the user's own Azure VM (2 GiB RAM) as a minimal service
(`explain-service/`, ~750 MB peak only while a request is running, ~0 MB
when idle). The frontend needs no change — the locked card clears itself
once `/explain` returns a real heatmap.

1. On the VM, paste `explain-service/install.sh` into Azure Portal ->
   VM `antseed-gateway` -> Run command -> RunShellScript. It frees RAM,
   clones the repo, installs the service, downloads the weights, generates
   a shared secret, installs the systemd socket-activated service and adds
   the Caddy route `https://akash-antseed.duckdns.org/explain/*`. See
   `explain-service/README.md` for the full steps and troubleshooting.
2. Set the two Render env vars below on `deepshield-backend` and redeploy.

| Variable | Required | Purpose |
|---|---|---|
| `EXPLAIN_SERVICE_URL` | No | Base URL of the VM inference service, e.g. `https://akash-antseed.duckdns.org/explain`. When set, `POST /explain` forwards the image there; when unset, it runs locally exactly as before. |
| `EXPLAIN_SERVICE_KEY` | No | Shared secret the VM service checks (`X-Explain-Key`). Must match the secret `install.sh` printed. |

Failure mapping: a remote 4xx (e.g. `no_face_detected` 422) passes through
unchanged; a remote 5xx / unreachable / timeout becomes `503
model_unavailable` with an honest reason, never a stack trace. `/health`
reports `explain_available: true` only when the remote answers (probed at
most once a minute, 1 s budget); without the URL it reports the local
availability as before.

| Variable | Required | Purpose |
|---|---|---|
| `DEEPSHIELD_MODEL_PATH` | No | Checkpoint path (default `models/best_model.pt`) |
| `DEEPSHIELD_EXPLANATION_MAX_SIDE` | No | Max overlay/heatmap edge in px (default `1024`) |
| `DEEPSHIELD_MAX_PIXELS` / `DEEPSHIELD_MAX_IMAGE_SIDE` | No | Input guardrails (defaults 40 MP / 12000 px) |
| `EXPLAIN_RATE_LIMIT_MAX_REQUESTS` / `EXPLAIN_RATE_LIMIT_WINDOW_SECONDS` | No | Separate budget for `/explain` (default 20 / 600 s) |
| `DEEPSHIELD_GRADCAM_LOCK_TIMEOUT` | No | Seconds to wait for the inference lock (default `20`, then `429`) |

Error codes returned in `detail.code`: `model_unavailable` (503),
`no_face_detected` (422), `invalid_image` / `unsupported_format` (400),
`image_too_large` (413), `inference_failed` (500), `busy` (429).

The frontend reads its backend URL from `VITE_BACKEND_URL` (see `deepshield/README.md`).
