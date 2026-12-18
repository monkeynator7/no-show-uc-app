"""R7 and reminder factors: attendance from the history plus the agenda up to now."""

from collections.abc import Collection
from dataclasses import dataclass
from datetime import datetime, time, timedelta

from sqlalchemy import case, func, select, union_all
from sqlalchemy.orm import Session

from noshow_api.config import CLINIC_TZ
from noshow_api.domain.appointments import AppointmentStatus
from noshow_api.domain.waitlist import NO_SHOW_WINDOW
from noshow_api.models import Appointment, AttendanceOutcome, AttendanceRecord


@dataclass(frozen=True)
class AttendanceCounts:
    no_shows: int = 0
    attended: int = 0

    @property
    def visits(self) -> int:
        """Appointments that reached their time: attended or missed (cancellations excluded)."""
        return self.no_shows + self.attended


def attendance_counts(
    session: Session, patient_ids: Collection[str], *, now: datetime, window: timedelta
) -> dict[str, AttendanceCounts]:
    """Attended and missed appointments per patient in `window` up to and including today."""
    if not patient_ids:
        return {}
    today = now.astimezone(CLINIC_TZ).date()
    window_start = today - window
    window_start_at = datetime.combine(window_start, time.min, tzinfo=CLINIC_TZ)

    from_history = select(
        AttendanceRecord.patient_id.label("patient_id"),
        (AttendanceRecord.outcome == AttendanceOutcome.NO_SHOW).label("missed"),
    ).where(
        AttendanceRecord.patient_id.in_(patient_ids),
        AttendanceRecord.outcome.in_([AttendanceOutcome.NO_SHOW, AttendanceOutcome.ATTENDED]),
        AttendanceRecord.occurred_on.between(window_start, today),
    )
    from_agenda = select(
        Appointment.patient_id.label("patient_id"),
        (Appointment.status == AppointmentStatus.NO_SHOW).label("missed"),
    ).where(
        Appointment.patient_id.in_(patient_ids),
        Appointment.status.in_([AppointmentStatus.NO_SHOW, AppointmentStatus.ATTENDED]),
        Appointment.starts_at >= window_start_at,
        Appointment.starts_at <= now,
    )
    events = union_all(from_history, from_agenda).subquery()
    rows = session.execute(
        select(
            events.c.patient_id,
            func.count(case((events.c.missed, 1))),
            func.count(case((~events.c.missed, 1))),
        ).group_by(events.c.patient_id)
    )
    return {pid: AttendanceCounts(no_shows=missed, attended=came) for pid, missed, came in rows}


def no_show_counts(
    session: Session, patient_ids: Collection[str], *, now: datetime
) -> dict[str, int]:
    """No-shows per patient in the 90 days up to and including the reference date (R7)."""
    counts = attendance_counts(session, patient_ids, now=now, window=NO_SHOW_WINDOW)
    return {pid: c.no_shows for pid, c in counts.items() if c.no_shows}
