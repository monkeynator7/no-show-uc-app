"""Read side for the reminder list and the manager's dashboard."""

import base64
import binascii
import json
from collections.abc import Iterator
from datetime import date, datetime
from typing import Any, Literal

from sqlalchemy import ColumnElement, and_, case, func, literal, select, tuple_
from sqlalchemy.orm import Session, aliased

from noshow_api.api.queries import InvalidCursorError, appointments, day_bounds
from noshow_api.api.schemas import (
    CodeName,
    DashboardOut,
    DashboardTotals,
    OfferCounts,
    OfferHistoryPage,
    OfferHistoryRow,
    OfferResponseOut,
    PatientRef,
    ProfessionalRef,
    ReminderOut,
    RemindersOut,
    SpecialtyBreakdown,
)
from noshow_api.domain.appointments import AppointmentStatus
from noshow_api.domain.reminders import (
    HISTORY_WINDOW,
    ReminderFactors,
    reminder_level,
    reminder_reasons,
    reminder_sort_key,
)
from noshow_api.domain.waitlist import OfferOutcome, SlotStatus
from noshow_api.models import (
    Appointment,
    OfferResponse,
    Patient,
    Professional,
    ReleasedSlot,
    SlotOffer,
    Specialty,
    StaffUser,
    WaitlistEntry,
)
from noshow_api.services.risk import attendance_counts

FIRST_VISIT_CODE = 1

# --- Reminders -----------------------------------------------------------------------------


def reminders(session: Session, *, center_id: str, day: date, now: datetime) -> RemindersOut:
    """Appointments still to happen that day, the likeliest to be missed first."""
    start, end = day_bounds(day)
    pending = appointments(
        session,
        Appointment.center_id == center_id,
        Appointment.starts_at >= start,
        Appointment.starts_at < end,
        Appointment.status.in_([AppointmentStatus.SCHEDULED, AppointmentStatus.CONFIRMED]),
        now=now,
    )
    history = attendance_counts(
        session, {a.patient.id for a in pending}, now=now, window=HISTORY_WINDOW
    )
    ranked = sorted(
        (
            (
                ReminderFactors(
                    starts_at=a.starts_at,
                    recent_no_shows=a.patient.recent_no_shows,
                    no_shows_6m=history[a.patient.id].no_shows if a.patient.id in history else 0,
                    visits_6m=history[a.patient.id].visits if a.patient.id in history else 0,
                    first_visit=a.consultation_type.code == FIRST_VISIT_CODE,
                    confirmed=a.status is AppointmentStatus.CONFIRMED,
                ),
                a,
            )
            for a in pending
        ),
        key=lambda pair: reminder_sort_key(pair[0]),
    )
    return RemindersOut(
        date=day,
        items=[
            ReminderOut(
                rank=i,
                level=reminder_level(factors),
                reasons=reminder_reasons(factors),
                appointment=a,
            )
            for i, (factors, a) in enumerate(ranked, start=1)
        ],
    )


# --- Dashboard -----------------------------------------------------------------------------


def _range(from_date: date, to_date: date) -> tuple[datetime, datetime]:
    return day_bounds(from_date)[0], day_bounds(to_date)[1]


