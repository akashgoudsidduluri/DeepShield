"""Minimal Grad-CAM inference service for the DeepShield split deployment.

This is the VM half of ``POST /explain``: Render keeps the public endpoint,
rate limit and response contract, and this service does exactly one thing —
run the torch model and return the heatmap. It reuses
``services/gradcam_explainer.py`` from the repo (imported, never forked), so
the model, the Grad-CAM math and the response shape stay identical to the
local path.

Contract (internal, service-to-service — not a public API):
* ``POST /infer`` — raw image bytes in the body, ``X-Filename`` for the
  suffix, ``X-Explain-Key`` for the shared secret. Returns exactly what
  ``explain_image_file`` produces on success; on failure returns
  ``{"code", "message"}`` with the same status code ``POST /explain`` uses.
* ``GET /health`` — ``{"status": "ok", ...}``. Never imports torch and never
  loads the model, so it answers fast even on a cold process.

Memory discipline (the VM has 2 GiB and already runs the Antseed gateway):
* The model loads lazily on the first ``/infer`` — importing this module
  touches no torch, numpy or weights, so ``/health`` and the boot itself are
  cheap.
* Idle exit: when ``DEEPSHIELD_EXPLAIN_IDLE_SECONDS`` is set (the systemd
  unit sets 120), a watchdog thread exits the process after that many seconds
  with no ``/infer`` request and no inference in flight. systemd socket
  activation restarts it on the next request, so the VM holds ~0 MB for this
  service when idle. ``/health`` probes do NOT reset the idle timer, or the
  Render keep-alive would keep the model resident forever.
"""

from __future__ import annotations

import logging
import os
import sys
import tempfile
import threading
import time
import uuid
from pathlib import Path
from typing import Any, Dict, Optional

# The repo layout is preserved on the VM (clone of DeepShield), so the
# backend directory is the parent of this file's directory.
_BACKEND_DIR = Path(__file__).resolve().parent.parent

if str(_BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(_BACKEND_DIR))

from fastapi import FastAPI, Request  # noqa: E402
from fastapi.responses import JSONResponse  # noqa: E402

logger = logging.getLogger(__name__)

app = FastAPI(
    title="DeepShield Explain Service",
    version="1.0.0",
)

# ---------------------------------------------------------------------------
# Lazy explainer import: this module must import and serve /health even on a
# host without torch/numpy/Pillow installed.
# ---------------------------------------------------------------------------

_explainer_module: Optional[Any] = None
_explainer_import_error: Optional[str] = None


class _MissingModelError(Exception):
    """Stand-in for ExplainError when the explainer module cannot be imported.

    Carries the same code/message/status_code attributes so the endpoint's
    error mapping works without a torch install.
    """

    def __init__(self, message: str) -> None:
        super().__init__(message)
        self.code = "model_unavailable"
        self.message = message
        self.status_code = 503


def _explainer():
    """Import services.gradcam_explainer once, or raise _MissingModelError."""

    global _explainer_module, _explainer_import_error

    if _explainer_module is not None:
        return _explainer_module

    if _explainer_import_error is not None:
        raise _MissingModelError(
            "The visual-explanation model is not installed on this server."
        )

    try:
        import importlib

        _explainer_module = importlib.import_module("services.gradcam_explainer")
        return _explainer_module
    except Exception as error:  # pragma: no cover - depends on host packages
        _explainer_import_error = f"{type(error).__name__}: {error}"
        raise _MissingModelError(
            "The visual-explanation model is not installed on this server."
        ) from error


# ---------------------------------------------------------------------------
# Idle exit: ~0 MB when idle, socket activation restarts on the next request.
# ---------------------------------------------------------------------------

_last_infer_at = time.monotonic()
_inflight = 0
_state_lock = threading.Lock()


def _note_infer_start() -> None:
    global _inflight
    with _state_lock:
        _inflight += 1


def _note_infer_end() -> None:
    global _inflight, _last_infer_at
    with _state_lock:
        _inflight -= 1
        _last_infer_at = time.monotonic()


