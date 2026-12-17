class DomainError(Exception):
    """A business rule was violated. Messages are user-facing (Spanish)."""


class NotFoundError(DomainError):
    pass


class InvalidTransitionError(DomainError):
    pass


class SlotNotOfferableError(DomainError):
    pass


class OfferAlreadyAnsweredError(DomainError):
    pass


class SchedulingConflictError(DomainError):
    pass


class NotOnWaitlistError(DomainError):
    pass
