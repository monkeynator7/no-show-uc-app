"""R3 ordering vocabulary, contact outcomes (R5) and no-show risk (R7)."""

from datetime import timedelta
from enum import StrEnum


class Priority(StrEnum):
    # Declaration order is the clinical order (R3); the Postgres enum keeps it.
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"


PRIORITY_FROM_ES = {"Alta": Priority.HIGH, "Media": Priority.MEDIUM, "Baja": Priority.LOW}


class WaitlistStatus(StrEnum):
    ACTIVE = "active"
    SCHEDULED = "scheduled"
    OPTED_OUT = "opted_out"


class OfferOutcome(StrEnum):
    ACCEPTED = "accepted"  # Aceptó
    DECLINED = "declined"  # Rechaza atención (only this slot; stays on the list)
    NO_ANSWER = "no_answer"  # No contestó (stays on the list)
    OPTED_OUT = "opted_out"  # Sale de lista de espera


class SlotStatus(StrEnum):
    OPEN = "open"
    RECOVERED = "recovered"


# R7
NO_SHOW_WINDOW = timedelta(days=90)
NO_SHOW_RISK_THRESHOLD = 2


def is_no_show_risk(no_shows_in_window: int) -> bool:
    return no_shows_in_window >= NO_SHOW_RISK_THRESHOLD
