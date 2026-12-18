"""Reminder order and the manager's dashboard: figures that move with what the secretary does."""

import csv
import io
from datetime import datetime, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from noshow_api.domain.reminders import (
    ReminderFactors,
    ReminderLevel,
    reminder_level,
    reminder_reasons,
    reminder_sort_key,
)
from noshow_api.models import Appointment, ReleasedSlot
from tests.conftest import at
from tests.test_api import MANAGER, SECRETARY, cancel, make_client, set_clock

WEEK = {"from": "2026-12-14", "to": "2026-12-20"}


@pytest.fixture
def client(session: Session) -> TestClient:
    return make_client(session)


def factors(**overrides: Any) -> ReminderFactors:
    base: dict[str, Any] = {
        "starts_at": at("2026-12-17 09:00"),
        "recent_no_shows": 0,
        "no_shows_6m": 0,
        "visits_6m": 4,
        "first_visit": False,
        "confirmed": True,
    }
    return ReminderFactors(**{**base, **overrides})


# --- Reminder rules ------------------------------------------------------------------------


def test_reminder_order_follows_the_documented_rule() -> None:
    risk = factors(recent_no_shows=2, no_shows_6m=2)
    unconfirmed = factors(confirmed=False, no_shows_6m=1)
    missed_half = factors(no_shows_6m=2, visits_6m=4)
    missed_quarter = factors(no_shows_6m=1, visits_6m=4)
    first_visit = factors(first_visit=True)
    early = factors(starts_at=at("2026-12-17 09:00"))
    late = factors(starts_at=at("2026-12-17 15:00"))

    ordered = sorted(
        [late, first_visit, missed_quarter, early, risk, missed_half, unconfirmed],
        key=reminder_sort_key,
    )
    assert ordered[0] is risk
    assert ordered[1] is unconfirmed
    assert ordered.index(missed_half) < ordered.index(missed_quarter)
    assert ordered[-3:] == [first_visit, early, late]


def test_reminder_level_and_reasons_explain_the_place() -> None:
    risk = factors(recent_no_shows=3, no_shows_6m=3, confirmed=False)
    assert reminder_level(risk) is ReminderLevel.HIGH
    assert reminder_reasons(risk) == [
        "Riesgo de inasistencia: 3 faltas en 90 días",
        "Sin confirmar",
    ]

    once = factors(no_shows_6m=1, visits_6m=5, first_visit=True)
    assert reminder_level(once) is ReminderLevel.MEDIUM
    assert reminder_reasons(once) == ["Faltó a 1 de 5 citas en 6 meses", "Primera consulta"]

    steady = factors()
    assert reminder_level(steady) is ReminderLevel.LOW
    assert reminder_reasons(steady) == []


def test_new_patient_without_history_has_no_rate() -> None:
    assert factors(visits_6m=0).no_show_rate == 0.0


# --- Reminders endpoint --------------------------------------------------------------------


def test_reminders_default_to_tomorrow_and_put_risk_first(client: TestClient) -> None:
    body = client.get("/api/reminders", headers=SECRETARY).json()
    assert body["date"] == "2026-12-17"
    items = body["items"]
    assert items, "the seed has appointments on 17-12"
    assert [i["rank"] for i in items] == list(range(1, len(items) + 1))
    assert {i["appointment"]["status"] for i in items} <= {"scheduled", "confirmed"}

    levels = [i["level"] for i in items]
    order = {"high": 0, "medium": 1, "low": 2}
    assert levels == sorted(levels, key=order.__getitem__)
    for item in items:
        if item["appointment"]["patient"]["no_show_risk"]:
            assert item["level"] == "high"
            assert item["reasons"][0].startswith("Riesgo de inasistencia")


def test_confirming_moves_an_appointment_down_its_level(client: TestClient) -> None:
    items = client.get("/api/reminders", headers=SECRETARY).json()["items"]
    target = next(i for i in items if i["appointment"]["status"] == "scheduled")
    response = client.post(
        f"/api/appointments/{target['appointment']['id']}/status",
        json={"status": "confirmed"},
        headers=SECRETARY,
    )
    assert response.status_code == 200

    after = client.get("/api/reminders", headers=SECRETARY).json()["items"]
    moved = next(i for i in after if i["appointment"]["id"] == target["appointment"]["id"])
    assert "Sin confirmar" not in moved["reasons"]
    assert moved["rank"] >= target["rank"]


def test_cancelled_appointments_leave_the_reminder_list(client: TestClient) -> None:
    first = client.get("/api/reminders", headers=SECRETARY).json()["items"][0]
    cancel(client, first["appointment"]["id"])
    ids = {
        i["appointment"]["id"]
        for i in client.get("/api/reminders", headers=SECRETARY).json()["items"]
    }
    assert first["appointment"]["id"] not in ids


# --- Dashboard -----------------------------------------------------------------------------


def dashboard(client: TestClient) -> dict[str, Any]:
    response = client.get("/api/dashboard", params=WEEK, headers=MANAGER)
    assert response.status_code == 200, response.text
    body: dict[str, Any] = response.json()
    return body


def test_dashboard_matches_the_database(client: TestClient, session: Session) -> None:
    start, end = at("2026-12-14 00:00"), at("2026-12-21 00:00")
    in_week = (Appointment.starts_at >= start, Appointment.starts_at < end)
    no_shows = session.scalar(select(func.count()).where(Appointment.status == "no_show", *in_week))
    released = session.scalar(
        select(func.count()).where(ReleasedSlot.starts_at >= start, ReleasedSlot.starts_at < end)
    )

    totals = dashboard(client)["totals"]
    assert totals["no_shows"] == no_shows
    assert totals["released"] == released == 5  # the five imported cancellations
    assert totals["recovered"] == 0
    assert totals["open"] == 5
    assert totals["recovery_rate"] == 0.0


