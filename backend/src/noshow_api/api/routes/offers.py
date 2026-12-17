from fastapi import APIRouter

from noshow_api.api import queries
from noshow_api.api.deps import NowDep, Secretary, SessionDep, ensure_same_center
from noshow_api.api.schemas import RespondIn, RespondOut
from noshow_api.domain.errors import NotFoundError
from noshow_api.domain.waitlist import OfferOutcome
from noshow_api.models import ReleasedSlot, SlotOffer
from noshow_api.services import slots as slot_service

router = APIRouter(prefix="/offers", tags=["cupos liberados"])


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
