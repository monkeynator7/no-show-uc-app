"""Offering a released slot to the waitlist: R3 (order), R4 (eligibility), R5 (offer log)."""

from dataclasses import dataclass
from datetime import date, datetime

from sqlalchemy import Select, and_, exists, literal, select, tuple_
from sqlalchemy.orm import Session, aliased

from noshow_api.domain.appointments import ACTIVE_STATUSES, AppointmentStatus
from noshow_api.domain.errors import (
    NotFoundError,
    NotOnWaitlistError,
    OfferAlreadyAnsweredError,
    SchedulingConflictError,
    SlotNotOfferableError,
)
from noshow_api.domain.waitlist import OfferOutcome, Priority, SlotStatus, WaitlistStatus
from noshow_api.models import (
    Appointment,
    AppointmentSource,
    ConsultationType,
    OfferResponse,
    Patient,
    ReleasedSlot,
    SlotOffer,
    WaitlistEntry,
)

# Patients taken from the waitlist come for their first visit with the specialist (N°231 code 1).
FIRST_VISIT_CODE = 1


@dataclass(frozen=True)
class QueueKey:
    """Keyset cursor: position after the last row of the previous page (R3 sort key)."""

    priority: Priority
    entered_on: date
    entry_id: int


@dataclass(frozen=True)
class Candidate:
    entry: WaitlistEntry
    patient: Patient


@dataclass(frozen=True)
class SkippedCandidate:
    entry: WaitlistEntry
    patient: Patient
    conflicting_appointment_id: str


@dataclass(frozen=True)
class RespondResult:
    response: OfferResponse
    appointment: Appointment | None
    next_offer: SlotOffer | None


def _overlapping_appointment(slot: ReleasedSlot, patient_id: object) -> Select[str]:
    """Active appointment of the patient that overlaps the slot time (R4)."""
    return select(Appointment.id).where(
        Appointment.patient_id == patient_id,
        Appointment.status.in_(ACTIVE_STATUSES),
        Appointment.starts_at < slot.ends_at,
        Appointment.ends_at > slot.starts_at,
    )


def _queue(slot: ReleasedSlot) -> Select[WaitlistEntry, Patient]:
    """People waiting for this specialty in this center (R4), in clinical order (R3),
    excluding anyone already contacted for this same slot and anyone who is being offered
    another slot right now (they keep their place and come back once they answer)."""
    already_offered = exists().where(
        SlotOffer.slot_id == slot.id, SlotOffer.waitlist_entry_id == WaitlistEntry.id
    )
    other_offer = aliased(SlotOffer)
    offer_in_progress = exists().where(
        other_offer.waitlist_entry_id == WaitlistEntry.id,
        ~exists().where(OfferResponse.offer_id == other_offer.id),
    )
    return (
        select(WaitlistEntry, Patient)
        .join(Patient, Patient.id == WaitlistEntry.patient_id)
        .where(
            WaitlistEntry.center_id == slot.center_id,
            WaitlistEntry.specialty_code == slot.specialty_code,
            WaitlistEntry.status == WaitlistStatus.ACTIVE,
            ~already_offered,
            ~offer_in_progress,
        )
        .order_by(WaitlistEntry.priority, WaitlistEntry.entered_on, WaitlistEntry.id)
    )


def get_slot(session: Session, slot_id: int, *, for_update: bool = False) -> ReleasedSlot:
    slot = session.get(ReleasedSlot, slot_id, with_for_update=for_update)
    if slot is None:
        raise NotFoundError(f"El cupo {slot_id} no existe.")
    return slot


def eligible_candidates(
    session: Session, slot: ReleasedSlot, *, limit: int = 5, after: QueueKey | None = None
) -> list[Candidate]:
    query = _queue(slot).where(~exists(_overlapping_appointment(slot, WaitlistEntry.patient_id)))
    if after is not None:
        query = query.where(
            tuple_(WaitlistEntry.priority, WaitlistEntry.entered_on, WaitlistEntry.id)
            > tuple_(
                literal(after.priority, WaitlistEntry.priority.type),
                after.entered_on,
                after.entry_id,
            )
        )
    rows = session.execute(query.limit(limit))
    return [Candidate(entry=entry, patient=patient) for entry, patient in rows]


