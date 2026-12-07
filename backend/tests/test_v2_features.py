"""Second wave: next target (double progression), Jour Sans, rest evenings, refuel, JSON import, active days."""
import json
from datetime import date, datetime

from sqlmodel import select

from app.models import Exercise, ExerciseMuscle, NutritionDay, Workout, WorkoutSet

WED = date(2026, 12, 9)
MON = date(2026, 12, 7)


def _workout(s, day, ex_name, sets, label=None, source="liftosaur"):
    ex = s.exec(select(Exercise).where(Exercise.name == ex_name)).first()
    if not ex:
        ex = Exercise(name=ex_name)
        s.add(ex)
        s.flush()
        s.add(ExerciseMuscle(exercise_id=ex.id, muscle="pecs", factor=1.0))
    w = Workout(date=day, source=source, dedup_key=f"t:{day}:{ex_name}:{label}", label=label)
    s.add(w)
    s.flush()
    for i, (kg, reps) in enumerate(sets):
        s.add(WorkoutSet(workout_id=w.id, exercise_id=ex.id, set_index=i, weight_kg=kg, reps=reps))
    s.commit()


# ---------- 1. next target (double progression) ----------

def test_next_target_adds_a_rep_inside_the_range(session):
    from app.services.progression import key_lift_history

    _workout(session, MON, "Incline Bench Press, Dumbbell", [(20, 8), (20, 7), (20, 6)])
    nxt = key_lift_history(session, ["Incline Bench Press, Dumbbell"])[0]["next"]
    assert nxt == {"weight_kg": 20, "reps": 9, "kind": "reps", "text": "20 kg × 9"}


def test_next_target_adds_weight_when_every_set_hits_the_top(session):
    from app.services.progression import key_lift_history

    _workout(session, MON, "Incline Bench Press, Dumbbell", [(20, 10), (20, 10), (20, 10)])
    lift = key_lift_history(session, ["Incline Bench Press, Dumbbell"])[0]
    assert lift["range"] == [6, 10]
    assert lift["next"] == {"weight_kg": 22, "reps": 6, "kind": "weight", "text": "22 kg × 6"}


def test_next_target_for_bodyweight_pullups(session):
    from app.services.progression import key_lift_history

    _workout(session, MON, "Pull Up", [(None, 7), (None, 6)])
    assert key_lift_history(session, ["Pull Up"])[0]["next"]["text"] == "8 reps"


def test_next_target_without_history_is_none(session):
    from app.services.progression import key_lift_history

    assert key_lift_history(session, ["Lateral Raise"])[0]["next"] is None


# ---------- 2. Jour Sans ----------

def test_rescue_day_counts_once_per_week_for_held(client):
    for d in ("2026-12-08", "2026-12-09"):
        assert client.post("/api/rescue", json={"date": d, "kind": "rest"}).status_code == 200
    from sqlmodel import Session

    from app.db import get_engine
    from app.services.consistency import weeks_summary

    with Session(get_engine()) as s:
        week = weeks_summary(s, MON, date(2026, 12, 10))["weeks"][-1]
    assert week["sessions"] == 1 and week["held"] is False  # two Jours Sans alone don't hold a week


def test_rescue_plus_one_session_holds_the_week(session):
    from app.services.consistency import weeks_summary
    from app.services.rescue import log_rescue

    log_rescue(session, WED, "mini")
    _workout(session, MON, "Pull Up", [(None, 8)])
    week = weeks_summary(session, MON, date(2026, 12, 10))["weeks"][-1]
    assert week["held"] is True


def test_rescue_is_idempotent_per_day_and_mini_adds_volume(session):
    from app.services.rescue import log_rescue
    from app.services.volume import weekly_volume

    a = log_rescue(session, WED, "mini")
    b = log_rescue(session, WED, "mini")
    assert a.id == b.id
    assert weekly_volume(session, MON)["pecs"] == 1.0


def test_active_days_count_every_kind(session):
    from app.services.compensation import log_compensation
    from app.services.consistency import weeks_summary
    from app.services.rescue import log_rescue

    _workout(session, MON, "Pull Up", [(None, 8)])
    log_compensation(session, "express", date(2026, 12, 8))
    log_rescue(session, WED, "rest")
    assert weeks_summary(session, MON, date(2026, 12, 10))["active_days_total"] == 3


# ---------- 3. rest evenings (Wed/Thu) & renfo preset ----------

