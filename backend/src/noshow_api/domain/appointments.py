"""R1 (status machine) and R2 (when a cancellation releases a slot)."""

from datetime import datetime, timedelta
from enum import StrEnum

from noshow_api.domain.errors import InvalidTransitionError


class AppointmentStatus(StrEnum):
    SCHEDULED = "scheduled"
    CONFIRMED = "confirmed"
    ARRIVED = "arrived"
    ATTENDED = "attended"
    CANCELLED = "cancelled"
    NO_SHOW = "no_show"


S = AppointmentStatus

# R1: the only allowed changes. Anything else is rejected.
ALLOWED_TRANSITIONS: dict[AppointmentStatus, frozenset[AppointmentStatus]] = {
    S.SCHEDULED: frozenset({S.CONFIRMED, S.CANCELLED, S.NO_SHOW}),
    S.CONFIRMED: frozenset({S.ARRIVED, S.CANCELLED, S.NO_SHOW}),
    S.ARRIVED: frozenset({S.ATTENDED}),
    S.ATTENDED: frozenset(),
    S.CANCELLED: frozenset(),
    S.NO_SHOW: frozenset(),
}

# Statuses that occupy the box and the patient's time.
ACTIVE_STATUSES: frozenset[AppointmentStatus] = frozenset(
    {S.SCHEDULED, S.CONFIRMED, S.ARRIVED, S.ATTENDED}
)

STATUS_LABELS_ES: dict[AppointmentStatus, str] = {
    S.SCHEDULED: "agendada",
    S.CONFIRMED: "confirmada",
    S.ARRIVED: "llegó",
    S.ATTENDED: "atendida",
    S.CANCELLED: "cancelada",
    S.NO_SHOW: "no asistió",
}

# R2
RELEASE_MIN_LEAD = timedelta(minutes=60)


def ensure_transition(
    current: AppointmentStatus, target: AppointmentStatus, *, starts_at: datetime, now: datetime
) -> None:
    if target not in ALLOWED_TRANSITIONS[current]:
        raise InvalidTransitionError(
            f"No se puede pasar una cita {STATUS_LABELS_ES[current]} a {STATUS_LABELS_ES[target]}."
        )
    if target is S.NO_SHOW and now < starts_at:
        raise InvalidTransitionError("No se puede marcar inasistencia antes de la hora de la cita.")


def cancellation_releases_slot(*, starts_at: datetime, cancelled_at: datetime) -> bool:
    """R2: only a cancellation made 60 minutes or more before the start frees the slot."""
    return starts_at - cancelled_at >= RELEASE_MIN_LEAD


def allowed_targets(
    current: AppointmentStatus, *, starts_at: datetime, now: datetime
) -> list[AppointmentStatus]:
    """Transitions available right now, so the interface only offers valid actions."""
    return [
        target
        for target in AppointmentStatus
        if target in ALLOWED_TRANSITIONS[current] and not (target is S.NO_SHOW and now < starts_at)
    ]
