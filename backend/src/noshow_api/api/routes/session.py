from collections.abc import Sequence

from fastapi import APIRouter
from sqlalchemy import select

from noshow_api.api.deps import CurrentStaff, NowDep, SessionDep, SettingsDep
from noshow_api.api.schemas import CenterOut, ClockOut, StaffOut
from noshow_api.models import Center, StaffUser

router = APIRouter(tags=["sesión"])


@router.get("/staff", response_model=list[StaffOut], summary="Usuarias para elegir al entrar")
def list_staff(session: SessionDep) -> Sequence[StaffUser]:
    return session.scalars(select(StaffUser).order_by(StaffUser.role, StaffUser.id)).all()


@router.get("/me", response_model=StaffOut, summary="Usuaria actual")
def me(staff: CurrentStaff) -> StaffUser:
    return staff


@router.get("/centers", response_model=list[CenterOut], summary="Centros")
def list_centers(session: SessionDep) -> Sequence[Center]:
    return session.scalars(select(Center).order_by(Center.id)).all()


@router.get("/clock", summary="Hora con la que trabaja el sistema")
def clock(now: NowDep, settings: SettingsDep) -> ClockOut:
    return ClockOut(now=now, demo_mode=settings.demo_mode)
