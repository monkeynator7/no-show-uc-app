"""HTTP contract: status codes, error shape, authorization and the full secretary flow."""

from collections.abc import Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from noshow_api.config import Settings, get_settings
from noshow_api.db import get_session
from noshow_api.main import create_app
from noshow_api.models import StaffRole, StaffUser
from noshow_api.seed import REFERENCE_NOW

SECRETARY = {"X-Staff-Id": "1"}
MANAGER = {"X-Staff-Id": "3"}


def make_client(session: Session, *, demo_mode: bool = True) -> TestClient:
    app = create_app()

    def test_session() -> Iterator[Session]:
        yield session

    app.dependency_overrides[get_session] = test_session
    app.dependency_overrides[get_settings] = lambda: Settings(
        app_now=REFERENCE_NOW, demo_mode=demo_mode
    )
    return TestClient(app)


@pytest.fixture
def client(session: Session) -> TestClient:
    return make_client(session)


def set_clock(client: TestClient, value: str) -> None:
    response = client.put("/api/demo/clock", json={"now": value}, headers=SECRETARY)
    assert response.status_code == 200


def cancel(client: TestClient, appointment_id: str) -> dict[str, Any]:
    response = client.post(
        f"/api/appointments/{appointment_id}/status",
        json={"status": "cancelled"},
        headers=SECRETARY,
    )
    assert response.status_code == 200, response.text
    body: dict[str, Any] = response.json()
    return body


# --- Session and authorization -------------------------------------------------------------


def test_staff_list_is_public_and_actions_need_a_user(client: TestClient) -> None:
    staff = client.get("/api/staff").json()
    assert {s["role"] for s in staff} == {"secretary", "manager"}
    assert client.get("/api/appointments").status_code == 401
    assert client.get("/api/appointments", headers={"X-Staff-Id": "999"}).status_code == 401


def test_manager_can_read_but_not_act(client: TestClient) -> None:
    assert client.get("/api/appointments", headers=MANAGER).status_code == 200
    response = client.post(
        "/api/appointments/CIT-0068/status", json={"status": "cancelled"}, headers=MANAGER
    )
    assert response.status_code == 403


def test_secretary_cannot_touch_another_center(client: TestClient, session: Session) -> None:
    other = StaffUser(full_name="Otra", role=StaffRole.SECRETARY, center_id="CEN-02")
    session.add(other)
    session.flush()
    response = client.post(
        "/api/appointments/CIT-0068/status",
        json={"status": "cancelled"},
        headers={"X-Staff-Id": str(other.id)},
    )
    assert response.status_code == 403


# --- Agenda --------------------------------------------------------------------------------


def test_agenda_uses_official_names_and_flags_risk(client: TestClient) -> None:
    body = client.get("/api/appointments", params={"date": "2026-12-16"}, headers=SECRETARY).json()
    assert body["now"] == "2026-12-16T12:00:00-03:00"
    appointments = body["appointments"]
    assert len(appointments) == 51
    assert all(a["starts_at"].endswith("-03:00") for a in appointments)
    specialties = {a["specialty"]["code"]: a["specialty"]["name"] for a in appointments}
    assert specialties[53] == "Traumatología y Ortopedia"
    assert specialties[48] == "Psiquiatría Adulto"
    # CA5 through the API.
    pac_052 = next(a for a in appointments if a["patient"]["id"] == "PAC-052")
    assert pac_052["patient"]["no_show_risk"] is True


def test_agenda_offers_only_valid_actions(client: TestClient) -> None:
    appointments = client.get(
        "/api/appointments", params={"date": "2026-12-16"}, headers=SECRETARY
    ).json()["appointments"]
    by_id = {a["id"]: a for a in appointments}
    assert by_id["CIT-0001"]["allowed_transitions"] == []  # attended
    future = next(a for a in appointments if a["status"] == "scheduled")
    assert "no_show" not in future["allowed_transitions"]  # 14:00, still ahead


# --- Status changes ------------------------------------------------------------------------


def test_ca3_late_cancellation_through_the_api(client: TestClient) -> None:
    set_clock(client, "2026-12-17T09:30:00-03:00")
    body = cancel(client, "CIT-0068")
    assert body["released_slot"] is None
    assert "menos de 60 minutos" in body["message"]
    assert body["appointment"]["status"] == "cancelled"


