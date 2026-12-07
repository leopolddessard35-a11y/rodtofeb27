from sqlmodel import select

from app.models import Workout, WorkoutSet
from app.services.liftosaur_import import import_liftosaur_csv
from app.services.liftosaur_text import import_liftosaur_text, parse_liftosaur_text

SAMPLE = (
    '2026-12-07 17:16:12 +01:00 / program: "Sport" / dayName: "Haut A · Poussée" / week: 1 / dayInWeek: 1'
    """ / duration: 2608s / exercises: {
  Incline Bench Press, Dumbbell / 1x9 14kg, 1x8 14kg, 2x9 14kg / warmup: 1x6 6kg / target: 4x6 12.5kg 90s
  Shoulder Press / 1x8 12kg, 2x8 14kg / warmup: 1x6 8kg / target: 3x6 12.5kg 105s
  Bench Press, Dumbbell / 2x8 20kg, 1x9 20kg / target: 3x8 20kg 75s
  Lateral Raise / 3x8 10kg / warmup: 1x8 8kg / target: 3x12 8kg 45s
  Triceps Extension / 2x12 12kg, 1x10 12kg / warmup: 1x10 10kg / target: 3x10 10kg 60s
}
"""
)


def test_parse_sample():
    [w] = parse_liftosaur_text(SAMPLE)
    assert w.started.isoformat() == "2026-12-07T17:16:12+01:00"
    assert w.day_name == "Haut A · Poussée"
    assert [e.name for e in w.exercises][:2] == ["Incline Bench Press, Dumbbell", "Shoulder Press"]
    incline = w.exercises[0]
    # warmups first, then the work sets expanded: 1x9, 1x8, 2x9 -> 9, 8, 9, 9
    assert [(s.reps, s.weight_kg, s.is_warmup) for s in incline.sets] == [
        (6, 6.0, True), (9, 14.0, False), (8, 14.0, False), (9, 14.0, False), (9, 14.0, False)]
    assert [len(e.sets) for e in w.exercises] == [5, 4, 3, 4, 4]


def test_import_creates_workout_with_sets(session):
    res = import_liftosaur_text(session, SAMPLE)
    assert res.workouts_added == 1 and res.sets_added == 20
    w = session.exec(select(Workout)).one()
    assert res.workout_ids == [w.id]
    assert w.label == "Haut A · Poussée" and str(w.date) == "2026-12-07" and w.source == "liftosaur"
    assert len(session.exec(select(WorkoutSet).where(WorkoutSet.is_warmup)).all()) == 4


def test_pasting_twice_adds_nothing(session):
    import_liftosaur_text(session, SAMPLE)
    res = import_liftosaur_text(session, SAMPLE)
    assert res.workouts_added == 0 and res.workouts_skipped == 1
    assert len(session.exec(select(Workout)).all()) == 1


def test_later_csv_export_does_not_duplicate_the_pasted_workout(session):
    import_liftosaur_text(session, SAMPLE)
    csv = (
        "Workout DateTime,Program,Day Name,Exercise,Is Warmup Set?,Required Reps,Completed Reps,"
        "Is AMRAP?,Required RPE,Completed RPE,Log RPE?,Required Weight Value,Required Weight Unit,"
        "Completed Weight Value,Completed Weight Unit,Ask Weight?,Completed Reps Time,Target Muscles,"
        "Synergist Muscles,Notes\n"
        '2026-12-07T16:16:12.345Z,Sport,D,Lateral Raise,0,12,8,0,,,0,10,kg,10,kg,0,,"Deltoid Lateral","",\n'
    )
    res = import_liftosaur_csv(session, csv.encode(), "x.csv")
    assert res.workouts_added == 0 and res.workouts_skipped == 1


def test_lb_bodyweight_and_rpe():
    text = """2026-12-08 18:00:00 +01:00 / dayName: "B" / exercises: {
  Pull Up / 3x6, 1x5 @9
  Curl / 2x10 30lb
}"""
    [w] = parse_liftosaur_text(text)
    pull, curl = w.exercises
    assert [(s.reps, s.weight_kg, s.rpe) for s in pull.sets] == [(6, None, None)] * 3 + [(5, None, 9.0)]
    assert abs(curl.sets[0].weight_kg - 13.61) < 0.01


def test_several_workouts_in_one_paste():
    other = SAMPLE.replace("2026-12-07 17:16:12", "2026-12-05 10:00:00")
    assert len(parse_liftosaur_text(SAMPLE + "\n" + other)) == 2


def test_not_liftosaur_text_raises(session):
    import pytest

    with pytest.raises(ValueError):
        import_liftosaur_text(session, "bonjour")


def test_endpoint(client):
    r = client.post("/api/import/liftosaur-text", json={"text": SAMPLE})
    assert r.status_code == 200 and r.json()["workouts_added"] == 1
    assert client.post("/api/import/liftosaur-text", json={"text": "rien"}).status_code == 400
