from app.services.muscles import is_lower_body, map_muscles


def test_bench_maps_to_pecs():
    m = map_muscles(
        ["Pectoralis Major Sternal Head"],
        ["Triceps Brachii", "Deltoid Anterior", "Pectoralis Major Clavicular Head"],
    )
    assert m == {"pecs": 1.0, "bras": 0.5, "epaules": 0.5}


def test_row_maps_to_dos_with_max_not_sum():
    m = map_muscles(["Latissimus Dorsi", "Trapezius Middle Fibers"], ["Biceps Brachii", "Brachialis"])
    assert m == {"dos": 1.0, "bras": 0.5}


def test_legs_ignored_and_flagged():
    assert map_muscles(["Quadriceps", "Gluteus Maximus"], ["Hamstrings"]) == {}
    assert is_lower_body(["Quadriceps", "Gluteus Maximus"]) is True
    assert is_lower_body(["Latissimus Dorsi"]) is False
