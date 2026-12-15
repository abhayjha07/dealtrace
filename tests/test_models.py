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


@pytest.mark.skipif(
    not Path("local/India.json").exists(), reason="offline artifacts required"
)
def test_day14_prediction_and_fingerprint(monkeypatch, tmp_path):
    import sqlalchemy as sa

    from app import inference
    from app.db import engine
    from app.history import INDIA

    with engine.connect() as conn:
        if not conn.scalar(
            sa.text("select 1 from import_batches where id=:batch"), {"batch": INDIA}
        ):
            pytest.skip("India required")
        start = datetime(2026, 4, 6, 12, tzinfo=UTC)
        before = inference.forecast(conn, "IN00003", start - timedelta(seconds=1))
        assert "unavailable" in before
        result = inference.forecast(conn, "IN00003", start)
        assert result == inference.forecast(
            conn, "IN00003", datetime(2026, 12, 1, tzinfo=UTC)
        )
        assert result["baseline"] + sum(
            f["delta"] for f in result["factors"]
        ) == pytest.approx(result["probability"])

        def logit(p):
            return np.log(p / (1 - p))

        assert logit(result["baseline"]) + sum(
            f["log_odds"] for f in result["factors"]
        ) == pytest.approx(logit(result["probability"]))
        monkeypatch.setattr(inference, "ROOT", tmp_path)
        (tmp_path / "India.json").write_text('{"data":"wrong"}')
        assert (
            "fingerprints" in inference.forecast(conn, "IN00003", start)["unavailable"]
        )
