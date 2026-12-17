"""Offer lifecycle beyond the acceptance criteria."""

from datetime import date

import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session

from noshow_api.domain.appointments import AppointmentStatus
from noshow_api.domain.errors import (
    NotOnWaitlistError,
    OfferAlreadyAnsweredError,
    SlotNotOfferableError,
)
from noshow_api.domain.waitlist import OfferOutcome, SlotStatus, WaitlistStatus
from noshow_api.models import (
    AppointmentSource,
    AttendanceOutcome,
    AttendanceRecord,
    ReleasedSlot,
    SlotOffer,
    WaitlistEntry,
)
from noshow_api.services import slots
from noshow_api.services.risk import no_show_counts
from tests.conftest import at
from tests.test_acceptance import CARDIOLOGY_APPOINTMENT, release

NOW = at("2026-12-17 09:05")


def entry_of(session: Session, entry_id: int) -> WaitlistEntry:
    entry = session.get(WaitlistEntry, entry_id)
    assert entry is not None
    return entry


def test_accept_books_the_patient_and_recovers_the_slot(session: Session) -> None:
    slot = release(session, CARDIOLOGY_APPOINTMENT, "2026-12-17 09:00")
    offer = slots.offer_next(session, slot.id, now=NOW)

    result = slots.respond(session, offer.id, OfferOutcome.ACCEPTED, now=NOW)

    booked = result.appointment
    assert booked is not None
    entry = entry_of(session, offer.waitlist_entry_id)
    assert booked.patient_id == entry.patient_id
    assert (booked.starts_at, booked.box_id) == (slot.starts_at, slot.box_id)
    assert booked.status is AppointmentStatus.CONFIRMED
    assert booked.source is AppointmentSource.WAITLIST
    assert booked.id.startswith("CIT-")
    assert slot.status is SlotStatus.RECOVERED
    assert slot.recovered_appointment_id == booked.id
    assert entry.status is WaitlistStatus.SCHEDULED
    assert result.next_offer is None
    with pytest.raises(SlotNotOfferableError):
        slots.offer_next(session, slot.id, now=NOW)


def test_no_answer_keeps_place_and_moves_on(session: Session) -> None:
    slot = release(session, CARDIOLOGY_APPOINTMENT, "2026-12-17 09:00")
    offer = slots.offer_next(session, slot.id, now=NOW)
    result = slots.respond(session, offer.id, OfferOutcome.NO_ANSWER, now=NOW)

    assert entry_of(session, offer.waitlist_entry_id).status is WaitlistStatus.ACTIVE
    assert result.next_offer is not None
    assert result.next_offer.waitlist_entry_id != offer.waitlist_entry_id


def test_opt_out_removes_from_waitlist(session: Session) -> None:
    slot = release(session, CARDIOLOGY_APPOINTMENT, "2026-12-17 09:00")
    offer = slots.offer_next(session, slot.id, now=NOW)
    slots.respond(session, offer.id, OfferOutcome.OPTED_OUT, now=NOW)

    entry = entry_of(session, offer.waitlist_entry_id)
    assert entry.status is WaitlistStatus.OPTED_OUT
    assert entry.closed_at == NOW
    with pytest.raises(NotOnWaitlistError):
        slots.opt_out(session, entry.id, now=NOW)


def test_only_one_pending_offer_per_slot(session: Session) -> None:
    slot = release(session, CARDIOLOGY_APPOINTMENT, "2026-12-17 09:00")
    slots.offer_next(session, slot.id, now=NOW)
    with pytest.raises(SlotNotOfferableError, match="en curso"):
        slots.offer_next(session, slot.id, now=NOW)


def test_offer_cannot_be_answered_twice(session: Session) -> None:
    slot = release(session, CARDIOLOGY_APPOINTMENT, "2026-12-17 09:00")
    offer = slots.offer_next(session, slot.id, now=NOW)
    slots.respond(session, offer.id, OfferOutcome.DECLINED, now=NOW)
    with pytest.raises(OfferAlreadyAnsweredError):
        slots.respond(session, offer.id, OfferOutcome.ACCEPTED, now=NOW)


def test_slot_cannot_be_offered_after_it_starts(session: Session) -> None:
    slot = release(session, CARDIOLOGY_APPOINTMENT, "2026-12-17 09:00")
    with pytest.raises(SlotNotOfferableError, match="ya pasó"):
        slots.offer_next(session, slot.id, now=at("2026-12-17 10:00"))


