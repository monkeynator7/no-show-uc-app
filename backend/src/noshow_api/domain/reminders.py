"""Who to remind first: a simple, explainable order instead of a model.

1. R7 risk (2 or more no-shows in 90 days) goes first.
2. Then appointments not yet confirmed.
3. Then the share of missed visits in the last 6 months, highest first.
4. Then first visits, which are missed more often than follow-ups and lose a new patient.
5. Then by time, so ties follow the day.
"""

from dataclasses import dataclass
from datetime import datetime, timedelta
from enum import StrEnum

from noshow_api.domain.waitlist import is_no_show_risk

HISTORY_WINDOW = timedelta(days=180)


class ReminderLevel(StrEnum):
    # Declaration order is the reminder order.
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"


_LEVEL_RANK = {level: i for i, level in enumerate(ReminderLevel)}


@dataclass(frozen=True)
class ReminderFactors:
    starts_at: datetime
    recent_no_shows: int  # last 90 days (R7)
    no_shows_6m: int
    visits_6m: int
    first_visit: bool
    confirmed: bool

    @property
    def no_show_rate(self) -> float:
        return self.no_shows_6m / self.visits_6m if self.visits_6m else 0.0


def reminder_level(f: ReminderFactors) -> ReminderLevel:
    if is_no_show_risk(f.recent_no_shows):
        return ReminderLevel.HIGH
    if f.no_shows_6m > 0 or (f.first_visit and not f.confirmed):
        return ReminderLevel.MEDIUM
    return ReminderLevel.LOW


def reminder_sort_key(f: ReminderFactors) -> tuple[int, bool, float, bool, datetime]:
    return (
        _LEVEL_RANK[reminder_level(f)],
        f.confirmed,
        -f.no_show_rate,
        not f.first_visit,
        f.starts_at,
    )


def reminder_reasons(f: ReminderFactors) -> list[str]:
    """Each fact that moved this appointment up, in the words the secretary uses."""
    reasons = []
    if is_no_show_risk(f.recent_no_shows):
        reasons.append(f"Riesgo de inasistencia: {f.recent_no_shows} faltas en 90 días")
    elif f.no_shows_6m:
        reasons.append(f"Faltó a {f.no_shows_6m} de {f.visits_6m} citas en 6 meses")
    if f.first_visit:
        reasons.append("Primera consulta")
    if not f.confirmed:
        reasons.append("Sin confirmar")
    return reasons
