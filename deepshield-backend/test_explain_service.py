"""Tests for the VM explain service (deepshield-backend/explain-service/).

The HTTP layer is tested without torch: the explainer module is stubbed via
``app._explainer`` for /infer, and /health is exercised against the real
``explain_availability`` (torch absent here, so it must report unavailable
without importing torch).
"""

import importlib.util
import io
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parent
SERVICE_DIR = BACKEND_DIR / "explain-service"

PNG_BYTES = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x01\x01\x00\x18\xdd\x8d\xb0"
    b"\x00\x00\x00\x00IEND\xaeB`\x82"
)

FAKE_RESULT = {
    "success": True,
    "model_id": "honi05/deepfake-detection:efficientnet-b4-celebdf",
    "local_prediction": "REAL",
    "local_confidence": 92.1,
    "fake_probability": 7.9,
    "heatmap": "data:image/png;base64,AAAA",
    "overlay": "data:image/png;base64,BBBB",
    "image_width": 800,
    "image_height": 600,
    "processing_time": 0.42,
    "limitations": [],
}


class FakeExplainer:
    """Stand-in for services.gradcam_explainer with a canned result."""

    def __init__(self, behaviour="ok"):
        self.behaviour = behaviour

    def explain_availability(self):
        return {"available": True, "reason": None, "missing": []}

    def explain_image_file(self, path):
        if self.behaviour == "no_face":
            from services.gradcam_explainer import ExplainError

            raise ExplainError(
                "no_face_detected", "No face was detected in this image.", 422
            )

        return dict(FAKE_RESULT)


def _load_service_app():
    spec = importlib.util.spec_from_file_location(
        "deepshield_explain_service_app", SERVICE_DIR / "app.py"
    )
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


@pytest.fixture(scope="module")
def service_app():
    return _load_service_app()


@pytest.fixture
def client(service_app):
    return TestClient(service_app.app)


@pytest.fixture(autouse=True)
def _no_key_by_default(monkeypatch):
    monkeypatch.delenv("EXPLAIN_SERVICE_KEY", raising=False)


def test_health_answers_without_torch(service_app):
    # Real explain_availability: torch + weights are absent in this venv,
    # so the model is unavailable — but /health itself must still answer.
    client = TestClient(service_app.app)

    response = client.get("/health")

    assert response.status_code == 200

    body = response.json()

    assert body["status"] == "ok"
    assert body["service"] == "deepshield-explain"
    assert body["model_available"] is False
    assert body["model_unavailable_reason"]


def test_infer_returns_explainer_result(client, service_app, monkeypatch):
    monkeypatch.setattr(service_app, "_explainer", lambda: FakeExplainer())

    response = client.post(
        "/infer",
        content=PNG_BYTES,
        headers={"X-Filename": "face.png", "Content-Type": "application/octet-stream"},
    )

    assert response.status_code == 200

    body = response.json()

    assert body["success"] is True
    assert body["local_prediction"] == "REAL"
    assert body["heatmap"].startswith("data:image/png;base64,")
    assert body["request_id"]


def test_infer_requires_key_when_configured(client, service_app, monkeypatch):
    monkeypatch.setenv("EXPLAIN_SERVICE_KEY", "secret-123")
    monkeypatch.setattr(service_app, "_explainer", lambda: FakeExplainer())

    no_header = client.post("/infer", content=PNG_BYTES)
    assert no_header.status_code == 401
    assert no_header.json()["code"] == "unauthorized"

    wrong_key = client.post(
        "/infer", content=PNG_BYTES, headers={"X-Explain-Key": "wrong"}
    )
    assert wrong_key.status_code == 401

    right_key = client.post(
        "/infer",
        content=PNG_BYTES,
        headers={"X-Filename": "face.png", "X-Explain-Key": "secret-123"},
    )
    assert right_key.status_code == 200


def test_infer_maps_explainer_errors(client, service_app, monkeypatch):
    monkeypatch.setattr(
        service_app, "_explainer", lambda: FakeExplainer(behaviour="no_face")
    )

    response = client.post(
        "/infer",
        content=PNG_BYTES,
        headers={"X-Filename": "face.png"},
    )

    assert response.status_code == 422
    assert response.json()["code"] == "no_face_detected"


def test_infer_rejects_empty_body(client, service_app, monkeypatch):
    monkeypatch.setattr(service_app, "_explainer", lambda: FakeExplainer())

    response = client.post("/infer", content=b"")

    assert response.status_code == 400
    assert response.json()["code"] == "invalid_image"
