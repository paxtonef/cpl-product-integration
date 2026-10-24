"""PI detail control (complement to A4): after a CPL persistence failure or a
Case synchronization failure, the `detail` (or API error message) PI returns
is a fixed text, never str(exc). A database exception carries the SQL
statement, its parameters (VIN, plate, internal UUIDs) or, for a connection
failure, the database host, address and port.

Covered: D-02 and D-03 (CPL persistence failure, POST /cases then the
clarification and confirmation routes), D-07 and D-11 (Case synchronization
failure, same routes), and in the legacy dialogue D-19 and D-21.

Every value is fictitious: reserved .invalid host, documentation address
192.0.2.10, placeholder token, VIN, plate and UUIDs made up for the test. No
network: the exceptions are built locally and injected with monkeypatch.
"""
from __future__ import annotations

import logging
import uuid

import pytest
from sqlalchemy.exc import OperationalError

from app.db.engine import SessionLocal
from app.cpl.models.runner_execution import RunnerExecution

import product_integration.cpl_registration as reg_module
import product_integration.orchestration.case_orchestration as orch_module
import product_integration.pgdr.session_adapter as adapter_module
from product_integration.cpl_registration import VIRRegistrationOutcome, register_vir_execution
from product_integration.orchestration.case_orchestration import (
    DiagnosticStartOutcome, ReconciliationOutcome, _sync_case_with_execution, reconcile_case_orchestration,
)
from tests.conftest import make_vin_request
from tests.test_product_api import (  # noqa: F401 (fixtures)
    NOISE_COMPLAINT, SMOKE_COMPLAINT, _register_vehicle, _start_case_vir, api_client, vir_isolated_store,
)

VIN = "FAUXVNZZZ00000077"                     # 17 characters, fictitious
PLATE = "ZZ-888-ZZ"
ASSET_UUID = "00000000-0000-4000-8000-0000000000a1"
ACCOUNT_UUID = "00000000-0000-4000-8000-0000000000b2"
HOST = "db-interne.fictif.invalid"
ADDRESS = "192.0.2.10"
PORT = "55999"
TOKEN = "jeton-fictif-0003"
SQL = ("INSERT INTO automotive.vehicle_details (asset_id, vin_display, registration_display) "
       "VALUES (%(asset_id)s, %(vin_display)s, %(registration_display)s)")
SENSITIVE = (
    VIN, PLATE, ASSET_UUID, ACCOUNT_UUID, HOST, ADDRESS, f"port {PORT}", TOKEN, "INSERT INTO", "vehicle_details",
    "[SQL:", "[parameters:", "psycopg2", "OperationalError", "sqlalche.me", "pi-account:",
)


def _loaded_exception() -> OperationalError:
    """A SQLAlchemy error as CPL's engine raises it (hide_parameters not set): statement, parameters, driver message."""
    driver = Exception(
        f'connection to server at "{HOST}" ({ADDRESS}), port {PORT} failed: Connection refused '
        f"(password token {TOKEN}, actor pi-account:{ACCOUNT_UUID})"
    )
    return OperationalError(SQL, {"asset_id": ASSET_UUID, "vin_display": VIN, "registration_display": PLATE}, driver)


def _raise_loaded(*args, **kwargs):
    raise _loaded_exception()


def _assert_clean(text: str) -> None:
    for value in SENSITIVE:
        assert value not in text, value


def test_the_injected_exception_really_carries_every_sensitive_value():
    text = str(_loaded_exception())
    for value in SENSITIVE:
        if value not in ("psycopg2", "OperationalError"):   # class names appear in type(), not in this driver's text
            assert value in text, value


# -- D-02: CPL persistence failure, Path A ----------------------------------

class TestCPLPersistenceFailureDetail:

    async def test_register_vir_execution_returns_the_fixed_detail(
        self, cpl_case_context, full_authority, vir_client, monkeypatch, caplog,
    ):
        monkeypatch.setattr(reg_module, "record_asset_identity_resolution", _raise_loaded)
        caplog.set_level(logging.DEBUG)
        result = await register_vir_execution(
            vir_client=vir_client, case_id=cpl_case_context["case_id"], asset_id=cpl_case_context["asset_id"],
            vir_request=make_vin_request(), authority=full_authority,
        )
        assert result.outcome == VIRRegistrationOutcome.CPL_PERSISTENCE_FAILURE   # functional result unchanged
        assert result.detail == "CPL persistence failure."
        with SessionLocal() as session:
            assert session.get(RunnerExecution, result.execution_id).execution_status == "FAILED"
        _assert_clean(caplog.text)

    @pytest.mark.parametrize("identity", [{}, {"vin": None, "registration_number": "AM-BIG-01"}])
    async def test_post_cases_answer_carries_only_the_fixed_detail(self, api_client, identity, monkeypatch):  # noqa: F811
        veh = await _register_vehicle(api_client)
        monkeypatch.setattr(reg_module, "record_asset_identity_resolution", _raise_loaded)
        case = await _start_case_vir(api_client, veh, **identity)          # asserts 201
        assert case["outcome"] == VIRRegistrationOutcome.CPL_PERSISTENCE_FAILURE
        assert case["case_id"] is not None                                    # the answer the driver page displays
        assert case["vir_execution_id"] is not None
        assert case["detail"] == "CPL persistence failure."
        _assert_clean(str(case))