def dashboard(
    session: Session, *, center_id: str, from_date: date, to_date: date, now: datetime
) -> DashboardOut:
    """Released, recovered and lost slots in a range of days, aggregated in the database."""
    start, end = _range(from_date, to_date)

    slot_rows = session.execute(
        select(
            ReleasedSlot.specialty_code,
            func.count(),
            func.count(case((ReleasedSlot.status == SlotStatus.RECOVERED, 1))),
            func.count(
                case(
                    (and_(ReleasedSlot.status == SlotStatus.OPEN, ReleasedSlot.starts_at > now), 1)
                )
            ),
            func.count(
                case(
                    (and_(ReleasedSlot.status == SlotStatus.OPEN, ReleasedSlot.starts_at <= now), 1)
                )
            ),
        )
        .where(
            ReleasedSlot.center_id == center_id,
            ReleasedSlot.starts_at >= start,
            ReleasedSlot.starts_at < end,
        )
        .group_by(ReleasedSlot.specialty_code)
    ).all()

    # A cancellation without a released slot came in under 60 minutes (R2): that hour is lost.
    loss_rows = session.execute(
        select(
            Appointment.specialty_code,
            func.count(case((Appointment.status == AppointmentStatus.NO_SHOW, 1))),
            func.count(
                case(
                    (
                        and_(
                            Appointment.status == AppointmentStatus.CANCELLED,
                            ReleasedSlot.id.is_(None),
                        ),
                        1,
                    )
                )
            ),
        )
        .outerjoin(ReleasedSlot, ReleasedSlot.source_appointment_id == Appointment.id)
        .where(
            Appointment.center_id == center_id,
            Appointment.starts_at >= start,
            Appointment.starts_at < end,
            Appointment.status.in_([AppointmentStatus.NO_SHOW, AppointmentStatus.CANCELLED]),
        )
        .group_by(Appointment.specialty_code)
    ).all()

    offer_rows = session.execute(
        select(OfferResponse.outcome, func.count())
        .select_from(SlotOffer)
        .join(ReleasedSlot, ReleasedSlot.id == SlotOffer.slot_id)
        .outerjoin(OfferResponse, OfferResponse.offer_id == SlotOffer.id)
        .where(
            ReleasedSlot.center_id == center_id,
            ReleasedSlot.starts_at >= start,
            ReleasedSlot.starts_at < end,
        )
        .group_by(OfferResponse.outcome)
    ).all()

    by_code: dict[int, dict[str, int]] = {}
    for code, released, recovered, still_open, unrecovered in slot_rows:
        by_code.setdefault(code, {}).update(
            released=released, recovered=recovered, open=still_open, unrecovered=unrecovered
        )
    for code, no_shows, late in loss_rows:
        by_code.setdefault(code, {}).update(no_shows=no_shows, late_cancellations=late)

    names = {
        s.code: s
        for s in session.scalars(select(Specialty).where(Specialty.code.in_(by_code))).all()
    }
    fields = ("released", "recovered", "open", "unrecovered", "no_shows", "late_cancellations")
    breakdown = [
        SpecialtyBreakdown(
            specialty=CodeName.model_validate(names[code]),
            **{f: counts.get(f, 0) for f in fields},
        )
        for code, counts in by_code.items()
    ]
    # Where the most hours are lost comes first.
    breakdown.sort(
        key=lambda b: (-(b.unrecovered + b.no_shows + b.late_cancellations), b.specialty.name)
    )
    totals = {f: sum(getattr(b, f) for b in breakdown) for f in fields}
    outcomes: dict[OfferOutcome | None, int] = {outcome: count for outcome, count in offer_rows}

    return DashboardOut(
        from_date=from_date,
        to_date=to_date,
        now=now,
        totals=DashboardTotals(
            **totals,
            recovery_rate=totals["recovered"] / totals["released"] if totals["released"] else None,
        ),
        offers=OfferCounts(
            total=sum(outcomes.values()),
            accepted=outcomes.get(OfferOutcome.ACCEPTED, 0),
            declined=outcomes.get(OfferOutcome.DECLINED, 0),
            no_answer=outcomes.get(OfferOutcome.NO_ANSWER, 0),
            opted_out=outcomes.get(OfferOutcome.OPTED_OUT, 0),
            pending=outcomes.get(None, 0),
        ),
        by_specialty=breakdown,
    )


# --- Offer history -------------------------------------------------------------------------

OutcomeFilter = OfferOutcome | Literal["pending"]


def _encode(offered_at: datetime, offer_id: int) -> str:
    raw = json.dumps({"t": offered_at.isoformat(), "i": offer_id})
    return base64.urlsafe_b64encode(raw.encode()).decode()


def _decode(cursor: str) -> tuple[datetime, int]:
    try:
        data: dict[str, Any] = json.loads(base64.urlsafe_b64decode(cursor.encode()))
        return datetime.fromisoformat(data["t"]), int(data["i"])
    except (binascii.Error, ValueError, KeyError, TypeError) as exc:
        raise InvalidCursorError("Cursor inválido.") from exc


