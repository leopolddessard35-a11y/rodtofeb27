from datetime import date, timedelta

from app.services.calorie_engine import current_palier, evaluate, slope_kg_per_week, trend_series

TODAY = date(2026, 12, 20)


def days(n, end=TODAY):
    return [end - timedelta(days=i) for i in range(n - 1, -1, -1)]


def linear(start, per_week, n=28, end=TODAY):
    return {d: round(start + per_week / 7 * i, 3) for i, d in enumerate(days(n, end))}


def kcal(v, n=14):
    return {d: v for d in days(n)}


def test_trend_is_7_day_mean_and_ignores_gaps():
    w = {date(2026, 12, 1): 64.0, date(2026, 12, 3): 66.0}
    t = trend_series(w)
    assert t[date(2026, 12, 3)] == 65.0
    assert t[date(2026, 12, 2)] == 64.0
    assert date(2026, 12, 11) not in t  # no weigh-in in window


def test_slope_linear():
    t = trend_series(linear(64, 0.3))
    assert abs(slope_kg_per_week(t, TODAY) - 0.3) < 0.02


def test_flat_and_on_target_increases():
    r = evaluate(TODAY, linear(64, 0.0), kcal(2800), {}, 2800, None)
    assert r.kind == "increase" and r.delta_kcal == 150


def test_flat_but_under_target_holds_with_tips():
    r = evaluate(TODAY, linear(64, 0.0), kcal(2500), {}, 2800, None)
    assert r.kind == "hold" and r.delta_kcal == 0 and len(r.tips) == 3


def test_fast_gain_decreases():
    r = evaluate(TODAY, linear(64, 0.6), kcal(3000), {}, 3000, None)
    assert r.kind == "decrease" and r.delta_kcal == -150


def test_good_pace_holds():
    r = evaluate(TODAY, linear(64, 0.25), kcal(2800), {}, 2800, None)
    assert r.kind == "hold" and r.delta_kcal == 0


def test_too_few_weighins():
    w = {TODAY - timedelta(days=i): 64.0 for i in (0, 3, 6)}
    assert evaluate(TODAY, w, kcal(2800), {}, 2800, None).kind == "insufficient_data"


def test_zero_or_missing_kcal_not_counted_as_eating_nothing():
    k = {d: 2800 for d in days(3)}  # only 3 logged days of 7 → decide on weight only
    r = evaluate(TODAY, linear(64, 0.0), k, {}, 2800, None)
    assert r.kind == "increase" and any("Yazio" in n for n in r.notes)


def test_cooldown_after_applied():
    r = evaluate(TODAY, linear(64, 0.0), kcal(2800), {}, 2800, TODAY - timedelta(days=5))
    assert r.kind == "hold" and r.delta_kcal == 0


def test_consolidate_when_below_palier():
    w = {d: 65.2 for d in days(30, TODAY - timedelta(days=12))}
    w.update({d: 64.3 for d in days(12)})
    r = evaluate(TODAY, w, kcal(2800), {}, 2800, None)
    assert r.kind == "consolidate" and r.delta_kcal == 100


def test_palier():
    w = {d: 65.2 for d in days(20)}
    p = current_palier(trend_series(w), TODAY)
    assert p.level_kg == 65.0 and p.days_held >= 14


def test_no_palier_with_short_history():
    w = {d: 65.2 for d in days(8)}
    assert current_palier(trend_series(w), TODAY) is None


def test_steps_spike_noted():
    steps = {d: 6000 for d in days(28)}
    steps.update({d: 11000 for d in days(7)})
    r = evaluate(TODAY, linear(64, 0.0), kcal(2800), steps, 2800, None)
    assert any("pas" in n for n in r.notes)


def _seed_flat(session, end):
    from app.models import DailyMetric, NutritionDay

    for d in days(20, end):
        session.add(DailyMetric(date=d, weight_kg=64.0, steps=7000))
        session.add(NutritionDay(date=d, kcal=2800, source="manual"))
    session.commit()


