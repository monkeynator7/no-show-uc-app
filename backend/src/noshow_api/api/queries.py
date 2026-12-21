"""Read side: builds the API response models with a fixed number of queries per request."""

import base64
import binascii
import json
from collections.abc import Collection, Sequence
from datetime import date, datetime, time, timedelta
from typing import Any

from sqlalchemy import ColumnElement, exists, select
from sqlalchemy.orm import Session, aliased

from noshow_api.api.schemas import (
    AgendaOut,
    AgendaPatient,
    AppointmentOut,
    BoxRef,
    CandidateOut,
    CandidatesPage,
    CodeName,
    ContactLogEntry,
    ContactLogOut,
    OfferOut,
    OfferResponseOut,
    PatientRef,
    ProfessionalRef,
    SkippedCandidateOut,
    SlotDetailOut,
    SlotOut,
    WaitlistEntryOut,
)
from noshow_api.config import CLINIC_TZ
from noshow_api.domain.appointments import allowed_targets
from noshow_api.domain.errors import NotFoundError
from noshow_api.domain.waitlist import Priority, SlotStatus, is_no_show_risk
from noshow_api.models import (
    Appointment,
    Box,
    ConsultationType,
    OfferResponse,
    Patient,
    Professional,
    ReleasedSlot,
    SlotOffer,
    Specialty,
    StaffUser,
    WaitlistEntry,
)
from noshow_api.services import slots as slot_service
from noshow_api.services.risk import no_show_counts

PRIORITY_LABELS_ES = {Priority.HIGH: "Alta", Priority.MEDIUM: "Media", Priority.LOW: "Baja"}


def day_bounds(day: date) -> tuple[datetime, datetime]:
    start = datetime.combine(day, time.min, tzinfo=CLINIC_TZ)
    return start, start + timedelta(days=1)


def _patient_risk(
    session: Session, patients: Collection[Patient], now: datetime
) -> dict[str, AgendaPatient]:
    counts = no_show_counts(session, {p.id for p in patients}, now=now)
    return {
        p.id: AgendaPatient(
            id=p.id,
            full_name=p.full_name,
            phone=p.phone,
            recent_no_shows=counts.get(p.id, 0),
            no_show_risk=is_no_show_risk(counts.get(p.id, 0)),
        )
        for p in patients
    }


# --- Appointments --------------------------------------------------------------------------


def appointments(
    session: Session, *where: ColumnElement[bool], now: datetime
) -> list[AppointmentOut]:
    rows = session.execute(
        select(
            Appointment, Patient, Professional, Box, Specialty, ConsultationType, ReleasedSlot.id
        )
        .join(Patient, Patient.id == Appointment.patient_id)
        .join(Professional, Professional.id == Appointment.professional_id)
        .join(Box, Box.id == Appointment.box_id)
        .join(Specialty, Specialty.code == Appointment.specialty_code)
        .join(ConsultationType, ConsultationType.code == Appointment.consultation_type_code)
        .outerjoin(ReleasedSlot, ReleasedSlot.source_appointment_id == Appointment.id)
        .where(*where)
        .order_by(Appointment.starts_at, Box.code)
    ).all()
    patients = _patient_risk(session, {row[1] for row in rows}, now)
    return [
        AppointmentOut(
            id=appt.id,
            center_id=appt.center_id,
            starts_at=appt.starts_at,
            ends_at=appt.ends_at,
            status=appt.status,
            allowed_transitions=allowed_targets(appt.status, starts_at=appt.starts_at, now=now),
            source=appt.source,
            professional=ProfessionalRef.model_validate(professional),
            box=BoxRef.model_validate(box),
            specialty=CodeName.model_validate(specialty),
            consultation_type=CodeName.model_validate(consultation_type),
            patient=patients[patient.id],
            released_slot_id=slot_id,
        )
        for appt, patient, professional, box, specialty, consultation_type, slot_id in rows
    ]


def appointment(session: Session, appointment_id: str, *, now: datetime) -> AppointmentOut:
    found = appointments(session, Appointment.id == appointment_id, now=now)
    if not found:
        raise NotFoundError(f"La cita {appointment_id} no existe.")
    return found[0]


def agenda(session: Session, *, center_id: str, day: date, now: datetime) -> AgendaOut:
    start, end = day_bounds(day)
    return AgendaOut(
        date=day,
        center_id=center_id,
        now=now,
        appointments=appointments(
            session,
            Appointment.center_id == center_id,
            Appointment.starts_at >= start,
            Appointment.starts_at < end,
            now=now,
        ),
    )


# --- Offers --------------------------------------------------------------------------------


