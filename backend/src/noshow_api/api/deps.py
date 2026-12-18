from datetime import date, datetime, timedelta
from typing import Annotated

from fastapi import Depends, Header, HTTPException, Query, status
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


def require_manager(staff: CurrentStaff) -> StaffUser:
    if staff.role is not StaffRole.MANAGER:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN, "El panel de cupos es solo para la jefa del centro."
        )
    return staff


Manager = Annotated[StaffUser, Depends(require_manager)]


def ensure_same_center(staff: StaffUser, center_id: str) -> None:
    if staff.center_id != center_id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Esta cita pertenece a otro centro.")


def require_demo_mode(settings: SettingsDep) -> None:
    if not settings.demo_mode:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Not Found")


MAX_RANGE = timedelta(days=366)


def get_date_range(
    now: NowDep,
    from_date: Annotated[
        date | None, Query(alias="from", description="Primer día, inclusive.")
    ] = None,
    to_date: Annotated[date | None, Query(alias="to", description="Último día, inclusive.")] = None,
) -> tuple[date, date]:
    """A range of clinic days; by default the current week, Monday to Sunday."""
    monday = now.date() - timedelta(days=now.weekday())
    start = from_date or monday
    end = to_date or start + timedelta(days=6)
    if end < start:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, "La fecha final es anterior a la inicial."
        )
    if end - start > MAX_RANGE:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "El rango máximo es de un año.")
    return start, end


DateRange = Annotated[tuple[date, date], Depends(get_date_range)]
