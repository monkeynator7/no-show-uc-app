from collections.abc import Sequence
from typing import Annotated

from fastapi import APIRouter, Query

from noshow_api.api import queries
from noshow_api.api.deps import CurrentStaff, NowDep, Secretary, SessionDep, ensure_same_center
from noshow_api.api.schemas import CodeName, ContactLogOut, PatientRef, WaitlistEntryOut
from noshow_api.domain.errors import NotFoundError
from noshow_api.models import Patient, Specialty, WaitlistEntry
from noshow_api.services import slots as slot_service

router = APIRouter(tags=["pacientes"])


@router.get("/patients", response_model=list[PatientRef], summary="Buscar por código o nombre")
def search_patients(
    session: SessionDep,
    staff: CurrentStaff,
    q: Annotated[str, Query(min_length=2, max_length=50)],
    limit: Annotated[int, Query(ge=1, le=20)] = 10,
) -> Sequence[Patient]:
    return queries.search_patients(session, q, center_id=staff.center_id, limit=limit)


@router.get("/patients/{patient_id}/contact-log", summary="Hoja de contacto del paciente")
def contact_log(
    patient_id: str, session: SessionDep, staff: CurrentStaff, now: NowDep
) -> ContactLogOut:
    return queries.contact_log(session, patient_id, center_id=staff.center_id, now=now)


@router.post(
    "/waitlist/{entry_id}/opt-out",
    summary="La persona pide salir de la lista de espera",
)
def opt_out(entry_id: int, session: SessionDep, staff: Secretary, now: NowDep) -> WaitlistEntryOut:
    found = session.get(WaitlistEntry, entry_id)
    if found is None:
        raise NotFoundError(f"La inscripción {entry_id} no existe.")
    ensure_same_center(staff, found.center_id)
    entry = slot_service.opt_out(session, entry_id, now=now)
    specialty = session.get(Specialty, entry.specialty_code)
    return WaitlistEntryOut(
        id=entry.id,
        specialty=CodeName.model_validate(specialty),
        center_id=entry.center_id,
        priority=entry.priority,
        entered_on=entry.entered_on,
        status=entry.status,
        closed_at=entry.closed_at,
    )