def offers(session: Session, *where: ColumnElement[bool]) -> list[OfferOut]:
    offered_by = aliased(StaffUser)
    responded_by = aliased(StaffUser)
    rows = session.execute(
        select(
            SlotOffer,
            WaitlistEntry,
            Patient,
            OfferResponse,
            offered_by.full_name,
            responded_by.full_name,
        )
        .join(WaitlistEntry, WaitlistEntry.id == SlotOffer.waitlist_entry_id)
        .join(Patient, Patient.id == WaitlistEntry.patient_id)
        .outerjoin(OfferResponse, OfferResponse.offer_id == SlotOffer.id)
        .outerjoin(offered_by, offered_by.id == SlotOffer.offered_by)
        .outerjoin(responded_by, responded_by.id == OfferResponse.responded_by)
        .where(*where)
        .order_by(SlotOffer.offered_at, SlotOffer.id)
    ).all()
    return [
        OfferOut(
            id=offer.id,
            slot_id=offer.slot_id,
            offered_at=offer.offered_at,
            offered_by=offered_name,
            waitlist_entry_id=entry.id,
            priority=entry.priority,
            entered_on=entry.entered_on,
            patient=PatientRef.model_validate(patient),
            response=None
            if response is None
            else OfferResponseOut(
                outcome=response.outcome,
                responded_at=response.responded_at,
                responded_by=responded_name,
            ),
        )
        for offer, entry, patient, response, offered_name, responded_name in rows
    ]


def offer(session: Session, offer_id: int) -> OfferOut:
    found = offers(session, SlotOffer.id == offer_id)
    if not found:
        raise NotFoundError(f"La oferta {offer_id} no existe.")
    return found[0]


# --- Slots ---------------------------------------------------------------------------------


def slots(session: Session, *where: ColumnElement[bool]) -> list[SlotDetailOut]:
    rows = session.execute(
        select(ReleasedSlot, Specialty, Professional, Box)
        .join(Specialty, Specialty.code == ReleasedSlot.specialty_code)
        .join(Professional, Professional.id == ReleasedSlot.professional_id)
        .join(Box, Box.id == ReleasedSlot.box_id)
        .where(*where)
        .order_by(ReleasedSlot.starts_at, Box.code)
    ).all()
    by_slot: dict[int, list[OfferOut]] = {}
    if rows:
        for o in offers(session, SlotOffer.slot_id.in_([row[0].id for row in rows])):
            by_slot.setdefault(o.slot_id, []).append(o)
    return [
        SlotDetailOut(
            id=slot.id,
            center_id=slot.center_id,
            starts_at=slot.starts_at,
            ends_at=slot.ends_at,
            released_at=slot.released_at,
            status=slot.status,
            specialty=CodeName.model_validate(specialty),
            professional=ProfessionalRef.model_validate(professional),
            box=BoxRef.model_validate(box),
            source_appointment_id=slot.source_appointment_id,
            recovered_appointment_id=slot.recovered_appointment_id,
            pending_offer=next((o for o in by_slot.get(slot.id, []) if o.response is None), None),
            offers=by_slot.get(slot.id, []),
        )
        for slot, specialty, professional, box in rows
    ]


def slot(session: Session, slot_id: int) -> SlotDetailOut:
    found = slots(session, ReleasedSlot.id == slot_id)
    if not found:
        raise NotFoundError(f"El cupo {slot_id} no existe.")
    return found[0]


def slot_summary(session: Session, slot_id: int) -> SlotOut:
    return SlotOut.model_validate(slot(session, slot_id).model_dump(exclude={"offers"}))


def day_slots(
    session: Session, *, center_id: str, day: date, status: SlotStatus | None
) -> list[SlotDetailOut]:
    start, end = day_bounds(day)
    where = [
        ReleasedSlot.center_id == center_id,
        ReleasedSlot.starts_at >= start,
        ReleasedSlot.starts_at < end,
    ]
    if status is not None:
        where.append(ReleasedSlot.status == status)
    return slots(session, *where)


# --- Candidates (R3 + R4) -------------------------------------------------------------------


class InvalidCursorError(ValueError):
    pass


def encode_cursor(key: slot_service.QueueKey, position: int) -> str:
    raw = json.dumps(
        {"p": key.priority.value, "d": key.entered_on.isoformat(), "i": key.entry_id, "n": position}
    )
    return base64.urlsafe_b64encode(raw.encode()).decode()


def decode_cursor(cursor: str) -> tuple[slot_service.QueueKey, int]:
    try:
        data: dict[str, Any] = json.loads(base64.urlsafe_b64decode(cursor.encode()))
        key = slot_service.QueueKey(
            Priority(data["p"]), date.fromisoformat(data["d"]), int(data["i"])
        )
        return key, int(data["n"])
    except (binascii.Error, ValueError, KeyError, TypeError) as exc:
        raise InvalidCursorError("Cursor inválido.") from exc


