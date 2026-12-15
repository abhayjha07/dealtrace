from datetime import UTC, datetime, timedelta

import pytest

from app.forecast import replay, score
from app.horizons import snapshot
from app.training import FIELDS


def test_no_zero_month_deletion():
    assert score([], []) is None
    assert score([0], [10]) == {"mae": 10, "rmse": 10, "wape": None}
    result = score([0, 10], [4, 10])
    assert (
        result["wape"] == 0.4
        and result["mae"] == 2
        and result["rmse"] == pytest.approx(8**0.5)
    )


def test_forecast_uses_recording_month_and_prior_errors_only():
    first = 2023 * 12
    start = datetime(2023, 1, 1, tzinfo=UTC)
    event = {
        "id": "a",
        "opportunity_id": "1",
        "kind": "activity",
        "amount_inr": 90,
        "occurred_at": start,
        "recorded_at": start,
    }
    won = dict(event, id="b", kind="won", recorded_at=start.replace(year=2024, month=2))
    rows = [event, won]
    assert replay(rows, first, first + 13) == replay([event], first, first + 13)
    result = replay(rows, first, first + 19)
    assert result["history"][13]["sources"] == ["b"]
    assert (
        result["history"][13]["pipeline"] == 90
        and result["history"][14]["pipeline"] == 0
    )
    assert "low" not in result["history"][17] and "low" in result["history"][18]
    assert result["evaluated"] == 7


@pytest.mark.parametrize("days", [7, 14, 30])
def test_horizon_eligibility(days):
    start = datetime(2024, 1, 1, tzinfo=UTC)
    p = dict.fromkeys(FIELDS, None) | {"rep": "R"}
    e = {
        "kind": "activity",
        "stage": "Open",
        "detail": "Call",
        "amount_inr": 20,
        "occurred_at": start,
        "recorded_at": start,
    }
    close = dict(e, kind="lost", recorded_at=start + timedelta(days=days))
    assert snapshot(p, [e, close], days) is None
    late = dict(close, recorded_at=close["recorded_at"] + timedelta(seconds=1))
    assert snapshot(p, [e, late], days) == snapshot(p, [e], days)