def test_ca4_invalid_transition_returns_409(client: TestClient) -> None:
    response = client.post(
        "/api/appointments/CIT-0001/status", json={"status": "no_show"}, headers=SECRETARY
    )
    assert response.status_code == 409
    assert response.json()["code"] == "invalid_transition"


def test_unknown_status_is_a_validation_error(client: TestClient) -> None:
    response = client.post(
        "/api/appointments/CIT-0068/status", json={"status": "borrada"}, headers=SECRETARY
    )
    assert response.status_code == 422


def test_unknown_appointment_returns_404(client: TestClient) -> None:
    response = client.post(
        "/api/appointments/CIT-9999/status", json={"status": "cancelled"}, headers=SECRETARY
    )
    assert response.status_code == 404
    assert response.json()["code"] == "not_found"


# --- Waitlist flow -------------------------------------------------------------------------


def test_ca1_ca2_full_flow(client: TestClient) -> None:
    set_clock(client, "2026-12-17T09:00:00-03:00")
    slot = cancel(client, "CIT-0068")["released_slot"]
    assert slot is not None

    page = client.get(f"/api/slots/{slot['id']}/candidates", headers=SECRETARY).json()
    assert [c["patient"]["id"] for c in page["items"][:3]] == ["PAC-022", "PAC-014", "PAC-031"]
    assert page["items"][0]["position"] == 1
    assert page["items"][0]["reason"].startswith("Prioridad alta, en lista desde el 28-11-2026")
    assert page["items"][0]["patient"]["phone"]

    offer = client.post(f"/api/slots/{slot['id']}/offers", headers=SECRETARY)
    assert offer.status_code == 201
    assert offer.json()["patient"]["id"] == "PAC-022"

    answer = client.post(
        f"/api/offers/{offer.json()['id']}/response",
        json={"outcome": "declined"},
        headers=SECRETARY,
    ).json()
    assert answer["next_offer"]["patient"]["id"] == "PAC-014"

    detail = client.get(f"/api/slots/{slot['id']}", headers=SECRETARY).json()
    assert [o["patient"]["id"] for o in detail["offers"]] == ["PAC-022", "PAC-014"]
    assert detail["offers"][0]["response"]["outcome"] == "declined"
    assert detail["offers"][0]["response"]["responded_by"] == "Paula Ibarra (ficticia)"
    assert detail["pending_offer"]["patient"]["id"] == "PAC-014"

    accepted = client.post(
        f"/api/offers/{answer['next_offer']['id']}/response",
        json={"outcome": "accepted"},
        headers=SECRETARY,
    ).json()
    assert accepted["appointment_id"]
    booked = client.get(f"/api/appointments/{accepted['appointment_id']}", headers=SECRETARY)
    assert booked.json()["patient"]["id"] == "PAC-014"
    assert booked.json()["source"] == "waitlist"


def test_candidates_pagination_and_bad_cursor(client: TestClient) -> None:
    slot = cancel(client, "CIT-0068")["released_slot"]
    first = client.get(
        f"/api/slots/{slot['id']}/candidates", params={"limit": 5}, headers=SECRETARY
    ).json()
    second = client.get(
        f"/api/slots/{slot['id']}/candidates",
        params={"limit": 5, "cursor": first["next_cursor"]},
        headers=SECRETARY,
    ).json()
    assert [c["position"] for c in second["items"]] == list(range(6, 6 + len(second["items"])))
    assert second["next_cursor"] is None
    seen = [c["patient"]["id"] for c in first["items"] + second["items"]]
    assert len(seen) == len(set(seen))

    bad = client.get(
        f"/api/slots/{slot['id']}/candidates", params={"cursor": "zzz"}, headers=SECRETARY
    )
    assert bad.status_code == 400
    assert (
        client.get(
            f"/api/slots/{slot['id']}/candidates", params={"limit": 0}, headers=SECRETARY
        ).status_code
        == 422
    )


def test_skipped_candidates_explain_why(client: TestClient) -> None:
    slot = cancel(client, "CIT-0088")["released_slot"]
    page = client.get(f"/api/slots/{slot['id']}/candidates", headers=SECRETARY).json()
    assert page["items"][0]["patient"]["id"] == "PAC-061"
    assert page["skipped"][0]["patient"]["id"] == "PAC-060"
    assert "CIT-0086" in page["skipped"][0]["reason"]