def skipped_candidates(session: Session, slot: ReleasedSlot) -> list[SkippedCandidate]:
    """People who would qualify by specialty and center but already have an appointment
    at that time (R4). Shown so the secretary understands why they were skipped."""
    conflict = aliased(Appointment)
    query = (
        _queue(slot)
        .add_columns(conflict.id)
        .join(
            conflict,
            and_(
                conflict.patient_id == WaitlistEntry.patient_id,
                conflict.status.in_(ACTIVE_STATUSES),
                conflict.starts_at < slot.ends_at,
                conflict.ends_at > slot.starts_at,
            ),
        )
    )
    return [
        SkippedCandidate(entry=entry, patient=patient, conflicting_appointment_id=appt_id)
        for entry, patient, appt_id in session.execute(query)
    ]


def pending_offer(session: Session, slot_id: int) -> SlotOffer | None:
    answered = exists().where(OfferResponse.offer_id == SlotOffer.id)
    return session.scalars(
        select(SlotOffer).where(SlotOffer.slot_id == slot_id, ~answered)
    ).one_or_none()


def _ensure_offerable(slot: ReleasedSlot, now: datetime) -> None:
    if slot.status is not SlotStatus.OPEN:
        raise SlotNotOfferableError("Este cupo ya fue recuperado.")
    if now >= slot.starts_at:
        raise SlotNotOfferableError("La hora de este cupo ya pasó.")


def _create_offer(
    session: Session, slot: ReleasedSlot, *, now: datetime, staff_id: int | None
) -> SlotOffer | None:
    candidates = eligible_candidates(session, slot, limit=1)
    if not candidates:
        return None
    offer = SlotOffer(
        slot_id=slot.id,
        waitlist_entry_id=candidates[0].entry.id,
        offered_at=now,
        offered_by=staff_id,
    )
    session.add(offer)
    session.flush()
    return offer


def offer_next(
    session: Session, slot_id: int, *, now: datetime, staff_id: int | None = None
) -> SlotOffer:
    """Offer the slot to the first eligible person. The server chooses, never the client,
    so the order of R3 cannot be skipped."""
    slot = get_slot(session, slot_id, for_update=True)
    _ensure_offerable(slot, now)
    if pending_offer(session, slot.id) is not None:
        raise SlotNotOfferableError(
            "Ya hay una oferta en curso para este cupo: registra su respuesta primero."
        )
    offer = _create_offer(session, slot, now=now, staff_id=staff_id)
    if offer is None:
        raise SlotNotOfferableError("No quedan personas elegibles en la lista de espera.")
    return offer


