import csv
import io
from collections.abc import Iterator
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, status
from fastapi.responses import StreamingResponse

from noshow_api.api import queries, reports
from noshow_api.api.deps import (
    DateRange,
    Manager,
    NowDep,
    Secretary,
    SessionDep,
    ensure_same_center,
)
from noshow_api.api.schemas import OfferHistoryPage, RespondIn, RespondOut
from noshow_api.domain.errors import NotFoundError
from noshow_api.domain.waitlist import OfferOutcome
from noshow_api.models import ReleasedSlot, SlotOffer
from noshow_api.services import slots as slot_service

router = APIRouter(prefix="/offers", tags=["cupos liberados"])

OutcomeQuery = Annotated[
    reports.OutcomeFilter | None,
    Query(description="Filtra por respuesta; `pending` son las que esperan respuesta."),
]


@router.get(
    "",
    summary="Historial de ofertas",
    description=(
        "Por fecha del cupo, de la más reciente a la más antigua. Paginación por cursor. "
        "Solo la jefa del centro."
    ),
)
def list_offers(
    session: SessionDep,
    staff: Manager,
    days: DateRange,
    outcome: OutcomeQuery = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    cursor: str | None = None,
) -> OfferHistoryPage:
    try:
        return reports.offer_history(
            session,
            center_id=staff.center_id,
            from_date=days[0],
            to_date=days[1],
            outcome=outcome,
            limit=limit,
            cursor=cursor,
        )
    except queries.InvalidCursorError as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(exc)) from exc


@router.get(
    "/export",
    summary="Historial de ofertas en CSV",
    description="Solo la jefa del centro.",
    response_class=StreamingResponse,
    responses={200: {"content": {"text/csv": {}}}},
)
def export_offers(
    session: SessionDep, staff: Manager, days: DateRange, outcome: OutcomeQuery = None
) -> StreamingResponse:
    rows = list(
        reports.offer_history_csv(
            session, center_id=staff.center_id, from_date=days[0], to_date=days[1], outcome=outcome
        )
    )

    def lines() -> Iterator[str]:
        # BOM so Excel opens accents correctly.
        yield "\ufeff"
        buffer = io.StringIO()
        writer = csv.writer(buffer)
        for row in rows:
            writer.writerow(row)
            yield buffer.getvalue()
            buffer.seek(0)
            buffer.truncate()

    filename = f"ofertas_{days[0]:%Y%m%d}_{days[1]:%Y%m%d}.csv"
    return StreamingResponse(
        lines(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.post(
    "/{offer_id}/response",
    summary="Registrar la respuesta y pasar a la siguiente persona (R5)",
    description=(
        "`declined` y `no_answer` mantienen a la persona en la lista; `opted_out` la saca. "
        "Si no aceptó, el cupo se ofrece de inmediato a la siguiente persona elegible."
    ),
)
def respond(
    offer_id: int, payload: RespondIn, session: SessionDep, staff: Secretary, now: NowDep
) -> RespondOut:
    offer = session.get(SlotOffer, offer_id)
    slot = session.get(ReleasedSlot, offer.slot_id) if offer else None
    if offer is None or slot is None:
        raise NotFoundError(f"La oferta {offer_id} no existe.")
    ensure_same_center(staff, slot.center_id)

    result = slot_service.respond(session, offer_id, payload.outcome, now=now, staff_id=staff.id)
    answered = queries.offer(session, offer_id)
    next_offer = queries.offer(session, result.next_offer.id) if result.next_offer else None
    name = answered.patient.full_name

    if payload.outcome is OfferOutcome.ACCEPTED and result.appointment is not None:
        message = f"{name} aceptó: quedó con la cita {result.appointment.id}."
    else:
        message = (
            f"{name} salió de la lista de espera. "
            if payload.outcome is OfferOutcome.OPTED_OUT
            else "Respuesta registrada. "
        )
        message += (
            f"Siguiente: {next_offer.patient.full_name}."
            if next_offer
            else "No quedan personas elegibles para este cupo."
        )
    return RespondOut(
        offer=answered,
        appointment_id=result.appointment.id if result.appointment else None,
        next_offer=next_offer,
        message=message,
    )
