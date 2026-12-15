import hashlib
import json
from datetime import UTC, datetime, timedelta
from pathlib import Path

import numpy as np
import pytest

from app.prepare import generate
from app.training import FIELDS, calibrate, features, public


def test_late_and_future_features():
    at = datetime(2026, 1, 1, tzinfo=UTC)
    event = {
        "id": "a",
        "occurred_at": at,
        "recorded_at": at,
        "amount_inr": 1200000,
        "kind": "activity",
    }
    profile = {**dict.fromkeys(FIELDS, None), "source_event": "a"}
    expected = features(profile, [event])
    late = dict(event, id="b", amount_inr=1, recorded_at=at + timedelta(days=15))
    assert features(profile, [event, late, dict(late, kind="won")]) == expected
    assert features(profile, [event, dict(late, kind="lost", recorded_at=at)]) is None


def test_reproducible_generation():
    assert generate(40) == generate(40)
    assert np.allclose(
        calibrate(np.array([0.1, 0.5, 0.9]), [1.0, 0.0]), [0.1, 0.5, 0.9]
    )


@pytest.mark.skipif(
    not Path("local/Salvirt.json").exists(), reason="offline artifacts required"
)
def test_splits_and_artifacts():
    x, _, splits, _ = public("Salvirt")
    for train, valid, test in splits:

        def keys(ids):
            return set(map(tuple, x.iloc[ids].to_numpy()))

        assert not keys(train) & keys(test) and not keys(test) & keys(valid)
    for name in ("India", "Maven", "Salvirt"):
        report = json.loads(Path(f"local/{name}.json").read_text())
        path = Path("local") / (name + "-" + report["version"] + ".joblib")
        assert hashlib.sha256(path.read_bytes()).hexdigest() == report["sha"]
        assert set(report["features"]).isdisjoint(
            {"close_value", "close_date", "Status", "outcome", "target"}
        )
