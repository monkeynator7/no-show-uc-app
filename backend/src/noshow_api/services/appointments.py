from dataclasses import dataclass
from datetime import datetime

from sqlalchemy.orm import Session

from noshow_api.domain.appointments import (
    AppointmentStatus,
    cancellation_releases_slot,
    ensure_transition,
)
from noshow_api.domain.errors import NotFoundError
from noshow_api.domain.waitlist import SlotStatus
from noshow_api.models import Appointment, AppointmentStatusEvent, ReleasedSlot


@dataclass(frozen=True)
class TransitionResult:
    appointment: Appointment
    released_slot: ReleasedSlot | None


def change_status(
    session: Session,
    appointment_id: str,
    target: AppointmentStatus,
    *,
    now: datetime,
    staff_id: int | None = None,
) -> TransitionResult:
    """Apply R1 and, for cancellations, R2. Locks the row so concurrent changes serialize."""
    appointment = session.get(Appointment, appointment_id, with_for_update=True)
    if appointment is None:
        raise NotFoundError(f"La cita {appointment_id} no existe.")

    ensure_transition(appointment.status, target, starts_at=appointment.starts_at, now=now)
    session.add(
        AppointmentStatusEvent(
            appointment_id=appointment.id,
            from_status=appointment.status,
            to_status=target,
            changed_at=now,
            changed_by=staff_id,
        )
    )
    appointment.status = target

    released_slot = None
    if target is AppointmentStatus.CANCELLED and cancellation_releases_slot(
        starts_at=appointment.starts_at, cancelled_at=now
    ):
        released_slot = ReleasedSlot(
            source_appointment_id=appointment.id,
            center_id=appointment.center_id,
            professional_id=appointment.professional_id,
            box_id=appointment.box_id,
            specialty_code=appointment.specialty_code,
            starts_at=appointment.starts_at,
            ends_at=appointment.ends_at,
            released_at=now,
            status=SlotStatus.OPEN,
        )
        session.add(released_slot)

    session.flush()
    return TransitionResult(appointment=appointment, released_slot=released_slot)
