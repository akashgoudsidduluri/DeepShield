<div align="center">

# 🛡️ DeepShield

**Multimodal AI-manipulation detection — verify before you trust.**

Upload a suspicious image, video, or audio file and get an instant, unified
risk assessment powered by specialized deepfake-detection engines.

</div>

---

## What it does

DeepShield answers one question: **can this media be trusted?**

1. Upload any common image (`.jpg/.png/.webp/…`), video (`.mp4/.webm/.mov/…`),
   or audio (`.mp3/.wav/.ogg/…`) file — drag & drop or file picker.
2. The backend routes the file to the right detection engine automatically.
3. You get a single unified verdict: an animated 0–100 risk gauge
   (LOW / MEDIUM / HIGH), a plain-language summary, a per-model signal
   breakdown, media metadata, and risk-tiered security advice
   (e.g. *"do not make financial decisions based on this media — verify the
   source through an independent channel"*).

| Media type | Detection engine | Notes |
|---|---|---|
| Images | [BitMind](https://bitmind.ai) AI-generation detection | |
| Videos | BitMind video deepfake detection | longer timeouts |
| Audio | [Reality Defender](https://www.realitydefender.com) multi-model ensemble | per-model scores surfaced in the UI; **currently paused on this deployment** — Reality Defender's free plan blocks audio uploads (see Status below) |

Every image also gets DeepShield's own on-server check — **local forensics**
(`deepshield-backend/services/forensics.py`): camera metadata (EXIF) plus
JPEG error-level analysis (ELA), computed with Pillow + numpy and zero
external calls. It is **evidence only**: it never changes the risk score,
verdict, or confidence, and it is attached to the result even when the
provider fails. The UI shows it as "Local file forensics" inside the
"How the score was computed" panel, with the ELA image and a 4×4 grid of
region averages.

> DeepShield does **not** train its own models — it orchestrates
> state-of-the-art third-party detectors and translates their raw output
> into one clear, explainable assessment.

## Architecture

```
┌───────────────────────────── Freebuff / one port ─────────────────────────────┐
│                                                                              │
│  Browser ──► server.js (Express, PORT)                                       │
│                │  /analyze, /api/*  ──► proxy ──► FastAPI (uvicorn :8901)    │
│                │                                       │   deepshield-       │
│                └─ /  ──► Vite middleware               │   backend/main.py   │
│                   (React + Tailwind SPA)               │        │            │
│                                                        ▼        ▼            │
│                                              BitMind API   Reality Defender  │
└──────────────────────────────────────────────────────────────────────────────┘
```

- `deepshield/` — React 19 + Vite + Tailwind 4 frontend, plus `server.js`
  (single-port launcher: backend child process + API proxy + Vite middleware).
  The homepage runs one restrained motion system throughout — a
  dependency-free 2D canvas instrument in the hero (fine wireframe
  icosahedron, measurement ring, thin scan line, slow drift) plus a single
  GSAP + Lenis reveal preset (fade + 14px rise) on every section, with
  reduced-motion and static fallbacks. No Three.js, no mascot shapes, no
  bouncy effects. The numbers on the homepage are measured, not marketed:
  image verdicts 0.69–1.45 s live, BitMind free tier 100 req/month.
- `deepshield-backend/` — FastAPI backend: media-type detection, provider
  routing, response normalization (`risk_score`, `risk_level`, `prediction`,
  `signals`), local image forensics (`services/forensics.py`, Pillow +
  numpy, no new dependencies), upload size caps, streaming uploads.

## Quickstart

**Prerequisites:** Node.js 18+, Python 3.10+, and API keys for
[BitMind](https://bitmind.ai) and [Reality Defender](https://www.realitydefender.com).

```bash
# 1. Backend deps
pip install -r deepshield-backend/requirements.txt

# 2. Frontend deps
cd deepshield && npm install

# 3. API keys — put these in deepshield-backend/.env (never commit it)
#    BITMIND_API_KEY=...
#    REALITY_DEFENDER_API_KEY=...

# 4. Run everything (frontend + backend + proxy) on one port
npm start          # → http://localhost:3000
```

Frontend-only dev against a separately running backend:

```bash
uvicorn main:app --port 8000            # in deepshield-backend/
echo 'VITE_BACKEND_URL=http://127.0.0.1:8000' > deepshield/.env.local
npm run dev                             # in deepshield/
```

## Configuration

Frontend (`VITE_*`, set in `deepshield/.env.local`):

| Variable | Default | Purpose |
|---|---|---|
| `VITE_BACKEND_URL` | *(same origin)* | Backend base URL; leave empty when using `npm start` |

Backend (`deepshield-backend/.env`) — see
[backend README](deepshield-backend/README.md) for the full table:

| Variable | Required | Purpose |
|---|---|---|
| `BITMIND_API_KEY` | ✅ | Image/video detection |
| `REALITY_DEFENDER_API_KEY` | ✅ | Audio detection |
| `CORS_ORIGINS` | – | Extra allowed origins |
| `MAX_UPLOAD_MB` | – | Upload cap, default 100 |
| `RD_POLL_MAX_ATTEMPTS` / `RD_POLL_INTERVAL_MS` | – | Audio polling window, default ≈5 min |

## API

`POST /analyze` — multipart `file` field. Returns:

```jsonc
{
  "success": true,
  "media_type": "audio",
  "prediction": "LIKELY_MANIPULATED",   // LIKELY_AI_GENERATED | LIKELY_MANIPULATED | LIKELY_AUTHENTIC | INCONCLUSIVE
  "risk_score": 87.0,                   // 0–100, clamped
  "risk_level": "HIGH",                 // LOW <30 | MEDIUM <70 | HIGH
  "confidence": 87.0,
  "provider": "Reality Defender",
  "signals": [ { "name": "...", "value": "MANIPULATED", "score": 87.0 } ],
  "analysis_time": 4.21,
  "filename": "clip.mp3"
}
```

`POST /explain` — optional local Grad-CAM explanation for images. Returns the
local model's own `FAKE`/`REAL` verdict plus `heatmap` and `overlay` PNG data
URIs on the analysed image's frame:

```jsonc
{
  "success": true,
  "model_id": "honi05/deepfake-detection:efficientnet-b4-celebdf",
  "local_prediction": "FAKE",          // FAKE | REAL (local model only)
  "local_confidence": 87.4,             // uncalibrated sigmoid of the predicted class
  "heatmap": "data:image/png;base64,…",
  "overlay": "data:image/png;base64,…",
  "processing_time": 1.2,
  "limitations": ["…"]
}
```

It is deliberately independent of `/analyze`: the UI calls it only when the
user asks, and a failure there never changes the provider verdict or risk
score. See the [backend README](deepshield-backend/README.md) for the optional
ML install and the checkpoint download step.

Also: `GET /health`, `GET /` on the backend; everything is proxied
same-origin through the frontend port when using `npm start`.

## Project layout

```
deepshield/                 React frontend
  src/App.tsx               Upload → Analyzing → Results / Error state machine
  src/components/           UploadZone, FilePreview, AnalysisLoader, RiskMeter,
                            ResultSummary, SecurityRecommendation, AnalysisDetails, …
  src/components/HeroVisual.tsx  Lazy-loaded R3F shield hero (ShieldScene)
  src/motion/               GSAP + Lenis motion system (scrollProgress, motionSystem)
  src/services/analysisService.ts   POST /analyze + result mapping
deepshield-backend/         FastAPI backend
  main.py                   /analyze endpoint, upload limits, temp-file handling
  services/analyzer.py      provider routing + response normalization
  services/forensics.py     local image forensics (EXIF + JPEG ELA, Pillow+numpy)
  services/bitmind.py       BitMind image/video client
  services/reality_defender.py  Reality Defender audio client
  utils/media.py            extension/MIME media-type detection
  test_*.py                 pytest suite (backend: 105 passed, 3 pre-existing
                            Reality Defender config failures without a key)
```

## Status & scope

Working MVP: single-file analysis of images and videos end-to-end, with
local forensics on every image. **Audio is paused on this deployment:**
Reality Defender's free plan blocks audio uploads (`free-tier-restriction`,
HTTP 403 at the signed-URL step — see their changelog 2026-11-21), so audio
returns an error until a paid plan or a different audio provider is chosen.
**Grad-CAM heatmaps** cannot run on Render Free (torch + 72.8 MB weights +
≥1 GB RAM don't fit the 512 MB instance), so `/explain` forwards to a small
inference service on the user's own VM when `EXPLAIN_SERVICE_URL` is set
(see `deepshield-backend/explain-service/` — Render keeps the API, the VM
runs only the model, ~0 MB when idle). Without it, `/explain` returns
`model_unavailable` and the UI shows the lock instead of a fake heatmap.
BitMind images/video work live on the free tier (100 requests/month).

Not implemented (yet): analysis history/persistence, accounts, batch or
URL-based scanning, report export. Results are automated risk assessments —
**not** definitive proof of authenticity or manipulation.

## Disclaimer

DeepShield provides probabilistic detection and can produce false positives
and false negatives. Treat results as one signal among several, and verify
important media through independent trusted channels.
