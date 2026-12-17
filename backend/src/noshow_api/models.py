"""Persistence model. Business invariants that the database can guarantee live here too:
R6 (box overlap) as an exclusion constraint, R5 (immutable offers) via triggers in the migration.
"""

from datetime import date, datetime
from enum import Enum, StrEnum

from sqlalchemy import (
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    SmallInteger,
    String,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy import Enum as SAEnum
from sqlalchemy.dialects.postgresql import ExcludeConstraint
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

from noshow_api.domain.appointments import ACTIVE_STATUSES, AppointmentStatus
from noshow_api.domain.waitlist import OfferOutcome, Priority, SlotStatus, WaitlistStatus


class StaffRole(StrEnum):
    SECRETARY = "secretary"
    MANAGER = "manager"


class AppointmentSource(StrEnum):
    IMPORTED = "imported"
    WAITLIST = "waitlist"
    MANUAL = "manual"


class AttendanceOutcome(StrEnum):
    ATTENDED = "attended"
    NO_SHOW = "no_show"
    CANCELLED = "cancelled"


def pg_enum(enum_cls: type[Enum], name: str) -> SAEnum:
    return SAEnum(enum_cls, name=name, values_callable=lambda e: [m.value for m in e])


ACTIVE_STATUS_SQL = ", ".join(f"'{s.value}'" for s in sorted(ACTIVE_STATUSES))


class Base(DeclarativeBase):
    pass


# --- Catalogs (Norma Técnica N°231 codes) -------------------------------------------------


class Specialty(Base):
    __tablename__ = "specialties"
    code: Mapped[int] = mapped_column(SmallInteger, primary_key=True)
    name: Mapped[str] = mapped_column(String(200))


class ConsultationType(Base):
    __tablename__ = "consultation_types"
    code: Mapped[int] = mapped_column(SmallInteger, primary_key=True)
    name: Mapped[str] = mapped_column(String(100))


class IdentifierType(Base):
    __tablename__ = "identifier_types"
    code: Mapped[int] = mapped_column(SmallInteger, primary_key=True)
    name: Mapped[str] = mapped_column(String(100))


# --- Organization ------------------------------------------------------------------------


class Center(Base):
    __tablename__ = "centers"
    id: Mapped[str] = mapped_column(String(20), primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    deis_code: Mapped[str] = mapped_column(String(20))
    region_code: Mapped[str] = mapped_column(String(10))
    commune_code: Mapped[str] = mapped_column(String(10))


class Professional(Base):
    __tablename__ = "professionals"
    id: Mapped[str] = mapped_column(String(20), primary_key=True)
    full_name: Mapped[str] = mapped_column(String(200))
    specialty_code: Mapped[int] = mapped_column(ForeignKey("specialties.code"))
    center_id: Mapped[str] = mapped_column(ForeignKey("centers.id"))


class Box(Base):
    __tablename__ = "boxes"
    __table_args__ = (UniqueConstraint("center_id", "code"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    center_id: Mapped[str] = mapped_column(ForeignKey("centers.id"))
    code: Mapped[str] = mapped_column(String(20))


class StaffUser(Base):
    __tablename__ = "staff_users"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    full_name: Mapped[str] = mapped_column(String(200))
    role: Mapped[StaffRole] = mapped_column(pg_enum(StaffRole, "staff_role"))
    center_id: Mapped[str] = mapped_column(ForeignKey("centers.id"))


# --- Patients ----------------------------------------------------------------------------


class Patient(Base):
    __tablename__ = "patients"
    id: Mapped[str] = mapped_column(String(20), primary_key=True)
    identifier_type_code: Mapped[int] = mapped_column(ForeignKey("identifier_types.code"))
    full_name: Mapped[str] = mapped_column(String(200))
    phone: Mapped[str] = mapped_column(String(30))


class AttendanceRecord(Base):
    """Past appointments (last 6 months) used for the no-show risk (R7)."""

    __tablename__ = "attendance_history"
    __table_args__ = (Index("ix_attendance_patient_date", "patient_id", "occurred_on"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    patient_id: Mapped[str] = mapped_column(ForeignKey("patients.id"))
    occurred_on: Mapped[date] = mapped_column(Date)
    outcome: Mapped[AttendanceOutcome] = mapped_column(
        pg_enum(AttendanceOutcome, "attendance_outcome")
    )


# --- Schedule ----------------------------------------------------------------------------


class Appointment(Base):
    __tablename__ = "appointments"
    __table_args__ = (
        # R6: two active appointments can never share a box at overlapping times.
        ExcludeConstraint(
            ("box_id", "="),
            (func.tstzrange(text("starts_at"), text("ends_at")), "&&"),
            name="ex_appointments_box_overlap",
            using="gist",
            where=text(f"status IN ({ACTIVE_STATUS_SQL})"),
        ),
        CheckConstraint("ends_at > starts_at", name="ck_appointments_time_range"),
        Index("ix_appointments_patient_start", "patient_id", "starts_at"),
        Index("ix_appointments_center_start", "center_id", "starts_at"),
    )

    # Imported rows keep their CIT-#### code; new ones come from appointment_code_seq.
    id: Mapped[str] = mapped_column(
        String(20),
        primary_key=True,
        server_default=text("'CIT-' || lpad(nextval('appointment_code_seq')::text, 4, '0')"),
    )
    center_id: Mapped[str] = mapped_column(ForeignKey("centers.id"))
    professional_id: Mapped[str] = mapped_column(ForeignKey("professionals.id"))
    box_id: Mapped[int] = mapped_column(ForeignKey("boxes.id"))
    specialty_code: Mapped[int] = mapped_column(ForeignKey("specialties.code"))
    consultation_type_code: Mapped[int] = mapped_column(ForeignKey("consultation_types.code"))
    patient_id: Mapped[str] = mapped_column(ForeignKey("patients.id"))
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ends_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    status: Mapped[AppointmentStatus] = mapped_column(
        pg_enum(AppointmentStatus, "appointment_status")
    )
    source: Mapped[AppointmentSource] = mapped_column(
        pg_enum(AppointmentSource, "appointment_source")
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class AppointmentStatusEvent(Base):
    """Append-only audit of every status change."""

    __tablename__ = "appointment_status_events"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    appointment_id: Mapped[str] = mapped_column(ForeignKey("appointments.id"), index=True)
    from_status: Mapped[AppointmentStatus] = mapped_column(
        pg_enum(AppointmentStatus, "appointment_status")
    )
    to_status: Mapped[AppointmentStatus] = mapped_column(
        pg_enum(AppointmentStatus, "appointment_status")
    )
    changed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    changed_by: Mapped[int | None] = mapped_column(ForeignKey("staff_users.id"))


class ReleasedSlot(Base):
    """A slot freed by a cancellation made 60+ minutes ahead (R2)."""

    __tablename__ = "released_slots"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    source_appointment_id: Mapped[str] = mapped_column(ForeignKey("appointments.id"), unique=True)
    center_id: Mapped[str] = mapped_column(ForeignKey("centers.id"))
    professional_id: Mapped[str] = mapped_column(ForeignKey("professionals.id"))
    box_id: Mapped[int] = mapped_column(ForeignKey("boxes.id"))
    specialty_code: Mapped[int] = mapped_column(ForeignKey("specialties.code"))
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    ends_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    released_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    status: Mapped[SlotStatus] = mapped_column(pg_enum(SlotStatus, "slot_status"))
    recovered_appointment_id: Mapped[str | None] = mapped_column(
        ForeignKey("appointments.id"), unique=True
    )


# --- Waitlist and offers -----------------------------------------------------------------


class WaitlistEntry(Base):
    __tablename__ = "waitlist_entries"
    __table_args__ = (
        # R3 order for a given center + specialty, only over people still waiting.
        Index(
            "ix_waitlist_queue",
            "center_id",
            "specialty_code",
            "priority",
            "entered_on",
            "id",
            postgresql_where=text("status = 'active'"),
        ),
        # A person waits at most once per specialty and center.
        Index(
            "uq_waitlist_active_patient",
            "patient_id",
            "specialty_code",
            "center_id",
            unique=True,
            postgresql_where=text("status = 'active'"),
        ),
    )
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    patient_id: Mapped[str] = mapped_column(ForeignKey("patients.id"))
    specialty_code: Mapped[int] = mapped_column(ForeignKey("specialties.code"))
    priority: Mapped[Priority] = mapped_column(pg_enum(Priority, "waitlist_priority"))
    entered_on: Mapped[date] = mapped_column(Date)
    center_id: Mapped[str] = mapped_column(ForeignKey("centers.id"))
    status: Mapped[WaitlistStatus] = mapped_column(pg_enum(WaitlistStatus, "waitlist_status"))
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class SlotOffer(Base):
    """R5: who was offered which slot and when. Insert-only (enforced by a trigger)."""

    __tablename__ = "slot_offers"
    __table_args__ = (UniqueConstraint("slot_id", "waitlist_entry_id"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    slot_id: Mapped[int] = mapped_column(ForeignKey("released_slots.id"), index=True)
    waitlist_entry_id: Mapped[int] = mapped_column(ForeignKey("waitlist_entries.id"))
    offered_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    offered_by: Mapped[int | None] = mapped_column(ForeignKey("staff_users.id"))


class OfferResponse(Base):
    """R5: what the person answered. One per offer, insert-only (enforced by a trigger)."""

    __tablename__ = "offer_responses"
    offer_id: Mapped[int] = mapped_column(ForeignKey("slot_offers.id"), primary_key=True)
    outcome: Mapped[OfferOutcome] = mapped_column(pg_enum(OfferOutcome, "offer_outcome"))
    responded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    responded_by: Mapped[int | None] = mapped_column(ForeignKey("staff_users.id"))


# --- Demo ---------------------------------------------------------------------------------


class DemoClock(Base):
    """Simulated current time for the public demo (DEMO_MODE). Stored in the database so every
    serverless instance sees the same value."""

    __tablename__ = "demo_clock"
    __table_args__ = (CheckConstraint("id = 1", name="ck_demo_clock_single_row"),)
    id: Mapped[int] = mapped_column(SmallInteger, primary_key=True, default=1)
    simulated_now: Mapped[datetime] = mapped_column(DateTime(timezone=True))
