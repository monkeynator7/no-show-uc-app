"""Load the challenge CSVs (100% fictitious data) into the database.

Run with ``python -m noshow_api.seed``. Replaces all data: meant for local use and the demo.
Names and phone numbers do not exist in the source files; they are generated deterministically
from the patient code so every reload produces the same fictitious values.
"""

import csv
import hashlib
from collections.abc import Iterator
from datetime import date, datetime, timedelta
from pathlib import Path

from sqlalchemy import text
from sqlalchemy.orm import Session

from noshow_api.config import CLINIC_TZ, get_settings
from noshow_api.domain.appointments import AppointmentStatus, cancellation_releases_slot
from noshow_api.domain.waitlist import PRIORITY_FROM_ES, SlotStatus, WaitlistStatus
from noshow_api.models import (
    Appointment,
    AppointmentSource,
    AttendanceOutcome,
    AttendanceRecord,
    Base,
    Box,
    Center,
    ConsultationType,
    IdentifierType,
    Patient,
    Professional,
    ReleasedSlot,
    Specialty,
    StaffRole,
    StaffUser,
    WaitlistEntry,
)

# Shipped inside the package so the demo reset finds it wherever the package is installed.
SEED_DIR = Path(__file__).resolve().parent / "seed_data"

# The challenge data's "current moment": appointments before it already happened.
REFERENCE_NOW = datetime(2026, 12, 16, 12, 0, tzinfo=CLINIC_TZ)

APPOINTMENT_STATUS_FROM_ES = {
    "agendada": AppointmentStatus.SCHEDULED,
    "confirmada": AppointmentStatus.CONFIRMED,
    "llego": AppointmentStatus.ARRIVED,
    "atendida": AppointmentStatus.ATTENDED,
    "cancelada": AppointmentStatus.CANCELLED,
    "no_asistio": AppointmentStatus.NO_SHOW,
}
ATTENDANCE_FROM_ES = {
    "asistio": AttendanceOutcome.ATTENDED,
    "no_asistio": AttendanceOutcome.NO_SHOW,
    "cancelada": AttendanceOutcome.CANCELLED,
}

FIRST_NAMES = (
    "Camila", "Valentina", "Javiera", "Catalina", "Fernanda", "Constanza", "Antonia", "Isidora",
    "Francisca", "Martina", "Matías", "Benjamín", "Vicente", "Tomás", "Joaquín", "Sebastián",
    "Diego", "Nicolás", "Cristóbal", "Felipe", "Rosa", "Luis", "Carmen", "Jorge",
)  # fmt: skip
LAST_NAMES = (
    "González", "Muñoz", "Rojas", "Díaz", "Pérez", "Soto", "Contreras", "Silva", "Martínez",
    "Sepúlveda", "Morales", "Rodríguez", "López", "Fuentes", "Hernández", "Torres", "Araya",
    "Flores", "Espinoza", "Valenzuela", "Castillo", "Tapia", "Reyes", "Gutiérrez",
)  # fmt: skip
STAFF = (
    ("Paula Ibarra (ficticia)", StaffRole.SECRETARY),
    ("Daniela Ortiz (ficticia)", StaffRole.SECRETARY),
    ("Marcela Vidal (ficticia)", StaffRole.MANAGER),
)


def _rows(name: str) -> Iterator[dict[str, str]]:
    with (SEED_DIR / name).open(encoding="utf-8") as f:
        yield from csv.DictReader(f)


def _n231(name: str) -> Iterator[tuple[int, str]]:
    # Official MINSAL lists: UTF-8 with BOM, ';' separated, columns Código;Valor.
    with (SEED_DIR / "n231" / name).open(encoding="utf-8-sig") as f:
        for row in csv.reader(f, delimiter=";"):
            if row and row[0].isdigit():
                yield int(row[0]), row[1]


def _pick(seed: str, options: tuple[str, ...], salt: str) -> str:
    digest = hashlib.sha256(f"{salt}:{seed}".encode()).digest()
    return options[digest[0] % len(options)]


def fictitious_name(code: str) -> str:
    return (
        f"{_pick(code, FIRST_NAMES, 'first')} {_pick(code, LAST_NAMES, 'last1')} "
        f"{_pick(code, LAST_NAMES, 'last2')}"
    )


def fictitious_phone(code: str) -> str:
    return f"+56 9 0000 {int(code.split('-')[1]):04d}"


def _local(value: str) -> datetime:
    return datetime.strptime(value, "%Y-%m-%d %H:%M").replace(tzinfo=CLINIC_TZ)


def reset_database(session: Session) -> None:
    tables = ", ".join(t.name for t in Base.metadata.sorted_tables)
    session.execute(text(f"TRUNCATE {tables} RESTART IDENTITY CASCADE"))
    session.execute(text("ALTER SEQUENCE appointment_code_seq RESTART WITH 1001"))
    # Rows loaded earlier in this session (e.g. the current user) no longer exist.
    session.expunge_all()


