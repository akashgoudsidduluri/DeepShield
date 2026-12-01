"""Contract tests for the split Grad-CAM deployment (Render -> VM proxy).

The remote is a stub HTTP server (stdlib only) standing in for the VM
inference service: no torch, no checkpoint and no VM are required. These
tests prove the forwarding, the failure mapping and the /health honesty of
``services/explain_remote.py`` + the ``POST /explain`` branch in ``main.py``.
"""

import io
import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytest
from fastapi.testclient import TestClient

import main
from services import explain_remote

PNG_BYTES = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc\xf8\xcf\xc0"
    b"\x00\x00\x03\x01\x01\x00\x18\xdd\x8d\xb0\x00\x00\x00\x00IEND\xaeB`\x82"
)

REMOTE_RESULT = {
    "success": True,
    "model_id": "honi05/deepfake-detection:efficientnet-b4-celebdf",
    "model_source": "https://huggingface.co/honi05/deepfake-detection",
    "model_license": "MIT",
    "gradcam_layer": "features[-1]",
    "local_prediction": "FAKE",
    "local_confidence": 87.4,
    "fake_probability": 87.4,
    "heatmap": "data:image/png;base64,AAAA",
    "overlay": "data:image/png;base64,BBBB",
    "image_width": 800,
    "image_height": 600,
    "overlay_width": 800,
    "overlay_height": 600,
    "analysed_crop": {"x": 10, "y": 10, "width": 200, "height": 200},
    "faces_detected": 1,
    "processing_time": 0.42,
    "limitations": ["coarse localisation map"],
}


class StubState:
    """Behaviour knob for the stub remote, plus a record of what arrived."""

    def __init__(self):
        self.infer_status = 200
        self.infer_body = dict(REMOTE_RESULT)
        self.health_status = 200
        self.health_body = {"status": "ok", "service": "deepshield-explain"}
        self.last_filename = None
        self.last_key = None
        self.last_body = None


def _make_handler(state: StubState):
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):  # keep test output clean
            pass

        def _send(self, status, payload):
            body = json.dumps(payload).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            if self.path == "/health":
                self._send(state.health_status, state.health_body)
            else:
                self._send(404, {"code": "not_found", "message": "not found"})

        def do_POST(self):
            if self.path != "/infer":
                self._send(404, {"code": "not_found", "message": "not found"})
                return

            length = int(self.headers.get("Content-Length", "0") or 0)
            state.last_body = self.rfile.read(length)
            state.last_filename = self.headers.get("X-Filename")
            state.last_key = self.headers.get("X-Explain-Key")
            self._send(state.infer_status, state.infer_body)

    return Handler


@pytest.fixture
def stub(monkeypatch):
    """A running stub remote; EXPLAIN_SERVICE_URL points at it."""

    state = StubState()
    server = ThreadingHTTPServer(("127.0.0.1", 0), _make_handler(state))
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()

    monkeypatch.setenv(
        "EXPLAIN_SERVICE_URL", f"http://127.0.0.1:{server.server_address[1]}"
    )
    monkeypatch.setenv("EXPLAIN_SERVICE_KEY", "test-key-123")
    explain_remote.reset_probe_cache()

    yield state

    server.shutdown()
    server.server_close()
    explain_remote.reset_probe_cache()


@pytest.fixture
def client():
    return TestClient(main.app)


@pytest.fixture(autouse=True)
def _no_remote_by_default(monkeypatch):
    """Tests that do not use the stub see the local path (env unset)."""

    monkeypatch.delenv("EXPLAIN_SERVICE_URL", raising=False)
    monkeypatch.delenv("EXPLAIN_SERVICE_KEY", raising=False)
    explain_remote.reset_probe_cache()


def _post_file(client, name="face.png", payload=PNG_BYTES):
    return client.post(
        "/explain",
        files={"file": (name, io.BytesIO(payload), "image/png")},
    )


def test_remote_success_passes_payload_through(client, stub):
    response = _post_file(client)

    assert response.status_code == 200

    body = response.json()

    assert body["success"] is True
    assert body["local_prediction"] == "FAKE"
    assert body["heatmap"].startswith("data:image/png;base64,")
    assert body["request_id"]

    # The forwarder sent the bytes, the filename and the shared secret.
    assert stub.last_body == PNG_BYTES
    assert stub.last_filename == "face.png"
    assert stub.last_key == "test-key-123"


def test_remote_4xx_passes_through_unchanged(client, stub):
    stub.infer_status = 422
    stub.infer_body = {
        "code": "no_face_detected",
        "message": "No face was detected in this image.",
    }

    response = _post_file(client)

    assert response.status_code == 422

    detail = response.json()["detail"]

    assert detail["code"] == "no_face_detected"
    assert "no face" in detail["message"].lower()


def test_remote_5xx_maps_to_503_model_unavailable(client, stub):
    stub.infer_status = 500
    stub.infer_body = {"code": "inference_failed", "message": "boom"}

    response = _post_file(client)

    assert response.status_code == 503
    assert response.json()["detail"]["code"] == "model_unavailable"


def test_remote_unreachable_maps_to_503_model_unavailable(client, monkeypatch):
    # A closed port: connection refused, no server at all.
    monkeypatch.setenv("EXPLAIN_SERVICE_URL", "http://127.0.0.1:1")
    monkeypatch.setenv("EXPLAIN_SERVICE_KEY", "test-key-123")

    response = _post_file(client)

    assert response.status_code == 503
    assert response.json()["detail"]["code"] == "model_unavailable"


def test_unset_env_keeps_local_behavior(client, monkeypatch):
    monkeypatch.setattr(main, "explain_image_file", lambda path: dict(REMOTE_RESULT))

    response = _post_file(client)

    assert response.status_code == 200
    assert response.json()["local_prediction"] == "FAKE"


def test_health_reports_remote_available_when_it_answers(client, stub):
    response = client.get("/health")

    assert response.status_code == 200

    body = response.json()

    assert body["explain_available"] is True
    assert "Remote" in (body["explain_unavailable_reason"] or "")


def test_health_reports_remote_unavailable_when_it_is_down(client, stub):
    stub.health_status = 500
    stub.health_body = {"status": "error"}

    response = client.get("/health")

    assert response.status_code == 200

    body = response.json()

    assert body["explain_available"] is False
    assert body["explain_unavailable_reason"]


def test_health_probe_is_cached(client, stub):
    # First call probes; the stub then goes down, but the cached answer stays
    # until the 60 s cache expires.
    assert client.get("/health").json()["explain_available"] is True

    stub.health_status = 500

    assert client.get("/health").json()["explain_available"] is True

    explain_remote.reset_probe_cache()

    assert client.get("/health").json()["explain_available"] is False


def test_health_without_remote_falls_back_to_local_availability(client):
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json()["explain_available"] is False