def respond(
    session: Session,
    offer_id: int,
    outcome: OfferOutcome,
    *,
    now: datetime,
    staff_id: int | None = None,
) -> RespondResult:
    """Record the answer (R5). Declining or not answering keeps the person on the list and
    passes the slot to the next one; opting out removes them from the list."""
    offer = session.get(SlotOffer, offer_id)
    if offer is None:
        raise NotFoundError(f"La oferta {offer_id} no existe.")
    slot = get_slot(session, offer.slot_id, for_update=True)
    if session.get(OfferResponse, offer.id) is not None:
        raise OfferAlreadyAnsweredError("Esta oferta ya tiene una respuesta registrada.")
    entry = session.get(WaitlistEntry, offer.waitlist_entry_id, with_for_update=True)
    if entry is None:  # pragma: no cover - guaranteed by the foreign key
        raise NotFoundError(f"La inscripción {offer.waitlist_entry_id} no existe.")
    # The person may have been booked or left the list through another slot meanwhile.
    if outcome in (OfferOutcome.ACCEPTED, OfferOutcome.OPTED_OUT) and (
        entry.status is not WaitlistStatus.ACTIVE
    ):
        raise NotOnWaitlistError(
            f"{entry.patient_id} ya no está en la lista de espera; registra otra respuesta."
        )

    appointment = None
    if outcome is OfferOutcome.ACCEPTED:
        _ensure_offerable(slot, now)
        conflict = session.scalars(_overlapping_appointment(slot, entry.patient_id)).first()
        if conflict is not None:
            raise SchedulingConflictError(
                f"{entry.patient_id} ya tiene la cita {conflict} a esa hora."
            )
        appointment = Appointment(
            center_id=slot.center_id,
            professional_id=slot.professional_id,
            box_id=slot.box_id,
            specialty_code=slot.specialty_code,
            consultation_type_code=FIRST_VISIT_CODE,
            patient_id=entry.patient_id,
            starts_at=slot.starts_at,
            ends_at=slot.ends_at,
            status=AppointmentStatus.CONFIRMED,
            source=AppointmentSource.WAITLIST,
        )
        session.add(appointment)
        session.flush()
        slot.status = SlotStatus.RECOVERED
        slot.recovered_appointment_id = appointment.id
        entry.status = WaitlistStatus.SCHEDULED
        entry.closed_at = now
    elif outcome is OfferOutcome.OPTED_OUT:
        entry.status = WaitlistStatus.OPTED_OUT
        entry.closed_at = now

    response = OfferResponse(
        offer_id=offer.id, outcome=outcome, responded_at=now, responded_by=staff_id
    )
    session.add(response)
    session.flush()

    next_offer = None
    if (
        outcome is not OfferOutcome.ACCEPTED
        and slot.status is SlotStatus.OPEN
        and now < slot.starts_at
    ):
        next_offer = _create_offer(session, slot, now=now, staff_id=staff_id)
    return RespondResult(response=response, appointment=appointment, next_offer=next_offer)


def opt_out(session: Session, entry_id: int, *, now: datetime) -> WaitlistEntry:
    """The person asks to leave the waitlist outside of a slot offer."""
    entry = session.get(WaitlistEntry, entry_id, with_for_update=True)
    if entry is None:
        raise NotFoundError(f"La inscripción {entry_id} no existe.")
    if entry.status is not WaitlistStatus.ACTIVE:
        raise NotOnWaitlistError("Esta persona ya no está en la lista de espera.")
    entry.status = WaitlistStatus.OPTED_OUT
    entry.closed_at = now
    session.flush()
    return entry


def book_manually(
    session: Session,
    slot_id: int,
    *,
    patient_id: str,
    consultation_type_code: int,
    now: datetime,
) -> Appointment:
    """«Citar de 0»: the secretary fills the slot with a patient of her choice."""
    slot = get_slot(session, slot_id, for_update=True)
    _ensure_offerable(slot, now)
    if pending_offer(session, slot.id) is not None:
        raise SlotNotOfferableError(
            "Hay una oferta en curso para este cupo: registra su respuesta primero."
        )
    if session.get(Patient, patient_id) is None:
        raise NotFoundError(f"El paciente {patient_id} no existe.")
    if session.get(ConsultationType, consultation_type_code) is None:
        raise NotFoundError(f"El tipo de consulta {consultation_type_code} no existe.")
    conflict = session.scalars(_overlapping_appointment(slot, patient_id)).first()
    if conflict is not None:
        raise SchedulingConflictError(f"{patient_id} ya tiene la cita {conflict} a esa hora.")

    appointment = Appointment(
        center_id=slot.center_id,
        professional_id=slot.professional_id,
        box_id=slot.box_id,
        specialty_code=slot.specialty_code,
        consultation_type_code=consultation_type_code,
        patient_id=patient_id,
        starts_at=slot.starts_at,
        ends_at=slot.ends_at,
        status=AppointmentStatus.SCHEDULED,
        source=AppointmentSource.MANUAL,
    )
    session.add(appointment)
    session.flush()
    slot.status = SlotStatus.RECOVERED
    slot.recovered_appointment_id = appointment.id
    session.flush()
    return appointment
