"""Where "now" comes from (ADR-003). Services never read the clock themselves."""

from datetime import UTC, datetime

from sqlalchemy.orm import Session

from noshow_api.config import CLINIC_TZ, Settings
from noshow_api.models import DemoClock


def current_time(session: Session, settings: Settings) -> datetime:
    if settings.demo_mode and (clock := session.get(DemoClock, 1)) is not None:
        now = clock.simulated_now
    else:
        now = settings.app_now or datetime.now(UTC)
    return now.astimezone(CLINIC_TZ)


def set_demo_time(session: Session, value: datetime) -> datetime:
    clock = session.get(DemoClock, 1, with_for_update=True)
    if clock is None:
        session.add(DemoClock(id=1, simulated_now=value))
    else:
        clock.simulated_now = value
    session.flush()
    return value.astimezone(CLINIC_TZ)
