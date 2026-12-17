"""Acceptance criteria CA1-CA5 and the extra examples, read from ejemplos_aceptacion.json."""

from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from noshow_api.domain.appointments import AppointmentStatus
from noshow_api.domain.waitlist import OfferOutcome, WaitlistStatus, is_no_show_risk
from noshow_api.models import ReleasedSlot, SlotOffer, WaitlistEntry
from noshow_api.services import appointments, slots
from noshow_api.services.risk import no_show_counts
from tests.conftest import at

CARDIOLOGY_APPOINTMENT = "CIT-0068"  # Cardiología, CEN-01, 17-12 10:00


def release(session: Session, appointment_id: str, cancelled_at: str) -> ReleasedSlot:
    result = appointments.change_status(
        session, appointment_id, AppointmentStatus.CANCELLED, now=at(cancelled_at)
    )
    assert result.released_slot is not None
    return result.released_slot


def test_ca1_waitlist_order(session: Session, acceptance: dict[str, Any]) -> None:
    ca1 = acceptance["CA1"]
    slot = release(session, CARDIOLOGY_APPOINTMENT, "2026-12-17 09:00")
    assert slot.starts_at == at(ca1["cupo"]["inicio"])
    assert slot.center_id == ca1["cupo"]["centro_id"]

    candidates = slots.eligible_candidates(session, slot, limit=5)
    ordered = [c.patient.id for c in candidates]
    # The full file has more people waiting; the three from CA1 keep their relative order.
    assert [p for p in ordered if p in ca1["esperado_orden"]] == ca1["esperado_orden"]
    assert ordered[0] == ca1["esperado_orden"][0]


def test_ca2_decline_passes_slot_to_next_and_logs_both(
    session: Session, acceptance: dict[str, Any]
) -> None:
    ca2 = acceptance["CA2"]
    slot = release(session, CARDIOLOGY_APPOINTMENT, "2026-12-17 09:00")
    now = at("2026-12-17 09:05")

    first = slots.offer_next(session, slot.id, now=now)
    first_entry = session.get(WaitlistEntry, first.waitlist_entry_id)
    assert first_entry is not None
    assert first_entry.patient_id == ca2["ofertas"][0]["paciente_id"]

    result = slots.respond(session, first.id, OfferOutcome.DECLINED, now=now)

    assert result.next_offer is not None
    next_entry = session.get(WaitlistEntry, result.next_offer.waitlist_entry_id)
    assert next_entry is not None
    assert next_entry.patient_id == ca2["esperado_siguiente"]
    offers = session.scalar(
        select(func.count()).select_from(SlotOffer).where(SlotOffer.slot_id == slot.id)
    )
    assert offers == ca2["esperado_ofertas_registradas"]
    # Declining this slot does not remove the person from the waitlist.
    assert first_entry.status is WaitlistStatus.ACTIVE


def test_ca3_late_cancellation_does_not_release(
    session: Session, acceptance: dict[str, Any]
) -> None:
    ca3 = acceptance["CA3"]
    result = appointments.change_status(
        session,
        CARDIOLOGY_APPOINTMENT,
        AppointmentStatus.CANCELLED,
        now=at(ca3["cancelada_en"]),
    )
    assert result.appointment.starts_at == at(ca3["cita_inicio"])
    assert result.appointment.status is AppointmentStatus.CANCELLED
    assert (result.released_slot is not None) is ca3["esperado_cupo_liberado"]
    assert (
        session.scalar(
            select(ReleasedSlot).where(ReleasedSlot.source_appointment_id == CARDIOLOGY_APPOINTMENT)
        )
        is None
    )


def test_ca5_no_show_risk(session: Session, acceptance: dict[str, Any]) -> None:
    ca5 = acceptance["CA5"]
    patient = ca5["paciente_id"]
    counts = no_show_counts(session, [patient], now=at(f"{ca5['fecha_referencia']} 12:00"))
    assert counts[patient] == len(ca5["inasistencias_en_historial"])
    assert is_no_show_risk(counts[patient]) is ca5["esperado_riesgo_inasistencia"]


def test_extra_cardiology_only_same_center(session: Session, acceptance: dict[str, Any]) -> None:
    example = acceptance["ejemplos_adicionales_con_los_archivos"]["cupo_cardiologia"]
    slot = release(session, example["cita_id"], "2026-12-17 08:30")

    everyone = slots.eligible_candidates(session, slot, limit=100)
    ids = [c.patient.id for c in everyone]
    assert ids[:2] == [example["esperado_primero"], example["esperado_segundo"]]
    assert "PAC-070" not in ids  # waits for Cardiología but in CEN-02


def test_extra_dermatology_skips_patient_busy_at_that_time(
    session: Session, acceptance: dict[str, Any]
) -> None:
    example = acceptance["ejemplos_adicionales_con_los_archivos"]["cupo_dermatologia"]
    slot = release(session, example["cita_id"], "2026-12-17 09:30")

    first = slots.eligible_candidates(session, slot, limit=1)[0]
    assert first.patient.id == example["esperado_primero"]
    skipped = slots.skipped_candidates(session, slot)
    assert [(s.patient.id, s.conflicting_appointment_id) for s in skipped] == [
        ("PAC-060", "CIT-0086")
    ]