def test_list_exhausted(session: Session) -> None:
    slot = release(session, CARDIOLOGY_APPOINTMENT, "2026-12-17 09:00")
    offer = slots.offer_next(session, slot.id, now=NOW)
    while True:
        result = slots.respond(session, offer.id, OfferOutcome.NO_ANSWER, now=NOW)
        if result.next_offer is None:
            break
        offer = result.next_offer
    with pytest.raises(SlotNotOfferableError, match="No quedan"):
        slots.offer_next(session, slot.id, now=NOW)


def test_keyset_pages_match_a_single_query(session: Session) -> None:
    slot = release(session, CARDIOLOGY_APPOINTMENT, "2026-12-17 09:00")
    everyone = [c.entry.id for c in slots.eligible_candidates(session, slot, limit=100)]

    paged: list[int] = []
    after = None
    while page := slots.eligible_candidates(session, slot, limit=3, after=after):
        paged += [c.entry.id for c in page]
        last = page[-1].entry
        after = slots.QueueKey(last.priority, last.entered_on, last.id)
    assert paged == everyone
    assert len(everyone) > 3


def test_imported_cancellations_are_open_slots(session: Session) -> None:
    slot_sources = set(
        session.scalars(
            select(ReleasedSlot.source_appointment_id).where(ReleasedSlot.status == SlotStatus.OPEN)
        )
    )
    assert slot_sources == {"CIT-0052", "CIT-0092", "CIT-0097", "CIT-0146", "CIT-0148"}


@pytest.mark.parametrize(
    ("occurred_on", "counted"), [(date(2026, 9, 17), 1), (date(2026, 9, 16), 0)]
)
def test_r7_window_is_90_days_inclusive(session: Session, occurred_on: date, counted: int) -> None:
    patient = "PAC-001"
    before = no_show_counts(session, [patient], now=at("2026-12-16 12:00")).get(patient, 0)
    session.add(
        AttendanceRecord(
            patient_id=patient, occurred_on=occurred_on, outcome=AttendanceOutcome.NO_SHOW
        )
    )
    session.flush()
    after = no_show_counts(session, [patient], now=at("2026-12-16 12:00")).get(patient, 0)
    assert after - before == counted


def test_r7_counts_todays_no_shows_from_the_agenda(session: Session) -> None:
    # CIT-0006: PAC-203 did not come on 16-12 09:00 (agenda, not history).
    with_today = no_show_counts(session, ["PAC-203"], now=at("2026-12-16 12:00"))
    before_it = no_show_counts(session, ["PAC-203"], now=at("2026-12-16 08:00"))
    assert with_today.get("PAC-203", 0) == before_it.get("PAC-203", 0) + 1


def test_person_is_not_offered_two_slots_at_once(session: Session) -> None:
    other = release(session, CARDIOLOGY_APPOINTMENT, "2026-12-17 08:00")
    imported = session.scalars(
        select(ReleasedSlot).where(ReleasedSlot.source_appointment_id == "CIT-0052")
    ).one()
    first = slots.offer_next(session, other.id, now=at("2026-12-17 08:00"))
    second = slots.offer_next(session, imported.id, now=at("2026-12-17 08:00"))
    assert first.waitlist_entry_id != second.waitlist_entry_id


def test_waitlist_entry_cannot_be_booked_twice(session: Session) -> None:
    """Regression: two secretaries offer different slots to the same person at the same time."""
    slot_a = release(session, CARDIOLOGY_APPOINTMENT, "2026-12-17 08:00")
    slot_b = session.scalars(
        select(ReleasedSlot).where(ReleasedSlot.source_appointment_id == "CIT-0052")
    ).one()
    now = at("2026-12-17 08:00")
    offer_a = slots.offer_next(session, slot_a.id, now=now)
    # Simulates the race: both offers were created before either was answered.
    offer_b = SlotOffer(
        slot_id=slot_b.id, waitlist_entry_id=offer_a.waitlist_entry_id, offered_at=now
    )
    session.add(offer_b)
    session.flush()

    slots.respond(session, offer_a.id, OfferOutcome.ACCEPTED, now=now)

    for outcome in (OfferOutcome.ACCEPTED, OfferOutcome.OPTED_OUT):
        with pytest.raises(NotOnWaitlistError), session.begin_nested():
            slots.respond(session, offer_b.id, outcome, now=now)
    assert entry_of(session, offer_a.waitlist_entry_id).status is WaitlistStatus.SCHEDULED
    slots.respond(session, offer_b.id, OfferOutcome.DECLINED, now=now)
