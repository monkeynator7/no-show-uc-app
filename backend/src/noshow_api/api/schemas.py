"""Request and response models. JSON field names are snake_case; enum values are the
internal English codes and the interface translates them."""

from datetime import date
from typing import Annotated

from pydantic import AfterValidator, AwareDatetime, BaseModel, ConfigDict, Field

from noshow_api.config import CLINIC_TZ
from noshow_api.domain.appointments import AppointmentStatus
from noshow_api.domain.reminders import ReminderLevel
from noshow_api.domain.waitlist import OfferOutcome, Priority, SlotStatus, WaitlistStatus
from noshow_api.models import AppointmentSource, StaffRole

# Every timestamp leaves the API in clinic time (-03:00/-04:00), never mixed with UTC.
ClinicDatetime = Annotated[AwareDatetime, AfterValidator(lambda v: v.astimezone(CLINIC_TZ))]


class Schema(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# --- References ----------------------------------------------------------------------------


class CodeName(Schema):
    code: int
    name: str


class ProfessionalRef(Schema):
    id: str
    full_name: str


class BoxRef(Schema):
    id: int
    code: str


class PatientRef(Schema):
    id: str
    full_name: str
    phone: str


class StaffOut(Schema):
    id: int
    full_name: str
    role: StaffRole
    center_id: str


class CenterOut(Schema):
    id: str
    name: str
    deis_code: str
    region_code: str
    commune_code: str


class ClockOut(Schema):
    now: ClinicDatetime
    demo_mode: bool


# --- Agenda --------------------------------------------------------------------------------


class AgendaPatient(PatientRef):
    recent_no_shows: int = Field(description="Inasistencias en los últimos 90 días (R7).")
    no_show_risk: bool


class AppointmentOut(Schema):
    id: str
    center_id: str
    starts_at: ClinicDatetime
    ends_at: ClinicDatetime
    status: AppointmentStatus
    allowed_transitions: list[AppointmentStatus]
    source: AppointmentSource
    professional: ProfessionalRef
    box: BoxRef
    specialty: CodeName
    consultation_type: CodeName
    patient: AgendaPatient
    released_slot_id: int | None


class AgendaOut(Schema):
    date: date
    center_id: str
    now: ClinicDatetime
    appointments: list[AppointmentOut]


class StatusChangeIn(Schema):
    status: AppointmentStatus


class OfferResponseOut(Schema):
    outcome: OfferOutcome
    responded_at: ClinicDatetime
    responded_by: str | None


class OfferOut(Schema):
    id: int
    slot_id: int
    offered_at: ClinicDatetime
    offered_by: str | None
    waitlist_entry_id: int
    priority: Priority
    entered_on: date
    patient: PatientRef
    response: OfferResponseOut | None


class SlotOut(Schema):
    id: int
    center_id: str
    starts_at: ClinicDatetime
    ends_at: ClinicDatetime
    released_at: ClinicDatetime
    status: SlotStatus
    specialty: CodeName
    professional: ProfessionalRef
    box: BoxRef
    source_appointment_id: str
    recovered_appointment_id: str | None
    pending_offer: OfferOut | None


class SlotDetailOut(SlotOut):
    offers: list[OfferOut]


class StatusChangeOut(Schema):
    appointment: AppointmentOut
    released_slot: SlotOut | None
    message: str = Field(description="Qué pasó con el cupo, para mostrar a la secretaria.")


# --- Waitlist and offers -------------------------------------------------------------------


class CandidateOut(Schema):
    position: int = Field(description="Lugar en la fila para este cupo (1 = primero).")
    waitlist_entry_id: int
    patient: PatientRef
    priority: Priority
    entered_on: date
    days_waiting: int
    reason: str


class SkippedCandidateOut(Schema):
    waitlist_entry_id: int
    patient: PatientRef
    priority: Priority
    entered_on: date
    reason: str


class CandidatesPage(Schema):
    items: list[CandidateOut]
    next_cursor: str | None
    skipped: list[SkippedCandidateOut]


class RespondIn(Schema):
    outcome: OfferOutcome


class RespondOut(Schema):
    offer: OfferOut
    appointment_id: str | None
    next_offer: OfferOut | None
    message: str


class ManualBookingIn(Schema):
    patient_id: str = Field(min_length=1, max_length=20)
    consultation_type_code: int = Field(description="Código N°231 de consulta clínica.")


class WaitlistEntryOut(Schema):
    id: int
    specialty: CodeName
    center_id: str
    priority: Priority
    entered_on: date
    status: WaitlistStatus
    closed_at: ClinicDatetime | None


class ContactLogEntry(Schema):
    offer_id: int
    offered_at: ClinicDatetime
    offered_by: str | None
    slot_id: int
    slot_starts_at: ClinicDatetime
    specialty: CodeName
    professional: ProfessionalRef
    response: OfferResponseOut | None


class ContactLogOut(Schema):
    patient: AgendaPatient
    waitlist: list[WaitlistEntryOut]
    contacts: list[ContactLogEntry]


# --- Reminders and manager dashboard -------------------------------------------------------


class ReminderOut(Schema):
    rank: int
    level: ReminderLevel
    reasons: list[str] = Field(description="Por qué está en este lugar, en el orden de la regla.")
    appointment: AppointmentOut


class RemindersOut(Schema):
    date: date
    items: list[ReminderOut]


class DashboardTotals(Schema):
    released: int = Field(description="Cupos liberados por cancelación con 60 min o más.")
    recovered: int
    open: int = Field(description="Liberados que aún se pueden recuperar.")
    unrecovered: int = Field(description="Liberados cuya hora pasó sin recuperarse.")
    no_shows: int
    late_cancellations: int = Field(description="Cancelaciones con menos de 60 min: no liberan.")
    recovery_rate: float | None = Field(description="Recuperados sobre liberados; null sin datos.")


class OfferCounts(Schema):
    total: int
    accepted: int
    declined: int
    no_answer: int
    opted_out: int
    pending: int


class SpecialtyBreakdown(Schema):
    specialty: CodeName
    released: int
    recovered: int
    open: int
    unrecovered: int
    no_shows: int
    late_cancellations: int


class DashboardOut(Schema):
    from_date: date
    to_date: date
    now: ClinicDatetime
    totals: DashboardTotals
    offers: OfferCounts
    by_specialty: list[SpecialtyBreakdown]


class OfferHistoryRow(ContactLogEntry):
    patient: PatientRef
    priority: Priority


class OfferHistoryPage(Schema):
    items: list[OfferHistoryRow]
    next_cursor: str | None


class DemoClockIn(Schema):
    now: AwareDatetime
