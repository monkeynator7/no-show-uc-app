from datetime import date
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, status

from noshow_api.api import queries
from noshow_api.api.deps import CurrentStaff, NowDep, Secretary, SessionDep, ensure_same_center
from noshow_api.api.schemas import (
    AppointmentOut,
    CandidatesPage,
    ManualBookingIn,
    OfferOut,
    SlotDetailOut,
)
from noshow_api.domain.waitlist import SlotStatus
from noshow_api.services import slots as slot_service

router = APIRouter(prefix="/slots", tags=["cupos liberados"])


@router.get("", summary="Cupos liberados del día")
def list_slots(
    session: SessionDep,
    staff: CurrentStaff,
    now: NowDep,
    day: Annotated[date | None, Query(alias="date")] = None,
    slot_status: Annotated[SlotStatus | None, Query(alias="status")] = None,
) -> list[SlotDetailOut]:
    return queries.day_slots(
        session, center_id=staff.center_id, day=day or now.date(), status=slot_status
    )


@router.get("/{slot_id}", summary="Cupo con su historial de ofertas")
def get_slot(slot_id: int, session: SessionDep, staff: CurrentStaff) -> SlotDetailOut:
    found = queries.slot(session, slot_id)
    ensure_same_center(staff, found.center_id)
    return found


@router.get(
    "/{slot_id}/candidates",
    summary="A quién ofrecer el cupo y por qué (R3, R4)",
    description="Paginación por cursor: pasa `next_cursor` para ver las siguientes personas.",
)
def get_candidates(
    slot_id: int,
    session: SessionDep,
    staff: CurrentStaff,
    now: NowDep,
    limit: Annotated[int, Query(ge=1, le=20)] = 5,
    cursor: str | None = None,
) -> CandidatesPage:
    ensure_same_center(staff, slot_service.get_slot(session, slot_id).center_id)
    try:
        return queries.candidates(session, slot_id, now=now, limit=limit, cursor=cursor)
    except queries.InvalidCursorError as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(exc)) from exc


@router.post(
    "/{slot_id}/offers",
    status_code=status.HTTP_201_CREATED,
    summary="Ofrecer el cupo a la siguiente persona de la fila",
    description="El servidor elige a la persona según R3 y R4; no se puede saltar la fila.",
)
def create_offer(slot_id: int, session: SessionDep, staff: Secretary, now: NowDep) -> OfferOut:
    ensure_same_center(staff, slot_service.get_slot(session, slot_id).center_id)
    offer = slot_service.offer_next(session, slot_id, now=now, staff_id=staff.id)
    return queries.offer(session, offer.id)


@router.post(
    "/{slot_id}/appointments",
    status_code=status.HTTP_201_CREATED,
    summary="Citar de 0: llenar el cupo con un paciente elegido",
)
def book_slot(
    slot_id: int, payload: ManualBookingIn, session: SessionDep, staff: Secretary, now: NowDep
) -> AppointmentOut:
    ensure_same_center(staff, slot_service.get_slot(session, slot_id).center_id)
    booked = slot_service.book_manually(
        session,
        slot_id,
        patient_id=payload.patient_id,
        consultation_type_code=payload.consultation_type_code,
        now=now,
    )
    return queries.appointment(session, booked.id, now=now)
