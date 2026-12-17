from datetime import datetime
from typing import Annotated

from fastapi import Depends, Header, HTTPException, status
from sqlalchemy.orm import Session

from noshow_api.clock import current_time
from noshow_api.config import Settings, get_settings
from noshow_api.db import get_session
from noshow_api.models import StaffRole, StaffUser

# scope="function": the transaction commits before the response is sent, so a failed commit
# becomes an error response instead of a 200 for data that was never saved.
SessionDep = Annotated[Session, Depends(get_session, scope="function")]
SettingsDep = Annotated[Settings, Depends(get_settings)]


def get_now(session: SessionDep, settings: SettingsDep) -> datetime:
    return current_time(session, settings)


NowDep = Annotated[datetime, Depends(get_now)]


def get_current_staff(
    session: SessionDep,
    staff_id: Annotated[
        int | None,
        Header(alias="X-Staff-Id", description="Usuaria elegida en la pantalla de inicio."),
    ] = None,
) -> StaffUser:
    """Out of scope: real login. The user picks who she is; every action records it."""
    staff = session.get(StaffUser, staff_id) if staff_id is not None else None
    if staff is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Elige tu usuaria para continuar.")
    return staff


CurrentStaff = Annotated[StaffUser, Depends(get_current_staff)]


def require_secretary(staff: CurrentStaff) -> StaffUser:
    if staff.role is not StaffRole.SECRETARY:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN, "Solo una secretaria puede registrar esta acción."
        )
    return staff


Secretary = Annotated[StaffUser, Depends(require_secretary)]


def ensure_same_center(staff: StaffUser, center_id: str) -> None:
    if staff.center_id != center_id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Esta cita pertenece a otro centro.")


def require_demo_mode(settings: SettingsDep) -> None:
    if not settings.demo_mode:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Not Found")
