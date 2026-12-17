"""Map domain and database errors to HTTP responses with a stable shape:
{"detail": "<mensaje en español>", "code": "<machine_code>"}."""

from fastapi import FastAPI, Request, status
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError

from noshow_api.domain.errors import (
    DomainError,
    InvalidTransitionError,
    NotFoundError,
    NotOnWaitlistError,
    OfferAlreadyAnsweredError,
    SchedulingConflictError,
    SlotNotOfferableError,
)

ERROR_CODES: dict[type[DomainError], tuple[int, str]] = {
    NotFoundError: (status.HTTP_404_NOT_FOUND, "not_found"),
    InvalidTransitionError: (status.HTTP_409_CONFLICT, "invalid_transition"),
    SlotNotOfferableError: (status.HTTP_409_CONFLICT, "slot_not_offerable"),
    OfferAlreadyAnsweredError: (status.HTTP_409_CONFLICT, "offer_already_answered"),
    SchedulingConflictError: (status.HTTP_409_CONFLICT, "scheduling_conflict"),
    NotOnWaitlistError: (status.HTTP_409_CONFLICT, "not_on_waitlist"),
}

# Constraint name -> user-facing message for violations the database catches (ADR-001).
CONSTRAINT_MESSAGES = {
    "ex_appointments_box_overlap": "El box ya tiene una cita en ese horario.",
    "offer_responses_pkey": "Esta oferta ya tiene una respuesta registrada.",
    "slot_offers_slot_id_waitlist_entry_id_key": "A esta persona ya se le ofreció este cupo.",
    "uq_waitlist_active_patient": "Esta persona ya espera esa especialidad en este centro.",
}


def _error(status_code: int, code: str, detail: str) -> JSONResponse:
    return JSONResponse(status_code=status_code, content={"detail": detail, "code": code})


async def domain_error_handler(_: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, DomainError)
    status_code, code = next(
        (v for cls, v in ERROR_CODES.items() if isinstance(exc, cls)),
        (status.HTTP_409_CONFLICT, "business_rule"),
    )
    return _error(status_code, code, str(exc))


async def integrity_error_handler(_: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, IntegrityError)
    constraint = getattr(getattr(exc.orig, "diag", None), "constraint_name", None)
    if constraint in CONSTRAINT_MESSAGES:
        return _error(status.HTTP_409_CONFLICT, "conflict", CONSTRAINT_MESSAGES[constraint])
    raise exc


def register_error_handlers(app: FastAPI) -> None:
    app.add_exception_handler(DomainError, domain_error_handler)
    app.add_exception_handler(IntegrityError, integrity_error_handler)