def _idle_watchdog(idle_seconds: float) -> None:
    while True:
        time.sleep(10)

        with _state_lock:
            idle_for = time.monotonic() - _last_infer_at
            busy = _inflight > 0

        if not busy and idle_for > idle_seconds:
            logger.info(
                "explain service idle for %.0fs, exiting for socket activation",
                idle_for,
            )
            # Flush logs, then exit the whole process. systemd's socket unit
            # keeps listening on 127.0.0.1:8380 and starts us again.
            sys.stdout.flush()
            sys.stderr.flush()
            os._exit(0)


def _maybe_start_watchdog() -> None:
    configured = os.getenv("DEEPSHIELD_EXPLAIN_IDLE_SECONDS", "").strip()

    if not configured:
        return

    try:
        idle_seconds = float(configured)
    except ValueError:
        logger.warning("ignoring invalid DEEPSHIELD_EXPLAIN_IDLE_SECONDS=%r", configured)
        return

    if idle_seconds <= 0:
        return

    thread = threading.Thread(
        target=_idle_watchdog,
        args=(idle_seconds,),
        daemon=True,
        name="explain-idle-watchdog",
    )
    thread.start()


_maybe_start_watchdog()


# ---------------------------------------------------------------------------
# Auth: shared secret, checked only when one is configured.
# ---------------------------------------------------------------------------


def _expected_key() -> str:
    return os.getenv("EXPLAIN_SERVICE_KEY", "").strip()


def _authorized(request: Request) -> bool:
    expected = _expected_key()

    if not expected:
        # No secret configured (dev only): the install script always sets one.
        logger.warning("EXPLAIN_SERVICE_KEY is not set; /infer is unauthenticated")
        return True

    return request.headers.get("X-Explain-Key", "") == expected


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------


@app.get("/health")
def health():
    """Fast and torch-free: availability is checked without importing torch."""

    try:
        module = _explainer()
        availability = module.explain_availability()
    except Exception:
        availability = {"available": False, "reason": "explainer not installed"}

    return {
        "status": "ok",
        "service": "deepshield-explain",
        "model_available": bool(availability.get("available")),
        "model_unavailable_reason": availability.get("reason"),
    }


@app.post("/infer")
async def infer(request: Request):
    """Run Grad-CAM on the raw image bytes in the request body."""

    if not _authorized(request):
        return JSONResponse(
            status_code=401,
            content={
                "code": "unauthorized",
                "message": "Missing or invalid explain key.",
            },
        )

    filename = request.headers.get("X-Filename", "image.bin") or "image.bin"
    suffix = os.path.splitext(filename)[1]
    suffix = suffix if 0 < len(suffix) <= 10 else ".bin"

    data = await request.body()

    if not data:
        return JSONResponse(
            status_code=400,
            content={"code": "invalid_image", "message": "No image data received."},
        )

    request_id = uuid.uuid4().hex[:12]
    temp_path = None

    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as temp_file:
            temp_path = temp_file.name
            temp_file.write(data)

        module = _explainer()

        # CPU-bound inference must not block the event loop; the explainer
        # serialises concurrent passes with its own lock.
        import asyncio

        _note_infer_start()
        try:
            result = await asyncio.to_thread(module.explain_image_file, temp_path)
        finally:
            _note_infer_end()

        result["request_id"] = request_id

        logger.info(
            "infer request=%s bytes=%d time=%.2fs model=%s",
            request_id,
            len(data),
            result.get("processing_time", 0.0),
            result.get("model_id", "unknown"),
        )

        return result

    except Exception as error:
        # ExplainError carries code/message/status_code; anything else is a
        # sanitised 500 so no path or stack trace ever leaves this service.
        code = getattr(error, "code", "inference_failed")
        message = getattr(error, "message", "The visual explanation failed.")
        status = getattr(error, "status_code", 500)

        if status >= 500:
            logger.exception("infer request=%s failed", request_id)

        return JSONResponse(
            status_code=status,
            content={"code": code, "message": message},
        )

    finally:
        if temp_path and os.path.exists(temp_path):
            os.remove(temp_path)