# -- D-07: Case synchronization failure, POST /cases --------------------------

class TestCaseSynchronizationFailureDetail:

    def test_sync_error_never_carries_the_exception_text(self, cpl_case_context, full_authority, monkeypatch):
        monkeypatch.setattr(orch_module, "transition_case_status", _raise_loaded)
        sync_error = _sync_case_with_execution(
            case_id=cpl_case_context["case_id"], execution_id=None, target_status="IN_PROGRESS",
            authority=full_authority, observed_status_label="SUCCESS",
        )
        assert sync_error is not None
        assert sync_error.underlying_error == "internal error"
        assert sync_error.intended_case_status == "IN_PROGRESS"        # failure category and target kept
        _assert_clean(sync_error.underlying_error)
        _assert_clean(str(sync_error))

    async def test_post_cases_answer_carries_only_the_fixed_detail(self, api_client, monkeypatch):  # noqa: F811
        veh = await _register_vehicle(api_client)
        monkeypatch.setattr(orch_module, "transition_case_status", _raise_loaded)
        case = await _start_case_vir(api_client, veh)                      # asserts 201
        assert case["outcome"] == DiagnosticStartOutcome.CASE_ORCHESTRATION_FAILURE
        assert case["case_id"] is not None and case["vir_execution_id"] is not None
        assert case["detail"] == "VIR resolution persisted correctly, but Case synchronization failed."
        _assert_clean(str(case))

    async def test_reconciliation_detail_is_the_fixed_text(self, api_client, full_authority, monkeypatch):  # noqa: F811
        # D-24 (no route): the same field, neutralised at the same source.
        case = await _start_case_vir(api_client, await _register_vehicle(api_client))
        r = await api_client.post(f"/cases/{case['case_id']}/diagnostics", json={"complaint_text": SMOKE_COMPLAINT})
        assert r.json()["outcome"] == "COMPLETED", r.text
        monkeypatch.setattr(orch_module, "transition_case_status", _raise_loaded)
        result = reconcile_case_orchestration(
            case_id=uuid.UUID(case["case_id"]), pgdr_execution_id=uuid.UUID(r.json()["execution_id"]),
            authority=full_authority,
        )
        assert result.outcome == ReconciliationOutcome.CASE_ORCHESTRATION_FAILURE
        assert result.detail == "internal error"


# -- D-03 and D-11: clarification and confirmation routes ---------------------

async def _ambiguous_case(client) -> tuple[dict, list]:
    veh = await _register_vehicle(client)
    case = await _start_case_vir(client, veh, vin=None, registration_number="AM-BIG-01")
    assert case["vir_resolution_status"] == "AMBIGUOUS"
    r = await client.get(f"/executions/{case['vir_execution_id']}/artifact")
    questions = r.json()["payload"].get("clarification_questions", [])
    power = [q for q in questions if q.get("target_field") == "engine.power_kw"]
    assert power
    return case, [{"question_id": power[0]["question_id"], "value": "85"}]