def _waiting_reason(priority: Priority, entered_on: date, days: int) -> str:
    return (
        f"Prioridad {PRIORITY_LABELS_ES[priority].lower()}, en lista desde el "
        f"{entered_on:%d-%m-%Y} ({days} días)."
    )


def candidates(
    session: Session, slot_id: int, *, now: datetime, limit: int, cursor: str | None
) -> CandidatesPage:
    released = slot_service.get_slot(session, slot_id)
    after, offset = decode_cursor(cursor) if cursor else (None, 0)
    # One extra row tells whether there is a next page without a COUNT over the whole list.
    page = slot_service.eligible_candidates(session, released, limit=limit + 1, after=after)
    has_more = len(page) > limit
    page = page[:limit]
    today = now.astimezone(CLINIC_TZ).date()

    items = [
        CandidateOut(
            position=offset + i,
            waitlist_entry_id=c.entry.id,
            patient=PatientRef.model_validate(c.patient),
            priority=c.entry.priority,
            entered_on=c.entry.entered_on,
            days_waiting=(today - c.entry.entered_on).days,
            reason=_waiting_reason(
                c.entry.priority, c.entry.entered_on, (today - c.entry.entered_on).days
            ),
        )
        for i, c in enumerate(page, start=1)
    ]
    next_cursor = None
    if has_more:
        last = page[-1].entry
        next_cursor = encode_cursor(
            slot_service.QueueKey(last.priority, last.entered_on, last.id), offset + len(page)
        )
    skipped = [
        SkippedCandidateOut(
            waitlist_entry_id=s.entry.id,
            patient=PatientRef.model_validate(s.patient),
            priority=s.entry.priority,
            entered_on=s.entry.entered_on,
            reason=f"Tiene la cita {s.conflicting_appointment_id} a esa misma hora.",
        )
        for s in slot_service.skipped_candidates(session, released)
    ]
    return CandidatesPage(items=items, next_cursor=next_cursor, skipped=skipped)


# --- Patients ------------------------------------------------------------------------------


def _in_center(center_id: str) -> ColumnElement[bool]:
    """A patient belongs to a center when it has an appointment or a waitlist entry there."""
    return exists().where(
        Appointment.patient_id == Patient.id, Appointment.center_id == center_id
    ) | exists().where(WaitlistEntry.patient_id == Patient.id, WaitlistEntry.center_id == center_id)


def search_patients(
    session: Session, query: str, *, center_id: str, limit: int
) -> Sequence[Patient]:
    pattern = "%" + query.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
    return session.scalars(
        select(Patient)
        .where(
            Patient.id.ilike(pattern, escape="\\") | Patient.full_name.ilike(pattern, escape="\\"),
            _in_center(center_id),
        )
        .order_by(Patient.id)
        .limit(limit)
    ).all()


def contact_log(
    session: Session, patient_id: str, *, center_id: str, now: datetime
) -> ContactLogOut:
    # Another center's patient reads as missing, so the API does not reveal who exists elsewhere.
    patient = session.scalars(
        select(Patient).where(Patient.id == patient_id, _in_center(center_id))
    ).one_or_none()
    if patient is None:
        raise NotFoundError(f"El paciente {patient_id} no existe.")

    entries = session.execute(
        select(WaitlistEntry, Specialty)
        .join(Specialty, Specialty.code == WaitlistEntry.specialty_code)
        .where(WaitlistEntry.patient_id == patient_id, WaitlistEntry.center_id == center_id)
        .order_by(WaitlistEntry.entered_on)
    ).all()
    patient_offers = offers(
        session, WaitlistEntry.patient_id == patient_id, WaitlistEntry.center_id == center_id
    )
    slot_info = {
        s.id: s for s in slots(session, ReleasedSlot.id.in_({o.slot_id for o in patient_offers}))
    }
    return ContactLogOut(
        patient=_patient_risk(session, [patient], now)[patient.id],
        waitlist=[
            WaitlistEntryOut(
                id=entry.id,
                specialty=CodeName.model_validate(specialty),
                center_id=entry.center_id,
                priority=entry.priority,
                entered_on=entry.entered_on,
                status=entry.status,
                closed_at=entry.closed_at,
            )
            for entry, specialty in entries
        ],
        contacts=[
            ContactLogEntry(
                offer_id=o.id,
                offered_at=o.offered_at,
                offered_by=o.offered_by,
                slot_id=o.slot_id,
                slot_starts_at=slot_info[o.slot_id].starts_at,
                specialty=slot_info[o.slot_id].specialty,
                professional=slot_info[o.slot_id].professional,
                response=o.response,
            )
            for o in reversed(patient_offers)
        ],
    )
