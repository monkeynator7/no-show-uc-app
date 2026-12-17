"""R7: no-show risk from the attendance history plus today's agenda."""

from collections.abc import Collection
from datetime import datetime, time

from sqlalchemy import func, literal_column, select, union_all
from sqlalchemy.orm import Session

from noshow_api.config import CLINIC_TZ
from noshow_api.domain.appointments import AppointmentStatus
from noshow_api.domain.waitlist import NO_SHOW_WINDOW
from noshow_api.models import Appointment, AttendanceOutcome, AttendanceRecord


def no_show_counts(
    session: Session, patient_ids: Collection[str], *, now: datetime
) -> dict[str, int]:
    """No-shows per patient in the 90 days up to and including the reference date."""
    if not patient_ids:
        return {}
    today = now.astimezone(CLINIC_TZ).date()
    window_start = today - NO_SHOW_WINDOW
    window_start_at = datetime.combine(window_start, time.min, tzinfo=CLINIC_TZ)

    from_history = select(AttendanceRecord.patient_id.label("patient_id")).where(
        AttendanceRecord.patient_id.in_(patient_ids),
        AttendanceRecord.outcome == AttendanceOutcome.NO_SHOW,
        AttendanceRecord.occurred_on.between(window_start, today),
    )
    from_agenda = select(Appointment.patient_id.label("patient_id")).where(
        Appointment.patient_id.in_(patient_ids),
        Appointment.status == AppointmentStatus.NO_SHOW,
        Appointment.starts_at >= window_start_at,
        Appointment.starts_at <= now,
    )
    events = union_all(from_history, from_agenda).subquery()
    rows = session.execute(
        select(events.c.patient_id, func.count(literal_column("*"))).group_by(events.c.patient_id)
    )
    return {patient_id: count for patient_id, count in rows}
