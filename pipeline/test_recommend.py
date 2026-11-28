import json

import pytest

from pipeline.recommend import SPECIES, recommend
from pipeline.scan import REPO_ROOT, repeated_neighbors

SPOTS = json.loads((REPO_ROOT / "data/mock/spots.json").read_text())["spots"]


@pytest.mark.parametrize("conditions", [spot["conditions"] for spot in SPOTS])
def test_mock_conditions(conditions):
    result = recommend(conditions)
    width = conditions["pavementWidthM"]
    if width is None or width < 1.5 or conditions["driveway"]:
        assert result == {"size": "none", "speciesId": None, "priority": 0}
        return
    species = next(s for s in SPECIES if s["id"] == result["speciesId"])
    assert species["native"]
    if conditions["overheadWires"]:
        assert result["size"] == "small" and species["underWiresOk"]
    elif conditions["floodRisk"] == "high" or width < 3:
        assert result["size"] == "medium"
    else:
        assert result["size"] == "large"
    if conditions["floodRisk"] == "high":
        assert species["floodTolerant"]
    assert 0 < result["priority"] <= 100


def test_diversity_and_transit():
    conditions = dict(SPOTS[0]["conditions"], pavementWidthM=4, overheadWires=False,
                      driveway=False, floodRisk="low", nearBusStopM=None, nearStationM=None)
    first = recommend(conditions)
    repeated = repeated_neighbors({1: first["speciesId"], 3: first["speciesId"]}, 2)
    assert recommend(conditions, repeated)["speciesId"] != first["speciesId"]
    assert recommend(dict(conditions, nearBusStopM=10))["priority"] > first["priority"]