class TestClarificationAndConfirmationFailureDetail:

    async def test_clarification_cpl_persistence_failure(self, api_client, monkeypatch):  # noqa: F811
        case, answers = await _ambiguous_case(api_client)
        monkeypatch.setattr(reg_module, "record_asset_identity_resolution", _raise_loaded)
        r = await api_client.post(f"/cases/{case['case_id']}/vir/clarifications", json={"answers": answers})
        assert r.status_code == 200, r.text
        assert r.json()["outcome"] == VIRRegistrationOutcome.CPL_PERSISTENCE_FAILURE
        assert r.json()["detail"] == "CPL persistence failure."
        _assert_clean(r.text)

    async def test_clarification_case_synchronization_failure(self, api_client, monkeypatch):  # noqa: F811
        case, answers = await _ambiguous_case(api_client)
        monkeypatch.setattr(orch_module, "transition_case_status", _raise_loaded)
        r = await api_client.post(f"/cases/{case['case_id']}/vir/clarifications", json={"answers": answers})
        assert r.status_code == 502, r.text
        body = r.json()
        assert body["error_category"] == "CASE_ORCHESTRATION_FAILURE"
        assert body["message"] == "clarified VIR resolution persisted correctly, but Case sync failed: internal error"
        assert body["case_id"] == case["case_id"] and "vir_execution_id" in body
        _assert_clean(r.text)

    async def test_confirmation_cpl_persistence_failure(self, api_client, monkeypatch):  # noqa: F811
        case = await _start_case_vir(api_client, await _register_vehicle(api_client))
        monkeypatch.setattr(reg_module, "record_asset_identity_resolution", _raise_loaded)
        r = await api_client.post(f"/cases/{case['case_id']}/vir/confirmations",
                                  json={"field_path": "drivetrain", "value": "front_wheel_drive"})
        assert r.status_code == 200, r.text
        assert r.json()["outcome"] == VIRRegistrationOutcome.CPL_PERSISTENCE_FAILURE
        assert r.json()["detail"] == "CPL persistence failure."
        _assert_clean(r.text)

    async def test_confirmation_case_synchronization_failure(self, api_client, monkeypatch):  # noqa: F811
        case = await _start_case_vir(api_client, await _register_vehicle(api_client))
        monkeypatch.setattr(orch_module, "transition_case_status", _raise_loaded)
        r = await api_client.post(f"/cases/{case['case_id']}/vir/confirmations",
                                  json={"field_path": "drivetrain", "value": "front_wheel_drive"})
        assert r.status_code == 502, r.text
        body = r.json()
        assert body["error_category"] == "CASE_ORCHESTRATION_FAILURE"
        assert body["message"] == "VIR result persisted correctly, but Case sync failed: internal error"
        _assert_clean(r.text)


# -- D-19 and D-21: legacy dialogue (PI_DIALOGUE_HISTORIQUE=1, never served in production) ----

class TestLegacyDialogueFailureDetail:

    async def test_diagnostic_cpl_persistence_failure(self, api_client, monkeypatch):  # noqa: F811
        case = await _start_case_vir(api_client, await _register_vehicle(api_client))
        monkeypatch.setattr(adapter_module, "register_artifact", _raise_loaded)
        r = await api_client.post(f"/cases/{case['case_id']}/diagnostics", json={"complaint_text": SMOKE_COMPLAINT})
        assert r.status_code == 502, r.text
        body = r.json()
        assert body["error_category"] == "CPL_PERSISTENCE_FAILURE"
        assert body["message"] == "CPL persistence failure."
        _assert_clean(r.text)

    async def test_diagnostic_pgdr_start_failure(self, api_client, monkeypatch):  # noqa: F811
        case = await _start_case_vir(api_client, await _register_vehicle(api_client))
        from pgdr.session_controller import SessionController
        monkeypatch.setattr(SessionController, "start", _raise_loaded)
        r = await api_client.post(f"/cases/{case['case_id']}/diagnostics", json={"complaint_text": NOISE_COMPLAINT})
        assert r.status_code == 502, r.text
        assert r.json()["error_category"] == "PGDR_TECHNICAL_FAILURE"
        assert r.json()["message"] == "PGDR start() failed."
        _assert_clean(r.text)

    async def test_diagnostic_answer_pgdr_failure(self, api_client, monkeypatch):  # noqa: F811
        case = await _start_case_vir(api_client, await _register_vehicle(api_client))
        r = await api_client.post(f"/cases/{case['case_id']}/diagnostics", json={"complaint_text": NOISE_COMPLAINT})
        diag = r.json()
        assert diag["outcome"] == "BLOCKED", r.text
        from pgdr.session_controller import SessionController
        monkeypatch.setattr(SessionController, "submit_answer", _raise_loaded)
        q = diag["pending_questions"][0]
        r = await api_client.post(
            f"/cases/{case['case_id']}/diagnostics/{diag['execution_id']}/answers",
            json={"question_id": q["question_id"], "value": q["choices"][0] if q.get("choices") else "yes"},
        )
        assert r.status_code == 502, r.text
        assert r.json()["error_category"] == "PGDR_TECHNICAL_FAILURE"
        assert r.json()["message"] == "PGDR submit_answer() failed."
        _assert_clean(r.text)

    async def test_diagnostic_case_synchronization_failure(self, api_client, monkeypatch):  # noqa: F811
        case = await _start_case_vir(api_client, await _register_vehicle(api_client))
        monkeypatch.setattr(orch_module, "transition_case_status", _raise_loaded)
        r = await api_client.post(f"/cases/{case['case_id']}/diagnostics", json={"complaint_text": NOISE_COMPLAINT})
        assert r.status_code == 502, r.text
        body = r.json()
        assert body["error_category"] == "CASE_ORCHESTRATION_FAILURE"
        assert "but Case synchronization failed: internal error. Call reconcile_case_orchestration(" in body["message"]
        _assert_clean(r.text)
