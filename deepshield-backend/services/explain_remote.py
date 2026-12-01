"""Remote Grad-CAM proxy: forward POST /explain to a model service.

Split deployment (see deepshield-backend/README.md, "Visual explanations"):
the public Render backend keeps the ``POST /explain`` endpoint, rate limit
and response contract, but the ~750 MB torch inference runs on the user's
own VM, which exposes a minimal ``POST /infer`` service. This module is the
Render side of that split.

No new dependency: plain ``urllib`` only. The remote contract is deliberately
tiny — raw image bytes in the request body, ``X-Filename`` for the suffix,
``X-Explain-Key`` for the shared secret — so the VM service stays a small
FastAPI app and this side stays a small forwarder.

Failure mapping (matches the codes the frontend already handles):
* remote 2xx -> payload returned unchanged.
* remote 4xx -> status and ``{code, message}`` detail passed through unchanged.
* remote 5xx / unreachable / timeout / bad payload -> 503 ``model_unavailable``
  with an honest reason, never a stack trace or an internal address.
"""

from __future__ import annotations

import json
import logging
import os
import time
import urllib.error
import urllib.request
from typing import Any, Dict, Optional

from services.gradcam_explainer import ExplainError


logger = logging.getLogger(__name__)

# Seconds to wait for one inference. The VM pays ~1 s torch import + ~1.4 s
# model load on a cold start, then 0.5-2 s per image; 60 s is generous
# without letting a hung remote hold a Render worker indefinitely.
INFER_TIMEOUT_SECONDS = 60.0

# /health probes the remote at most once a minute so the keep-alive ping
# (every 10 min) never turns into a probe storm, and a slow remote never
# makes /health itself slow: the probe has a 1 s budget.
HEALTH_TIMEOUT_SECONDS = 1.0
HEALTH_CACHE_SECONDS = 60.0

_ENV_URL = "EXPLAIN_SERVICE_URL"
_ENV_KEY = "EXPLAIN_SERVICE_KEY"

_probe_cache: Dict[str, Any] = {"at": 0.0, "result": None}


class RemoteExplainError(ExplainError):
    """An ExplainError raised by the remote inference service.

    Subclasses ExplainError so main.py's existing handler maps it to the
    same sanitised HTTP response (status + {code, message}) as a local
    explainer failure.
    """


def remote_url() -> str:
    """Configured remote base URL, or "" when the split is not enabled."""

    return os.getenv(_ENV_URL, "").strip().rstrip("/")


def remote_configured() -> bool:
    """True when POST /explain should forward instead of running locally."""

    return bool(remote_url())


def _headers(filename: str) -> Dict[str, str]:
    headers = {
        "Content-Type": "application/octet-stream",
        # The remote uses the suffix to pick a temp-file extension only.
        "X-Filename": os.path.basename(filename) or "image.bin",
    }

    key = os.getenv(_ENV_KEY, "")

    if key:
        headers["X-Explain-Key"] = key

    return headers


def _read_error_payload(body: bytes) -> Optional[Dict[str, Any]]:
    try:
        parsed = json.loads(body.decode("utf-8"))
    except Exception:
        return None

    if isinstance(parsed, dict) and isinstance(parsed.get("code"), str):
        return parsed

    return None


def forward_explain(data: bytes, filename: str) -> Dict[str, Any]:
    """POST image bytes to the remote /infer and return its payload.

    Raises RemoteExplainError on every failure, with the status code and
    machine-readable code the frontend already understands.
    """

    url = remote_url()

    if not url:
        raise RemoteExplainError(
            "model_unavailable",
            "Visual explanations are not configured on this server.",
            503,
        )

    request = urllib.request.Request(
        f"{url}/infer",
        data=data,
        headers=_headers(filename),
        method="POST",
    )

    try:
        with urllib.request.urlopen(request, timeout=INFER_TIMEOUT_SECONDS) as response:
            payload = json.loads(response.read().decode("utf-8"))

    except urllib.error.HTTPError as error:
        body = error.read()

        if 400 <= error.code < 500:
            # Client errors pass through unchanged: no face, bad image, and
            # friends are the caller's problem, not the remote's.
            detail = _read_error_payload(body)

            if detail is not None:
                raise RemoteExplainError(
                    detail["code"],
                    detail.get("message", "The visual explanation failed."),
                    error.code,
                ) from error

            raise RemoteExplainError(
                "inference_failed",
                "The visual-explanation service rejected the image.",
                error.code,
            ) from error

        logger.warning("remote explain service HTTP %s", error.code)

        raise RemoteExplainError(
            "model_unavailable",
            "The visual-explanation service is temporarily unavailable.",
            503,
        ) from error

    except (urllib.error.URLError, TimeoutError, OSError) as error:
        logger.warning("remote explain service unreachable: %s", type(error).__name__)

        raise RemoteExplainError(
            "model_unavailable",
            "The visual-explanation service could not be reached.",
            503,
        ) from error

    except (ValueError, UnicodeDecodeError) as error:
        logger.warning("remote explain service returned invalid JSON")

        raise RemoteExplainError(
            "model_unavailable",
            "The visual-explanation service returned an invalid response.",
            503,
        ) from error

    if not isinstance(payload, dict) or payload.get("success") is not True:
        logger.warning("remote explain service returned an unexpected payload")

        raise RemoteExplainError(
            "model_unavailable",
            "The visual-explanation service returned an invalid response.",
            503,
        ) from error

    return payload


def remote_availability() -> Dict[str, Any]:
    """Cheap cached probe of the remote service, for /health.

    Never raises and never takes longer than HEALTH_TIMEOUT_SECONDS (plus the
    cache, which makes repeated /health calls free). A failed probe means
    ``available: False`` with an honest reason — /health itself stays 200.
    """

    url = remote_url()

    if not url:
        return {
            "available": False,
            "reason": "Visual explanations are not configured on this server.",
            "missing": ["remote explain service (EXPLAIN_SERVICE_URL)"],
        }

    now = time.monotonic()
    cached = _probe_cache["result"]

    if cached is not None and now - _probe_cache["at"] < HEALTH_CACHE_SECONDS:
        return cached

    result: Dict[str, Any]

    try:
        request = urllib.request.Request(f"{url}/health", method="GET")

        with urllib.request.urlopen(request, timeout=HEALTH_TIMEOUT_SECONDS) as response:
            body = json.loads(response.read().decode("utf-8"))

        if response.status == 200 and isinstance(body, dict) and body.get("status") == "ok":
            result = {
                "available": True,
                "reason": "Remote visual-explanation service (VM).",
                "missing": [],
            }
        else:
            result = {
                "available": False,
                "reason": (
                    "The remote visual-explanation service answered "
                    "unexpectedly."
                ),
                "missing": ["remote explain service (unhealthy)"],
            }

    except Exception:
        result = {
            "available": False,
            "reason": (
                "The remote visual-explanation service is configured but "
                "could not be reached."
            ),
            "missing": ["remote explain service (unreachable)"],
        }

    _probe_cache["at"] = now
    _probe_cache["result"] = result

    return result


def reset_probe_cache() -> None:
    """Drop the cached health probe. Used by tests; never called by requests."""

    _probe_cache["at"] = 0.0
    _probe_cache["result"] = None