def test_manual_booking(client: TestClient) -> None:
    slot = cancel(client, "CIT-0068")["released_slot"]
    response = client.post(
        f"/api/slots/{slot['id']}/appointments",
        json={"patient_id": "PAC-001", "consultation_type_code": 1},
        headers=SECRETARY,
    )
    assert response.status_code == 201
    assert response.json()["source"] == "manual"
    detail = client.get(f"/api/slots/{slot['id']}", headers=SECRETARY).json()
    assert detail["status"] == "recovered"


def test_manual_booking_blocked_while_an_offer_is_in_progress(client: TestClient) -> None:
    slot = cancel(client, "CIT-0068")["released_slot"]
    client.post(f"/api/slots/{slot['id']}/offers", headers=SECRETARY)
    response = client.post(
        f"/api/slots/{slot['id']}/appointments",
        json={"patient_id": "PAC-001", "consultation_type_code": 1},
        headers=SECRETARY,
    )
    assert response.status_code == 409


def test_opt_out_and_contact_log(client: TestClient) -> None:
    slot = cancel(client, "CIT-0068")["released_slot"]
    offer = client.post(f"/api/slots/{slot['id']}/offers", headers=SECRETARY).json()
    client.post(
        f"/api/offers/{offer['id']}/response", json={"outcome": "opted_out"}, headers=SECRETARY
    )

    log = client.get("/api/patients/PAC-022/contact-log", headers=SECRETARY).json()
    assert log["waitlist"][0]["status"] == "opted_out"
    assert log["contacts"][0]["response"]["outcome"] == "opted_out"

    again = client.post(f"/api/waitlist/{offer['waitlist_entry_id']}/opt-out", headers=SECRETARY)
    assert again.status_code == 409
    assert again.json()["code"] == "not_on_waitlist"


def test_patient_search_escapes_wildcards(client: TestClient) -> None:
    found = client.get("/api/patients", params={"q": "PAC-05"}, headers=SECRETARY).json()
    assert found and all(p["id"].startswith("PAC-05") for p in found)
    assert client.get("/api/patients", params={"q": "%%"}, headers=SECRETARY).json() == []


def test_patient_reads_stay_within_the_center(client: TestClient, session: Session) -> None:
    # PAC-070 only waits in CEN-02; PAC-022 only appears in CEN-01.
    other = StaffUser(full_name="Otra", role=StaffRole.SECRETARY, center_id="CEN-02")
    session.add(other)
    session.flush()
    theirs = {"X-Staff-Id": str(other.id)}

    def search(q: str, headers: dict[str, str]) -> list[str]:
        response = client.get("/api/patients", params={"q": q}, headers=headers)
        return [p["id"] for p in response.json()]

    assert search("PAC-070", SECRETARY) == []
    assert search("PAC-070", theirs) == ["PAC-070"]
    assert search("PAC-022", theirs) == []

    assert client.get("/api/patients/PAC-070/contact-log", headers=SECRETARY).status_code == 404
    assert client.get("/api/patients/PAC-022/contact-log", headers=theirs).status_code == 404
    log = client.get("/api/patients/PAC-070/contact-log", headers=theirs).json()
    assert {e["center_id"] for e in log["waitlist"]} == {"CEN-02"}


# --- Demo controls -------------------------------------------------------------------------


def test_demo_routes_hidden_outside_demo_mode(session: Session) -> None:
    client = make_client(session, demo_mode=False)
    response = client.put(
        "/api/demo/clock", json={"now": "2026-12-17T09:00:00-03:00"}, headers=SECRETARY
    )
    assert response.status_code == 404


def test_demo_clock_requires_timezone(client: TestClient) -> None:
    response = client.put("/api/demo/clock", json={"now": "2026-12-17T09:00"}, headers=SECRETARY)
    assert response.status_code == 422


def test_demo_reset_restores_the_data(client: TestClient) -> None:
    cancel(client, "CIT-0068")
    set_clock(client, "2026-12-17T09:00:00-03:00")
    reset = client.post("/api/demo/reset", headers=SECRETARY).json()
    assert reset["now"] == "2026-12-16T12:00:00-03:00"
    appointment = client.get("/api/appointments/CIT-0068", headers=SECRETARY).json()
    assert appointment["status"] == "confirmed"