def test_api_apply_raises_target_then_cooldown(client, monkeypatch):
    monkeypatch.setenv("ROADTOFEB27_TODAY", "2026-12-20")
    client.put("/api/settings", json={"kcal_target": 2800})
    from sqlmodel import Session

    from app.db import get_engine

    with Session(get_engine()) as s:
        _seed_flat(s, TODAY)
    r = client.get("/api/recommendation").json()
    assert r["kind"] == "increase" and r["id"]
    assert client.get("/api/recommendation").json()["id"] == r["id"]  # same pending, no duplicate
    assert client.post(f"/api/recommendation/{r['id']}/apply").status_code == 200
    assert client.get("/api/settings").json()["kcal_target"] == 2950
    after = client.get("/api/recommendation").json()
    assert after["kind"] == "hold" and after["id"] is None


def test_api_dismiss_suppresses_same_kind(client, monkeypatch):
    monkeypatch.setenv("ROADTOFEB27_TODAY", "2026-12-20")
    client.put("/api/settings", json={"kcal_target": 2800})
    from sqlmodel import Session

    from app.db import get_engine

    with Session(get_engine()) as s:
        _seed_flat(s, TODAY)
    r = client.get("/api/recommendation").json()
    client.post(f"/api/recommendation/{r['id']}/dismiss")
    again = client.get("/api/recommendation").json()
    assert again["id"] is None and again["kind"] == "hold"


# ---------- v2: steadier decisions ----------

def test_ten_flat_days_after_a_rise_is_not_a_stall():
    w = {d: 64.0 + 0.5 / 7 * i for i, d in enumerate(days(11, TODAY - timedelta(days=10)))}
    w.update({d: max(w.values()) for d in days(10)})
    r = evaluate(TODAY, w, kcal(2800), {}, 2800, None)
    assert r.kind == "hold" and r.delta_kcal == 0


def test_cooldown_lasts_three_weeks():
    assert evaluate(TODAY, linear(64, 0.0), kcal(2800), {}, 2800, TODAY - timedelta(days=15)).kind == "hold"
    assert evaluate(TODAY, linear(64, 0.0), kcal(2800), {}, 2800, TODAY - timedelta(days=22)).kind == "increase"


def test_noisy_weighins_are_not_enough_hindsight():
    w = {d: 64.0 + (1.8 if i % 2 else -1.8) for i, d in enumerate(days(21))}
    r = evaluate(TODAY, w, kcal(2800), {}, 2800, None)
    assert r.kind == "hold" and r.delta_kcal == 0 and "recul" in r.message


def test_target_is_capped():
    r = evaluate(TODAY, linear(64, 0.0), kcal(3500), {}, 3500, None)
    assert r.kind == "hold" and r.delta_kcal == 0 and "3500" in r.message


def test_tdee_is_estimated_from_intake_and_weight_when_logging_is_good():
    r = evaluate(TODAY, linear(64, 0.3), kcal(2800, 21), {}, 2800, None)
    assert 2400 <= r.tdee_kcal <= 2550
    assert any("besoin" in n.lower() for n in r.notes)


def test_no_tdee_when_logging_is_sparse():
    k = {d: 2800 for d in days(21)[::3]}
    assert evaluate(TODAY, linear(64, 0.3), k, {}, 2800, None).tdee_kcal is None


def test_noise_does_not_trigger_false_increases():
    """True gain of 0.25 kg/week under ±0.6 kg daily noise: a false 'stable' stays rare."""
    import random

    rng, wrong = random.Random(7), 0
    for _ in range(200):
        w = {d: 64 + 0.25 / 7 * i + rng.uniform(-0.6, 0.6) for i, d in enumerate(days(28))}
        wrong += evaluate(TODAY, w, kcal(2800), {}, 2800, None).kind == "increase"
    assert wrong / 200 < 0.08