def test_renfo_preset_exists():
    from app.services.compensation import get_preset

    p = get_preset("renfo20")
    assert p["duration"] == "20 min"


def test_today_plan_on_wednesday_suggests_renfo(session):
    from app.services.plan import today_plan

    plan = today_plan(session, WED)
    assert plan["kind"] == "renfo" and plan["preset_id"] == "renfo20"


def test_today_plan_follows_the_program_cycle(session):
    from app.services.plan import today_plan

    _workout(session, MON, "Pull Up", [(None, 8)], label="Haut A · Poussée")
    plan = today_plan(session, date(2026, 12, 11))  # Friday
    assert plan["kind"] == "seance" and plan["next_day"] == "Haut B · Tirage"


# ---------- 4. refuel ----------

def _target(session, kcal=2800):
    from app.services.user_settings import update_settings

    update_settings(session, {"kcal_target": kcal})


def test_refuel_quiet_before_evening(session):
    from app.services.refuel import refuel

    _target(session)
    assert refuel(session, datetime(2026, 12, 9, 12, 0))["status"] == "early"


def test_refuel_suggests_food_for_the_gap(session):
    from app.services.refuel import refuel

    _target(session)
    session.add(NutritionDay(date=WED, kcal=2300))
    session.commit()
    r = refuel(session, datetime(2026, 12, 9, 19, 0))
    assert r["status"] == "gap" and r["gap"] == 500
    assert "500 kcal" in r["message"] and r["ideas"]


def test_refuel_done_when_close_to_target(session):
    from app.services.refuel import refuel

    _target(session)
    session.add(NutritionDay(date=WED, kcal=2700))
    session.commit()
    assert refuel(session, datetime(2026, 12, 9, 21, 0))["status"] == "ok"


def test_health_endpoint_returns_a_notification_line(client, monkeypatch):
    monkeypatch.setenv("ROADTOFEB27_TODAY", "2026-12-09")
    client.put("/api/settings", json={"kcal_target": 2800})
    r = client.post("/api/nutrition/health", json={"kcal": "2026-12-09;2300"}).json()
    assert r["saved"] == 1 and "notification" in r


# ---------- 5. macros & today's gap on the dashboard ----------

def test_dashboard_has_today_nutrition_and_plan(client, monkeypatch):
    monkeypatch.setenv("ROADTOFEB27_TODAY", "2026-12-09")
    client.put("/api/settings", json={"kcal_target": 2800})
    client.post("/api/nutrition/manual", json={"date": "2026-12-09", "kcal": 2000, "protein_g": 100,
                                               "carbs_g": 250, "fat_g": 70})
    d = client.get("/api/dashboard").json()
    assert d["nutrition"]["today"] == {"kcal": 2000, "protein_g": 100, "carbs_g": 250, "fat_g": 70, "gap": 800}
    assert d["today_plan"]["kind"] == "renfo"
    assert "active_days_total" in d["consistency"]


# ---------- 6. Liftosaur JSON backup import ----------

def _backup(date_str="2026-12-07T18:00:00.000Z"):
    return json.dumps({
        "history": [{
            "vtype": "history_record", "date": date_str, "programName": "RoadToFeb27",
            "dayName": "Haut A · Poussée", "startTime": 1, "id": 1, "entries": [
                {"vtype": "history_entry", "exercise": {"id": "inclineBenchPress", "equipment": "dumbbell"},
                 "warmupSets": [{"vtype": "set", "index": 0, "id": "w", "completedReps": 10,
                                 "completedWeight": {"value": 10, "unit": "kg"}, "isCompleted": True}],
                 "sets": [
                     {"vtype": "set", "index": 0, "id": "a", "completedReps": 8,
                      "completedWeight": {"value": 20, "unit": "kg"}, "isCompleted": True},
                     {"vtype": "set", "index": 1, "id": "b", "completedReps": 7,
                      "completedWeight": {"value": 44, "unit": "lb"}, "isCompleted": True},
                     {"vtype": "set", "index": 2, "id": "c", "reps": 8, "isCompleted": False},
                 ]},
                {"vtype": "history_entry", "exercise": {"id": "plank"},
                 "warmupSets": [], "sets": [{"vtype": "set", "index": 0, "id": "p", "completedSetTimer": 45,
                                             "isCompleted": True}]},
                {"vtype": "history_entry", "exercise": {"id": "abc123"}, "warmupSets": [],
                 "sets": [{"vtype": "set", "index": 0, "id": "x", "completedReps": 12, "isCompleted": True}]},
            ]}],
        "settings": {"exercises": {"abc123": {"vtype": "custom_exercise", "id": "abc123",
                                              "name": "Curl élastique", "isDeleted": False, "meta": {}}}},
    }).encode()


