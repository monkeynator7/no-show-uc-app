"""R1 and R2 as pure rules (no database)."""

from itertools import product

import pytest

from noshow_api.domain.appointments import (
    ALLOWED_TRANSITIONS,
    AppointmentStatus,
    cancellation_releases_slot,
    ensure_transition,
)
from noshow_api.domain.errors import InvalidTransitionError
from tests.conftest import at

S = AppointmentStatus
STARTS_AT = at("2026-12-17 10:00")
AFTER_START = at("2026-12-17 10:15")

VALID = {
    (S.SCHEDULED, S.CONFIRMED),
    (S.CONFIRMED, S.ARRIVED),
    (S.ARRIVED, S.ATTENDED),
    (S.SCHEDULED, S.CANCELLED),
    (S.CONFIRMED, S.CANCELLED),
    (S.SCHEDULED, S.NO_SHOW),
    (S.CONFIRMED, S.NO_SHOW),
}


def test_transition_table_matches_r1() -> None:
    assert {(a, b) for a, targets in ALLOWED_TRANSITIONS.items() for b in targets} == VALID


@pytest.mark.parametrize(("current", "target"), sorted(VALID))
def test_valid_transitions_are_accepted(current: S, target: S) -> None:
    ensure_transition(current, target, starts_at=STARTS_AT, now=AFTER_START)


@pytest.mark.parametrize(("current", "target"), [p for p in product(S, S) if p not in VALID])
def test_any_other_transition_is_rejected(current: S, target: S) -> None:
    with pytest.raises(InvalidTransitionError):
        ensure_transition(current, target, starts_at=STARTS_AT, now=AFTER_START)


def test_ca4_attended_cannot_become_no_show(acceptance: dict[str, object]) -> None:
    ca4 = acceptance["CA4"]
    assert isinstance(ca4, dict)
    assert (ca4["estado_actual"], ca4["intento"], ca4["esperado"]) == (
        "atendida",
        "no_asistio",
        "rechazado",
    )
    with pytest.raises(InvalidTransitionError, match="atendida"):
        ensure_transition(S.ATTENDED, S.NO_SHOW, starts_at=STARTS_AT, now=AFTER_START)


def test_no_show_cannot_be_marked_before_the_appointment_starts() -> None:
    with pytest.raises(InvalidTransitionError):
        ensure_transition(S.CONFIRMED, S.NO_SHOW, starts_at=STARTS_AT, now=at("2026-12-17 09:59"))


@pytest.mark.parametrize(
    ("cancelled_at", "releases"),
    [
        ("2026-12-17 08:00", True),
        ("2026-12-17 09:00", True),  # exactly 60 minutes: released
        ("2026-12-17 09:01", False),  # 59 minutes
        ("2026-12-17 09:30", False),  # CA3
        ("2026-12-17 10:30", False),  # after the start
    ],
)
def test_r2_release_threshold(cancelled_at: str, releases: bool) -> None:
    assert (
        cancellation_releases_slot(starts_at=STARTS_AT, cancelled_at=at(cancelled_at)) is releases
    )
