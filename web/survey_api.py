"""Serve the site survey reviewer alongside the existing street API."""

import asyncio
import base64
import json
import math
from collections import Counter
from pathlib import Path
from typing import Annotated, Literal

import httpx
from fastapi import FastAPI, HTTPException
from openai import AsyncOpenAI, OpenAIError
from pydantic import BaseModel, Field, StringConstraints

from pipeline.api import app as street_api
from pipeline.scan import settings

app = FastAPI()
SITES = Path(__file__).parent / "src/flight/sites"
Row = Annotated[str, StringConstraints(pattern=r"^[CB?]{40}$", min_length=40, max_length=40)]


class Planting(BaseModel):
    row: int = Field(ge=0, lt=25)
    col: int = Field(ge=0, lt=40)


class Survey(BaseModel):
    site: Literal["R01", "R02", "R03", "R04"]
    rows: list[Row] = Field(min_length=25, max_length=25)
    planting: list[Planting] = Field(max_length=1000)


class Findings(BaseModel):
    verdict: Literal["Verify planting locations", "Revisit the plan", "No planting proposed"]
    assessment: str = Field(min_length=1, max_length=800)
    field_check: str = Field(min_length=1, max_length=400)


async def aerial_image(center):
    lng, lat = center
    dx = 80 / (111320 * math.cos(math.radians(lat)))
    dy = 50 / 110574
    params = dict(bbox=f"{lng-dx},{lat-dy},{lng+dx},{lat+dy}", bboxSR=4326,
                  imageSR=3857, size="640,400", format="jpg", f="image")
    endpoint = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export"
    try:
        async with httpx.AsyncClient(timeout=5) as http:
            response = await http.get(endpoint, params=params)
            response.raise_for_status()
            if response.headers.get("content-type", "").startswith("image/jpeg"):
                return "data:image/jpeg;base64," + base64.b64encode(response.content).decode()
    except httpx.HTTPError:
        pass
    return None


@app.post("/survey/review")
async def review(survey: Survey):
    try:
        model, key = settings("OPENAI_MODEL", "OPENAI_API_KEY")
    except RuntimeError:
        raise HTTPException(503, "Set OPENAI_MODEL and OPENAI_API_KEY in the repository .env, then retry.") from None

    center = json.loads((SITES / f"{survey.site}.json").read_text())["center"]
    evidence = survey.model_dump()
    evidence.update(center=center, cells_by_class=dict(Counter("".join(survey.rows))))
    image = await aerial_image(center)
    content = [{"type": "text", "text": json.dumps(evidence)}]
    if image:
        content.append({"type": "image_url", "image_url": {"url": image}})
    instructions = (
        "Review this simulated Bangkok planting survey for a district planner. Rows are a north-up "
        "25 by 40 grid of 4-metre cells, C candidate, B blocked, ? unmapped or uncertain. Planting "
        "entries are proposed zero-based row and column positions from the NW corner. Check the "
        "proposals against the grid and, if supplied, the aerial photograph of the same footprint. "
        "Identify concrete spatial evidence or disagreement. Without a photograph use mapped evidence "
        "only. Do not infer soil quality, utilities, ownership or planting approval. Return JSON "
        "with verdict (one of: Verify planting locations, Revisit the plan, No planting proposed), "
        "assessment (one or two sentences), and field_check (one practical check)."
    )
    try:
        async with asyncio.timeout(35), AsyncOpenAI(api_key=key, max_retries=0) as client:
            result = await client.chat.completions.create(model=model, messages=[
                {"role": "system", "content": instructions}, {"role": "user", "content": content},
            ], response_format={"type": "json_object"})
            findings = Findings.model_validate_json(result.choices[0].message.content or "")
    except (OpenAIError, TimeoutError, ValueError, IndexError):
        raise HTTPException(502, "AI review failed. Check the model, key and network, then retry.") from None
    return {**findings.model_dump(), "model": model, "aerial": bool(image)}


app.mount("/", street_api)