def test_json_import_reads_sets_units_and_names(session):
    from app.services.liftosaur_json import import_liftosaur_json

    res = import_liftosaur_json(session, _backup(), "liftosaur-20261207.json")
    assert res.workouts_added == 1
    names = {e.name for e in session.exec(select(Exercise)).all()}
    assert {"Incline Bench Press, Dumbbell", "Plank", "Curl élastique"} <= names
    sets = session.exec(select(WorkoutSet).order_by(WorkoutSet.id)).all()
    working = [s for s in sets if not s.is_warmup and s.reps]
    assert [s.weight_kg for s in working][:2] == [20, 19.96]
    assert any(s.duration_s == 45 for s in sets)
    w = session.exec(select(Workout)).one()
    assert w.date == date(2026, 12, 7) and w.label == "Haut A · Poussée"


def test_json_and_csv_of_the_same_workout_do_not_duplicate(session):
    from app.services.liftosaur_json import import_liftosaur_json

    import_liftosaur_json(session, _backup(), "a.json")
    again = import_liftosaur_json(session, _backup().replace(b'"id": 1', b'"id": 1 '), "b.json")
    assert again.workouts_added == 0 and again.workouts_skipped == 1


def test_json_import_guesses_muscles_and_flags_legs(session):
    from app.services.muscles import guess_muscles

    assert guess_muscles("Incline Bench Press, Dumbbell")[0]["pecs"] == 1.0
    assert guess_muscles("Hanging Knee Raise") == ({"abdos": 1.0}, False)
    assert guess_muscles("Romanian Deadlift")[1] is True


def test_upload_endpoint_accepts_json(client):
    r = client.post("/api/import/liftosaur", files={"file": ("liftosaur-20261207.json", _backup(), "application/json")})
    assert r.status_code == 200 and r.json()["workouts_added"] == 1


def test_existing_exercise_reused_across_name_variants(session):
    from app.services.exercises import get_or_create_exercise

    a = get_or_create_exercise(session, "Lateral Raise", {"epaules": 1.0})
    b = get_or_create_exercise(session, "Lateral Raise, Dumbbell", {"epaules": 1.0})
    assert a.id == b.id


# ---------- 7. setup checklist, rest evenings, program text ----------

def test_setup_status_tracks_each_connection(client):
    s = client.get("/api/dashboard").json()["setup"]
    assert s == {"goals": False, "access": False, "garmin": False, "liftosaur": False, "yazio": False}
    client.put("/api/settings", json={"kcal_target": 2800})
    client.post("/api/nutrition/health", json={"kcal": "2026-12-05;2700"})
    s = client.get("/api/dashboard").json()["setup"]
    assert s["goals"] and s["yazio"] and not s["liftosaur"]


def test_rest_evenings_are_a_setting(client):
    assert client.get("/api/settings").json()["rest_evenings"] == [2, 3]
    assert client.put("/api/settings", json={"rest_evenings": [4]}).json()["rest_evenings"] == [4]


def test_program_text_is_served(client):
    r = client.get("/api/program")
    assert r.status_code == 200 and "## Haut A · Poussée" in r.json()["text"]
    assert [d["name"] for d in r.json()["days"]][:3] == ["Haut A · Poussée", "Haut B · Tirage", "Haut C · Volume"]


def test_next_target_never_exceeds_the_32kg_dumbbells():
    from app.services.progression import next_target

    nxt = next_target([(32, 10), (32, 10), (32, 10)], "Bent Over One Arm Row")
    assert nxt["weight_kg"] == 32 and nxt["reps"] == 11 and nxt["kind"] == "reps"
    assert "tempo" in nxt["text"]


def test_program_days_carry_french_labels_and_scheme(client):
    days = client.get("/api/program").json()["days"]
    first = days[0]["exercises"][0]
    assert first["name"] == "Incline Bench Press, Dumbbell"
    assert first["label"] == "Développé incliné haltères" and first["scheme"] == "4 × 6 · 20 kg"
    labels = {e["label"] for d in days for e in d["exercises"]}
    assert "Élévations latérales (élastique)" in labels and "Pompes" in labels
    import re

    assert not [lab for lab in labels if re.search(r"\b(Press|Raise|Row|Push|Fly|Curl Up)\b", lab)], labels