def _history_rows(
    session: Session,
    *,
    center_id: str,
    from_date: date,
    to_date: date,
    outcome: OutcomeFilter | None,
    after: tuple[datetime, int] | None = None,
    limit: int | None = None,
) -> list[OfferHistoryRow]:
    start, end = _range(from_date, to_date)
    offered_by = aliased(StaffUser)
    responded_by = aliased(StaffUser)
    where: list[ColumnElement[bool]] = [
        ReleasedSlot.center_id == center_id,
        ReleasedSlot.starts_at >= start,
        ReleasedSlot.starts_at < end,
    ]
    if outcome == "pending":
        where.append(OfferResponse.offer_id.is_(None))
    elif outcome is not None:
        where.append(OfferResponse.outcome == outcome)
    if after is not None:
        # Newest first: the next page holds offers strictly older than the last one shown.
        where.append(
            tuple_(SlotOffer.offered_at, SlotOffer.id)
            < tuple_(literal(after[0]), literal(after[1]))
        )

    query = (
        select(
            SlotOffer,
            WaitlistEntry.priority,
            Patient,
            OfferResponse,
            offered_by.full_name,
            responded_by.full_name,
            ReleasedSlot.starts_at,
            Specialty,
            Professional,
        )
        .join(WaitlistEntry, WaitlistEntry.id == SlotOffer.waitlist_entry_id)
        .join(Patient, Patient.id == WaitlistEntry.patient_id)
        .join(ReleasedSlot, ReleasedSlot.id == SlotOffer.slot_id)
        .join(Specialty, Specialty.code == ReleasedSlot.specialty_code)
        .join(Professional, Professional.id == ReleasedSlot.professional_id)
        .outerjoin(OfferResponse, OfferResponse.offer_id == SlotOffer.id)
        .outerjoin(offered_by, offered_by.id == SlotOffer.offered_by)
        .outerjoin(responded_by, responded_by.id == OfferResponse.responded_by)
        .where(*where)
        .order_by(SlotOffer.offered_at.desc(), SlotOffer.id.desc())
    )
    if limit is not None:
        query = query.limit(limit)
    return [
        OfferHistoryRow(
            offer_id=offer.id,
            offered_at=offer.offered_at,
            offered_by=offered_name,
            slot_id=offer.slot_id,
            slot_starts_at=slot_starts_at,
            specialty=CodeName.model_validate(specialty),
            professional=ProfessionalRef.model_validate(professional),
            patient=PatientRef.model_validate(patient),
            priority=priority,
            response=None
            if response is None
            else OfferResponseOut(
                outcome=response.outcome,
                responded_at=response.responded_at,
                responded_by=responded_name,
            ),
        )
        for (
            offer,
            priority,
            patient,
            response,
            offered_name,
            responded_name,
            slot_starts_at,
            specialty,
            professional,
        ) in session.execute(query).all()
    ]


def offer_history(
    session: Session,
    *,
    center_id: str,
    from_date: date,
    to_date: date,
    outcome: OutcomeFilter | None,
    limit: int,
    cursor: str | None,
) -> OfferHistoryPage:
    rows = _history_rows(
        session,
        center_id=center_id,
        from_date=from_date,
        to_date=to_date,
        outcome=outcome,
        after=_decode(cursor) if cursor else None,
        limit=limit + 1,
    )
    page = rows[:limit]
    next_cursor = _encode(page[-1].offered_at, page[-1].offer_id) if len(rows) > limit else None
    return OfferHistoryPage(items=page, next_cursor=next_cursor)


OUTCOME_ES = {
    OfferOutcome.ACCEPTED: "Aceptó",
    OfferOutcome.DECLINED: "Rechaza atención",
    OfferOutcome.NO_ANSWER: "No contestó",
    OfferOutcome.OPTED_OUT: "Sale de lista de espera",
}
PRIORITY_ES = {"high": "Alta", "medium": "Media", "low": "Baja"}
CSV_HEADER = (
    "oferta",
    "ofrecida",
    "ofrecida_por",
    "cupo",
    "hora_cupo",
    "especialidad_codigo",
    "especialidad",
    "profesional",
    "paciente",
    "prioridad",
    "respuesta",
    "respondida",
    "respondida_por",
)


def offer_history_csv(
    session: Session,
    *,
    center_id: str,
    from_date: date,
    to_date: date,
    outcome: OutcomeFilter | None,
) -> Iterator[list[str]]:
    """Every offer in the range as CSV rows, header first. Spanish labels, clinic time."""
    yield list(CSV_HEADER)
    for r in _history_rows(
        session, center_id=center_id, from_date=from_date, to_date=to_date, outcome=outcome
    ):
        yield [
            str(r.offer_id),
            r.offered_at.isoformat(),
            r.offered_by or "",
            str(r.slot_id),
            r.slot_starts_at.isoformat(),
            str(r.specialty.code),
            r.specialty.name,
            r.professional.full_name,
            r.patient.id,
            PRIORITY_ES[r.priority],
            OUTCOME_ES[r.response.outcome] if r.response else "Esperando respuesta",
            r.response.responded_at.isoformat() if r.response else "",
            (r.response.responded_by or "") if r.response else "",
        ]
