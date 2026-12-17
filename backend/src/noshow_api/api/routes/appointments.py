from datetime import date
from typing import Annotated

from fastapi import APIRouter, Query

from noshow_api.api import queries
from noshow_api.api.deps import CurrentStaff, NowDep, Secretary, SessionDep, ensure_same_center
from noshow_api.api.schemas import AgendaOut, AppointmentOut, StatusChangeIn, StatusChangeOut
from noshow_api.domain.appointments import AppointmentStatus
from noshow_api.domain.errors import NotFoundError
from noshow_api.models import Appointment
from noshow_api.services import appointments as appointment_service

router = APIRouter(prefix="/appointments", tags=["agenda"])


@router.get("", summary="Agenda del día del centro de la usuaria")
def get_agenda(
    session: SessionDep,
    staff: CurrentStaff,
    now: NowDep,
    day: Annotated[date | None, Query(alias="date", description="Por defecto, hoy.")] = None,
) -> AgendaOut:
    return queries.agenda(session, center_id=staff.center_id, day=day or now.date(), now=now)


@router.get("/{appointment_id}", summary="Detalle de una cita")
def get_appointment(
    appointment_id: str, session: SessionDep, staff: CurrentStaff, now: NowDep
) -> AppointmentOut:
    found = queries.appointment(session, appointment_id, now=now)
    ensure_same_center(staff, found.center_id)
    return found


def _status_message(target: AppointmentStatus, released: bool) -> str:
    if target is AppointmentStatus.CANCELLED:
        if released:
            return "Cupo liberado: ofrécelo a la lista de espera o cita a alguien."
        return "Cancelación con menos de 60 minutos de anticipación: el cupo no se ofrece."
    if target is AppointmentStatus.NO_SHOW:
        return "Inasistencia registrada. No libera cupo porque la hora ya pasó."
    return "Estado actualizado."


@router.post(
    "/{appointment_id}/status",
    summary="Registrar llegada, atención, cancelación o inasistencia (R1, R2)",
    responses={409: {"description": "Transición no permitida"}},
)
def change_status(
    appointment_id: str,
    payload: StatusChangeIn,
    session: SessionDep,
    staff: Secretary,
    now: NowDep,
) -> StatusChangeOut:
    current = session.get(Appointment, appointment_id)
    if current is None:
        raise NotFoundError(f"La cita {appointment_id} no existe.")
    ensure_same_center(staff, current.center_id)

    result = appointment_service.change_status(
        session, appointment_id, payload.status, now=now, staff_id=staff.id
    )
    released = result.released_slot
    return StatusChangeOut(
        appointment=queries.appointment(session, appointment_id, now=now),
        released_slot=queries.slot_summary(session, released.id) if released else None,
        message=_status_message(payload.status, released is not None),
    )
