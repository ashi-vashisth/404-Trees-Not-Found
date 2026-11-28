"""Serve the production bundle and only the non-billable demo endpoints."""
from pathlib import Path

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from web.survey_api import Survey, grid_assessment, inspect_frame

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
app.add_api_route("/api/vision/frame", inspect_frame, methods=["POST"])


@app.post("/api/survey/review")
def inspect_grid(survey: Survey):
    verdict, assessment = grid_assessment(survey)
    return {"verdict": verdict, "assessment": assessment, "model": "Mapped ground check",
            "aerial": False, "field_check": "Confirm ground conditions and access on site."}


app.mount("/", StaticFiles(directory=Path(__file__).parent / "dist", html=True))
