from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient

from web import survey_api


def payload(codes):
    # Use asymmetric coordinates to catch row/column transposition.
    rows = [list("B" * 40) for _ in range(25)]
    planting = []
    for i, code in enumerate(codes):
        rows[i][39 - i] = code
        planting.append({"row": i, "col": 39 - i})
    return {"site": "R03", "rows": ["".join(row) for row in rows], "planting": planting}


@pytest.mark.parametrize(("codes", "verdict", "detail"), [
    ("CC", "Verify planting locations", "2 of 2"),
    ("CB?", "Revisit the plan", "1 on blocked cells"),
    ("", "No planting proposed", "no proposed planting positions"),
])
def test_grid_verdict(codes, verdict, detail):
    decision, assessment = survey_api.grid_assessment(survey_api.Survey(**payload(codes)))
    assert decision == verdict
    assert detail in assessment


@pytest.mark.parametrize("site", [{"site": "R03"}, {"site": "C", "center": [100.54, 13.76]}])
def test_grid_only_review_ignores_unsupported_aerial_claim(monkeypatch, site):
    monkeypatch.setattr(survey_api, "dotenv_values", lambda *a, **kw: {"OPENAI_API_KEY": "test"})
    monkeypatch.setattr(survey_api, "aerial_image", AsyncMock(return_value=None))
    with patch.object(survey_api, "AsyncOpenAI") as sdk:
        client = sdk.return_value.__aenter__.return_value
        message = client.chat.completions.create.return_value
        message.choices = [SimpleNamespace(message=SimpleNamespace(
            content='{"field_check":"access","aerial_concern":"possible obstruction"}'))]
        result = TestClient(survey_api.app).post("/survey/review", json=payload("CC") | site)
    if site["site"] == "C":
        survey_api.aerial_image.assert_awaited_once_with(tuple(site["center"]))
    assert result.status_code == 200
    assert result.json()["verdict"] == "Verify planting locations"
    assert not result.json()["aerial"]
    assert result.json()["model"] == "gpt-4.1-mini"

@pytest.mark.parametrize("center", [None, [181, 13], [100, 95]])
def test_custom_site_requires_valid_coordinates(center):
    response = TestClient(survey_api.app).post("/survey/review", json={
        **payload("C"), "site": "C", "center": center,
    })
    assert response.status_code == 422


def test_frame_inspection_measures_green_and_returns_overlay():
    from io import BytesIO
    from PIL import Image

    image = Image.new("RGB", (40, 20), "red")
    image.paste((0, 255, 0), (0, 0, 20, 20))
    data = BytesIO()
    image.save(data, "PNG")
    response = TestClient(survey_api.app).post("/vision/frame", files={"photo": ("frame.png", data.getvalue(), "image/png")})
    assert response.status_code == 200
    metrics = response.json()
    assert metrics["greenPct"] == 50
    assert metrics["edgeVariance"] > 0
    assert metrics["preview"].startswith("data:image/jpeg;base64,")


def test_frame_inspection_rejects_unreadable_photo():
    response = TestClient(survey_api.app).post("/vision/frame", files={"photo": ("frame.jpg", b"broken", "image/jpeg")})
    assert response.status_code == 422


def test_tree_health_rejects_invalid_image():
    result = TestClient(survey_api.app).post("/tree/health", files={"photo": ("fake.jpg", b"text", "image/jpeg")})
    assert result.status_code == 422
