"""Demo-only controls (DEMO_MODE=true): move the simulated clock and restore the data.
With DEMO_MODE off every route answers 404."""

from fastapi import APIRouter, Depends

from noshow_api.api.deps import CurrentStaff, SessionDep, SettingsDep, require_demo_mode
from noshow_api.api.schemas import ClockOut, DemoClockIn
from noshow_api.clock import current_time, set_demo_time
from noshow_api.seed import REFERENCE_NOW, load_seed

router = APIRouter(prefix="/demo", tags=["demo"], dependencies=[Depends(require_demo_mode)])


@router.put("/clock", summary="Cambiar la hora simulada")
def put_clock(payload: DemoClockIn, session: SessionDep, _: CurrentStaff) -> ClockOut:
    return ClockOut(now=set_demo_time(session, payload.now), demo_mode=True)


@router.post("/reset", summary="Restaurar los datos originales del desafío")
def reset(session: SessionDep, settings: SettingsDep, _: CurrentStaff) -> ClockOut:
    load_seed(session, now=settings.app_now or REFERENCE_NOW)
    return ClockOut(now=current_time(session, settings), demo_mode=True)
