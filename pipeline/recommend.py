"""Choose planting recommendations from measured conditions."""

import json
from pathlib import Path

from openai import AsyncOpenAI, OpenAIError

SPECIES = json.loads((Path(__file__).resolve().parents[1] / "data/species.json").read_text())
GROUPS = {
    "small": {"jik", "sok"},
    "medium": {"inthanin", "pikul", "wa", "ratchaphruek"},
    "large": {"yangna", "pradu", "yomhin", "tamarind"},
}


def recommend(conditions: dict, avoid: set[str] = frozenset()) -> dict:
    width = conditions["pavementWidthM"]
    if width is None or width < 1.5 or conditions["driveway"]:
        return {"size": "none", "speciesId": None, "priority": 0}

    flooded = conditions["floodRisk"] == "high"
    if conditions["overheadWires"]:
        size = "small"
    elif flooded or width < 3:
        size = "medium"
    else:
        size = "large"
    candidates = [species for species in SPECIES if species["id"] in GROUPS[size]]
    eligible = [species for species in candidates if not flooded or species["floodTolerant"]]
    diverse = [species for species in eligible if species["id"] not in avoid]
    chosen = max(
        diverse or eligible,
        key=lambda species: (species["native"], species["canopyRadiusM"]),
    )
    priority = {"small": 40, "medium": 55, "large": 65}[size]
    for key in ("nearBusStopM", "nearStationM"):
        distance = conditions[key]
        if distance is not None:
            priority += round(17 * max(0, 1 - distance / 100))
    return {"size": size, "speciesId": chosen["id"], "priority": priority}


async def write_reason(client: AsyncOpenAI, model: str, spot: dict) -> str:
    species = next((s for s in SPECIES if s["id"] == spot["speciesId"]), None)
    facts = {key: spot[key] for key in ("conditions", "size", "priority")}
    facts["species"] = species
    prompt = (
        'Return JSON only with one key "reason", a plain English explanation in 1–2 sentences. '
        "Use only the given facts and explain the fixed recommendation. Do not choose a "
        "different species. For insufficient pavement, suggest a planter or climbing plant "
        "where it would keep the pedestrian path clear. Never suggest blocking a driveway. "
        + json.dumps(facts, ensure_ascii=False)
    )
    for _ in range(2):
        try:
            result = await client.chat.completions.create(
                model=model,
                messages=[{"role": "user", "content": prompt}],
                response_format={"type": "json_object"},
                timeout=8,
            )
            payload = json.loads(result.choices[0].message.content or "")
            if isinstance(payload, dict) and payload.keys() == {"reason"}:
                reason = payload["reason"]
                if isinstance(reason, str) and 0 < len(reason.strip()) <= 500:
                    return reason.strip()
        except (OpenAIError, ValueError, IndexError):
            continue
    raise RuntimeError("Recommendation explanation failed after two attempts")
