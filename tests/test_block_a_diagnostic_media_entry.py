"""Block A — Diagnostic Media Entry — acceptance tests.

VIR_PHOTO_PGDR_BUILD_DECOMPOSITION_v1, §A. Verifies only what Block A
itself promises: a primary diagnostic media reference transports through
PI (API -> orchestration -> PI-03 adapter) to the PGDR boundary, without
producing any Observation/Identification/Confidence/Evidence, without
reusing Q-EVI-002, and without regressing the existing text-only path.

Run against a real, running PI-05 server (real PostgreSQL, real VIR) --
matching this project's own established discipline of never accepting a
mocked backend for acceptance evidence.
"""
import uuid

import httpx
import pytest

BASE_URL = "http://127.0.0.1:8000"

from tests.auth_support import live_client, upload_media  # noqa: E402  (every PI-05 route needs a session)


def _register_and_resolve() -> str:
    with live_client(BASE_URL) as client:
        vehicle = client.post(
            "/vehicles",
            json={
                "contact_idempotency_key": f"blocka-c-{uuid.uuid4().hex[:10]}",
                "asset_idempotency_key": f"blocka-a-{uuid.uuid4().hex[:10]}",
            },
        ).json()
        case = client.post(
            "/cases",
            json={
                "contact_id": vehicle["contact_id"], "asset_id": vehicle["asset_id"],
                "request_id": f"blocka-case-{uuid.uuid4().hex[:10]}",
                "vin": "VF3XXXXXXXXXXXXXX",
                "registration_country_code": "FR",
                "case_idempotency_key": f"blocka-case-idem-{uuid.uuid4().hex[:10]}",
                "consent": {"external_lookup_allowed": True},
            },
        )
        assert case.status_code == 201, case.text
        return case.json()["case_id"]


class TestBlockAAcceptance:
    @pytest.mark.legacy_dialogue
    def test_1_diagnostic_starts_with_media_reference_only_no_complaint_text(self):
        """AC1: starting a diagnostic with ONLY a primary diagnostic media
        reference (no complaint_text) succeeds at the API level."""
        case_id = _register_and_resolve()
        with live_client(BASE_URL) as client:
            response = client.post(
                f"/cases/{case_id}/diagnostics",
                json={"primary_diagnostic_media_reference": upload_media(client)},
            )
        assert response.status_code in (200, 201), response.text

    @pytest.mark.legacy_dialogue
    def test_2_existing_text_only_path_unchanged(self):
        """AC2: the existing text-only diagnostic path remains unaffected."""
        case_id = _register_and_resolve()
        with live_client(BASE_URL) as client:
            response = client.post(
                f"/cases/{case_id}/diagnostics",
                json={"complaint_text": "Le moteur fait un bruit étrange."},
            )
        assert response.status_code in (200, 201), response.text

    @pytest.mark.legacy_dialogue
    def test_3_neither_text_nor_media_is_rejected(self):
        """AC3 (validation boundary): omitting both fields is rejected,
        never silently accepted as an empty diagnostic."""
        case_id = _register_and_resolve()
        with live_client(BASE_URL) as client:
            response = client.post(f"/cases/{case_id}/diagnostics", json={})
        assert response.status_code == 422

    @pytest.mark.legacy_dialogue
    def test_4_media_reference_reaches_explicit_diagnostic_input_boundary(self):
        """AC4 (REPAIRED — the corrected Block A stop condition): the
        primary diagnostic media reference reaches the PGDR boundary as an
        explicit, typed diagnostic-input value, echoed all the way to the
        API response -- NOT recovered by parsing governance metadata
        (RunnerGovernanceDecision.new_value/execution_purpose). This test
        makes no database query at all; a pure HTTP-level round trip is
        sufficient proof the value survived intact through the whole PI
        chain (API -> orchestration -> PI-03 adapter -> PGDRAdapterResult
        -> DiagnosticStartResult -> DiagnosticResponse)."""
        case_id = _register_and_resolve()
        with live_client(BASE_URL) as client:
            ref = upload_media(client)  # only the user's own uploaded media is accepted
            response = client.post(
                f"/cases/{case_id}/diagnostics",
                json={"primary_diagnostic_media_reference": ref},
            )
        assert response.status_code in (200, 201), response.text
        body = response.json()
        assert body["primary_diagnostic_media_reference"] == ref

    @pytest.mark.legacy_dialogue
    def test_4b_execution_purpose_no_longer_carries_the_media_reference(self):
        """Explicit negative proof of the repair: execution_purpose (the
        governance/audit-trail field) does NOT contain the media
        reference -- it remains execution/governance metadata only,
        exactly as it behaved before Block A ever existed."""
        from app.db.engine import SessionLocal
        from app.cpl.models.runner_execution import RunnerExecution
        from app.cpl.models.runner_governance_decision import RunnerGovernanceDecision

        case_id = _register_and_resolve()
        with live_client(BASE_URL) as client:
            ref = upload_media(client)
            response = client.post(
                f"/cases/{case_id}/diagnostics",
                json={"primary_diagnostic_media_reference": ref},
            )
        assert response.status_code in (200, 201), response.text

        session = SessionLocal()
        try:
            session.expire_all()  # avoid a pooled connection's stale read-snapshot
            execution = (
                session.query(RunnerExecution)
                .filter(RunnerExecution.case_id == uuid.UUID(case_id), RunnerExecution.runner_type == "PGDR")
                .order_by(RunnerExecution.created_at.desc())
                .first()
            )
            assert execution is not None
            assert ref not in (execution.execution_purpose or "")
            admission_decision = (
                session.query(RunnerGovernanceDecision)
                .filter(
                    RunnerGovernanceDecision.execution_id == execution.execution_id,
                    RunnerGovernanceDecision.decision_type == "EXECUTION_ADMISSION",
                )
                .order_by(RunnerGovernanceDecision.decided_at.asc())
                .first()
            )
            assert admission_decision is not None
            purpose = admission_decision.new_value.get("execution_purpose", "")
            assert ref not in purpose
            assert "primary_diagnostic_media_reference" not in purpose
        finally:
            session.close()

    def test_5_no_observation_evidence_synthesized_by_block_a_code(self):
        """AC5: Block A's own new code (session_adapter.py's
        start_pgdr_session) does not construct any Observation or Evidence
        object itself -- the only code this block adds."""
        import inspect
        from product_integration.pgdr import session_adapter
        source = inspect.getsource(session_adapter.start_pgdr_session)
        assert "Observation(" not in source
        assert "Evidence(" not in source

    def test_6_q_evi_002_not_reused_as_foundation(self):
        """AC6: Block A's new code does not invoke the existing Q-EVI-002
        media-answer mechanism (submit_answer / media_upload handling) --
        only mentions it in documentation explaining it is NOT reused."""
        import inspect
        from product_integration.pgdr import session_adapter
        from product_integration.orchestration import case_orchestration
        for module_source in (
            inspect.getsource(session_adapter.start_pgdr_session),
            inspect.getsource(case_orchestration.start_vehicle_diagnostic),
        ):
            assert "submit_answer(" not in module_source
            assert 'answer_type' not in module_source
            assert "media_upload" not in module_source