def test_default_range_is_the_current_week(client: TestClient) -> None:
    body = client.get("/api/dashboard", headers=MANAGER).json()
    assert (body["from_date"], body["to_date"]) == ("2026-12-14", "2026-12-20")


def test_recovering_a_slot_shows_in_totals_and_offers(client: TestClient) -> None:
    slot_id = cancel(client, "CIT-0068")["released_slot"]["id"]
    offer = client.post(f"/api/slots/{slot_id}/offers", headers=SECRETARY).json()
    client.post(
        f"/api/offers/{offer['id']}/response", json={"outcome": "no_answer"}, headers=SECRETARY
    )
    next_offer = client.get(f"/api/slots/{slot_id}", headers=SECRETARY).json()["pending_offer"]
    client.post(
        f"/api/offers/{next_offer['id']}/response", json={"outcome": "accepted"}, headers=SECRETARY
    )

    body = dashboard(client)
    assert body["totals"]["released"] == 6
    assert body["totals"]["recovered"] == 1
    assert body["totals"]["recovery_rate"] == pytest.approx(1 / 6)
    assert body["offers"] == {
        "total": 2,
        "accepted": 1,
        "declined": 0,
        "no_answer": 1,
        "opted_out": 0,
        "pending": 0,
    }
    cardiology = next(b for b in body["by_specialty"] if b["specialty"]["name"] == "Cardiología")
    assert cardiology["recovered"] == 1


def test_late_cancellation_and_passed_slots_count_as_lost(client: TestClient) -> None:
    agenda = client.get("/api/appointments", params={"date": "2026-12-16"}, headers=SECRETARY)
    two_pm = next(
        a
        for a in agenda.json()["appointments"]
        if a["starts_at"].startswith("2026-12-16T14:00") and a["status"] == "scheduled"
    )
    set_clock(client, "2026-12-16T13:30:00-03:00")
    assert cancel(client, two_pm["id"])["released_slot"] is None

    before = dashboard(client)["totals"]
    assert before["late_cancellations"] == 1
    assert before["unrecovered"] == 0

    set_clock(client, "2026-12-19T08:00:00-03:00")
    after = dashboard(client)["totals"]
    assert after["unrecovered"] == 5
    assert after["open"] == 0


def test_dashboard_rejects_a_reversed_range(client: TestClient) -> None:
    response = client.get(
        "/api/dashboard", params={"from": "2026-12-20", "to": "2026-12-14"}, headers=MANAGER
    )
    assert response.status_code == 422
    assert response.json()["detail"] == "La fecha final es anterior a la inicial."


# --- Offer history -------------------------------------------------------------------------


def make_offers(client: TestClient) -> int:
    """Two people who did not answer and a third one still waiting: three offers."""
    slot_id: int = cancel(client, "CIT-0068")["released_slot"]["id"]
    offer_id = client.post(f"/api/slots/{slot_id}/offers", headers=SECRETARY).json()["id"]
    for _ in range(2):
        answer = client.post(
            f"/api/offers/{offer_id}/response", json={"outcome": "no_answer"}, headers=SECRETARY
        ).json()
        offer_id = answer["next_offer"]["id"]
    return slot_id


def test_offer_history_pages_newest_first_and_filters(client: TestClient) -> None:
    make_offers(client)
    params = {**WEEK, "limit": 2}
    first = client.get("/api/offers", params=params, headers=MANAGER).json()
    assert len(first["items"]) == 2
    assert first["next_cursor"]
    second = client.get(
        "/api/offers", params={**params, "cursor": first["next_cursor"]}, headers=MANAGER
    ).json()

    all_ids = [r["offer_id"] for r in first["items"] + second["items"]]
    assert len(all_ids) == len(set(all_ids)) == 3  # two answered, one pending
    stamps = [(r["offered_at"], r["offer_id"]) for r in first["items"] + second["items"]]
    assert stamps == sorted(stamps, reverse=True)

    pending = client.get(
        "/api/offers", params={**WEEK, "outcome": "pending"}, headers=MANAGER
    ).json()["items"]
    assert len(pending) == 1
    assert pending[0]["response"] is None

    bad = client.get("/api/offers", params={**WEEK, "cursor": "nope"}, headers=MANAGER)
    assert bad.status_code == 400


def test_offer_history_exports_csv_without_patient_names(client: TestClient) -> None:
    make_offers(client)
    response = client.get("/api/offers/export", params=WEEK, headers=MANAGER)
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/csv")
    assert "ofertas_20261214_20261220.csv" in response.headers["content-disposition"]

    text = response.content.decode("utf-8-sig")
    rows = list(csv.reader(io.StringIO(text)))
    assert rows[0][:3] == ["oferta", "ofrecida", "ofrecida_por"]
    assert len(rows) == 4
    assert {r[rows[0].index("respuesta")] for r in rows[1:]} == {
        "No contestó",
        "Esperando respuesta",
    }
    assert all(r[rows[0].index("paciente")].startswith("PAC-") for r in rows[1:])


def test_offer_times_are_clinic_time(client: TestClient) -> None:
    make_offers(client)
    row = client.get("/api/offers", params=WEEK, headers=MANAGER).json()["items"][0]
    offered = datetime.fromisoformat(row["offered_at"])
    assert offered.utcoffset() == timedelta(hours=-3)


@pytest.mark.parametrize("path", ["/api/dashboard", "/api/offers", "/api/offers/export"])
def test_panel_is_only_for_the_manager(client: TestClient, path: str) -> None:
    response = client.get(path, params=WEEK, headers=SECRETARY)
    assert response.status_code == 403
    assert response.json()["detail"] == "El panel de cupos es solo para la jefa del centro."
