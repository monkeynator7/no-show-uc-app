from datetime import date, timedelta
from typing import Annotated

from fastapi import APIRouter, Query

from noshow_api.api import reports
from noshow_api.api.deps import CurrentStaff, DateRange, Manager, NowDep, SessionDep
from noshow_api.api.schemas import DashboardOut, RemindersOut

router = APIRouter(tags=["jefatura y recordatorios"])


@router.get(
    "/reminders",
    summary="A quién recordar primero",
    description=(
        "Citas agendadas o confirmadas del día, ordenadas por riesgo de inasistencia (R7), "
        "luego sin confirmar, tasa de faltas en 6 meses y primera consulta. Por defecto, mañana."
    ),
)
def get_reminders(
    session: SessionDep,
    staff: CurrentStaff,
    now: NowDep,
    day: Annotated[date | None, Query(alias="date")] = None,
) -> RemindersOut:
    return reports.reminders(
        session, center_id=staff.center_id, day=day or now.date() + timedelta(days=1), now=now
    )


@router.get(
    "/dashboard",
    summary="Cupos liberados, recuperados y perdidos",
    description=(
        "Por fecha del cupo. Por defecto, la semana (lunes a domingo) de hoy. "
        "Solo la jefa del centro."
    ),
)
def get_dashboard(
    session: SessionDep, staff: Manager, now: NowDep, days: DateRange
) -> DashboardOut:
    return reports.dashboard(
        session, center_id=staff.center_id, from_date=days[0], to_date=days[1], now=now
    )