def load_seed(session: Session, *, now: datetime = REFERENCE_NOW) -> None:
    reset_database(session)

    session.add_all(Specialty(code=c, name=n) for c, n in _n231(
        "especialidad-subespecialidad_medica_v1.0.0.csv"))  # fmt: skip
    session.add_all(ConsultationType(code=c, name=n) for c, n in _n231(
        "consulta_clinica_v1.0.0.csv"))  # fmt: skip
    session.add_all(IdentifierType(code=c, name=n) for c, n in _n231(
        "tipo_identificador_v1.0.0.csv"))  # fmt: skip
    session.add_all(
        Center(
            id=r["centro_id"],
            name=r["nombre"],
            deis_code=r["codigo_deis"],
            region_code=r["region_codigo"],
            commune_code=r["comuna_codigo"],
        )
        for r in _rows("centros.csv")
    )
    session.flush()

    agenda = list(_rows("agenda.csv"))
    waitlist = list(_rows("lista_espera.csv"))
    history = list(_rows("historial_asistencia.csv"))
    # The agenda file belongs to a single center (see LEEME.txt).
    agenda_center = "CEN-01"

    patient_ids = {r["paciente_id"]: int(r.get("tipo_identificador") or 7) for r in history}
    patient_ids |= {r["paciente_id"]: int(r["tipo_identificador"]) for r in agenda + waitlist}
    session.add_all(
        Patient(
            id=pid,
            identifier_type_code=id_type,
            full_name=fictitious_name(pid),
            phone=fictitious_phone(pid),
        )
        for pid, id_type in sorted(patient_ids.items())
    )

    professionals = {r["profesional_id"]: int(r["especialidad_codigo"]) for r in agenda}
    session.add_all(
        Professional(
            id=pid,
            full_name=f"Dr(a). {fictitious_name(pid).rsplit(' ', 1)[0]}",
            specialty_code=code,
            center_id=agenda_center,
        )
        for pid, code in sorted(professionals.items())
    )
    boxes = {
        code: Box(center_id=agenda_center, code=code) for code in sorted({r["box"] for r in agenda})
    }
    session.add_all(boxes.values())
    session.add_all(
        StaffUser(full_name=name, role=role, center_id=agenda_center) for name, role in STAFF
    )
    session.flush()

    appointments = []
    for r in agenda:
        starts_at = _local(r["fecha_hora"])
        appointments.append(
            Appointment(
                id=r["cita_id"],
                center_id=agenda_center,
                professional_id=r["profesional_id"],
                box_id=boxes[r["box"]].id,
                specialty_code=int(r["especialidad_codigo"]),
                consultation_type_code=int(r["tipo_consulta_codigo"]),
                patient_id=r["paciente_id"],
                starts_at=starts_at,
                ends_at=starts_at + timedelta(minutes=int(r["duracion_min"])),
                status=APPOINTMENT_STATUS_FROM_ES[r["estado"]],
                source=AppointmentSource.IMPORTED,
            )
        )
    session.add_all(appointments)

    session.add_all(
        AttendanceRecord(
            patient_id=r["paciente_id"],
            occurred_on=date.fromisoformat(r["fecha"]),
            outcome=ATTENDANCE_FROM_ES[r["estado_final"]],
        )
        for r in history
    )
    session.add_all(
        WaitlistEntry(
            patient_id=r["paciente_id"],
            specialty_code=int(r["especialidad_codigo"]),
            priority=PRIORITY_FROM_ES[r["prioridad"]],
            entered_on=date.fromisoformat(r["fecha_ingreso"]),
            center_id=r["centro_id"],
            status=WaitlistStatus.ACTIVE,
        )
        for r in waitlist
    )
    session.flush()

    # Imported cancellations carry no cancellation time. Any of them still 60+ minutes away
    # from the load moment was necessarily cancelled 60+ minutes ahead, so R2 releases it.
    session.add_all(
        ReleasedSlot(
            source_appointment_id=a.id,
            center_id=a.center_id,
            professional_id=a.professional_id,
            box_id=a.box_id,
            specialty_code=a.specialty_code,
            starts_at=a.starts_at,
            ends_at=a.ends_at,
            released_at=now,
            status=SlotStatus.OPEN,
        )
        for a in appointments
        if a.status is AppointmentStatus.CANCELLED
        and cancellation_releases_slot(starts_at=a.starts_at, cancelled_at=now)
    )
    session.flush()


def main() -> None:
    from noshow_api.db import SessionLocal

    now = get_settings().app_now or REFERENCE_NOW
    with SessionLocal.begin() as session:
        load_seed(session, now=now)
    print(f"Seed loaded (reference now: {now.isoformat()})")


if __name__ == "__main__":
    main()
