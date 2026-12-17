"""Guarantees enforced by PostgreSQL itself, so they hold even if application code is wrong."""

from datetime import timedelta

import pytest
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError, IntegrityError
from sqlalchemy.orm import Session

from noshow_api.domain.appointments import AppointmentStatus
from noshow_api.domain.waitlist import OfferOutcome
from noshow_api.models import Appointment, AppointmentSource
from noshow_api.services import slots
from tests.conftest import at
from tests.test_acceptance import CARDIOLOGY_APPOINTMENT, release


def appointment_in_box_b1(start: str, *, status: AppointmentStatus) -> Appointment:
    starts_at = at(start)
    return Appointment(
        center_id="CEN-01",
        professional_id="PROF-02",
        box_id=1,  # B1, used by CIT-0068 at 17-12 10:00
        specialty_code=3,
        consultation_type_code=1,
        patient_id="PAC-001",
        starts_at=starts_at,
        ends_at=starts_at + timedelta(minutes=30),
        status=status,
        source=AppointmentSource.MANUAL,
    )


def test_r6_box_cannot_be_double_booked(session: Session) -> None:
    with pytest.raises(IntegrityError, match="ex_appointments_box_overlap"), session.begin_nested():
        session.add(appointment_in_box_b1("2026-12-17 10:15", status=AppointmentStatus.SCHEDULED))
        session.flush()


def test_r6_back_to_back_appointments_can_share_a_box(session: Session) -> None:
    # Ranges are half-open [start, end): 13:30-14:00 touches CIT-0100 (14:00) without overlap.
    session.add(appointment_in_box_b1("2026-12-17 13:30", status=AppointmentStatus.SCHEDULED))
    session.flush()
    with pytest.raises(IntegrityError), session.begin_nested():
        session.add(appointment_in_box_b1("2026-12-17 13:45", status=AppointmentStatus.SCHEDULED))
        session.flush()


def test_r6_cancelled_appointments_do_not_hold_the_box(session: Session) -> None:
    session.add(appointment_in_box_b1("2026-12-17 10:00", status=AppointmentStatus.CANCELLED))
    session.flush()


@pytest.mark.parametrize("statement", ["UPDATE {table} SET {column}", "DELETE FROM {table}"])
@pytest.mark.parametrize(
    ("table", "column"),
    [
        ("slot_offers", "offered_at = offered_at"),
        ("offer_responses", "outcome = 'accepted'"),
        ("appointment_status_events", "changed_at = changed_at"),
    ],
)
def test_r5_offer_log_is_append_only(
    session: Session, statement: str, table: str, column: str
) -> None:
    slot = release(session, CARDIOLOGY_APPOINTMENT, "2026-12-17 09:00")
    offer = slots.offer_next(session, slot.id, now=at("2026-12-17 09:05"))
    slots.respond(session, offer.id, OfferOutcome.DECLINED, now=at("2026-12-17 09:05"))

    sql = statement.format(table=table, column=column)
    with pytest.raises(DBAPIError, match="append-only"), session.begin_nested():
        session.execute(text(sql))
