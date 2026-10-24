"""PI-04 — Case Orchestration Service.

The actual product entry point: sequences PI-01 (VIR) then PI-02 (handoff
mapping) then PI-03 (PGDR) under one governed CPL Case, per the shape already
named by CPL's own `app/automotive/orchestration/__init__.py` placeholder.
This module fills that placeholder in, composing PI-01/PI-02/PI-03 in full —
none of their internal logic is duplicated here.

Case status mapping (derived from CPL's own frozen `VALID_CASE_STATUSES`
— `OPEN, IN_PROGRESS, WAITING_FOR_USER, WAITING_FOR_EXTERNAL_INFORMATION,
RESOLVED, CLOSED, REOPENED, CANCELLED` — read directly from
`app/cpl/cases/lifecycle.py`; no status is invented):

  create_case()                    -> OPEN            (CPL's own default)
  VIR execution admitted                -> IN_PROGRESS
  PI-02 refuses the VIR handoff             -> WAITING_FOR_EXTERNAL_INFORMATION
                                                (the case is not abandoned —
                                                it genuinely needs different/
                                                better identity information
                                                before it can proceed, which
                                                is exactly what this status
                                                already means; never CANCELLED,
                                                which would wrongly imply a
                                                deliberate stop)
  PGDR BLOCKED (awaiting a user answer)         -> WAITING_FOR_USER
  PGDR resumes (submit_answer)                      -> IN_PROGRESS
  PGDR terminal (COMPLETED or ESCALATED)                -> RESOLVED
  A PGDR_TECHNICAL_FAILURE (e.g. PI-03's disclosed          -> Case status left
    cross-controller limitation) is NOT a Case-level             UNCHANGED —
    status transition — it's an adapter invocation failure,       this is an
    not a governed domain observation about the case               adapter/
    itself, so no CPL status write is attempted for it              integration
                                                                      failure, not
                                                                       a Case
                                                                        observation

Case.current_execution_id is treated strictly as an opaque Case-side pointer
(§13) — set to the VIR execution after VIR admission, then to the PGDR
execution once PGDR starts. It is never read as if it carried execution
semantics of its own.

PI-04-VF-01 repair — honest orchestration, not fictional atomicity: when a
domain execution (VIR admission or a PGDR result) has already been
correctly and durably persisted by PI-01/PI-03, but the subsequent Case-side
synchronization (`current_execution_id` + status transition, always
performed together in one transaction via `_sync_case_with_execution`)
cannot be completed, this module does NOT let the underlying exception
propagate raw, does NOT pretend the two originally-separate persistence
operations were one distributed atomic unit (they were never designed to be,
and this repair does not change that), and does NOT roll back or discard the
already-valid domain execution. It returns a typed
`CASE_ORCHESTRATION_FAILURE` outcome carrying everything the caller needs
to know what already-true fact the Case doesn't yet reflect, plus (for the
PGDR case) a dedicated `reconcile_case_orchestration()` entry point that
safely retries the Case-side sync using the SAME, already-persisted PGDR
`RunnerExecution` as the sole source of truth — never re-invoking PGDR,
never fabricating an answer, never creating a new Case or execution.
`reconcile_case_orchestration()` is idempotent (re-derives the target status
from the execution's own current persisted status on every call, and
delegates to `transition_case_status`'s own existing idempotent-replay
semantics).
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Optional
from uuid import UUID

from sqlalchemy import desc

from app.cpl.identity.authority import Authority, AuthorityContext, AuthorityDeniedError
from app.cpl.identity.contacts import create_contact, get_contact
from app.cpl.identity.outcomes import OperationOutcome
from app.cpl.assets.authority import AssetAuthority
from app.cpl.assets.creation import create_asset
from app.cpl.assets.relationships import establish_relationship
from app.cpl.cases.authority import CaseAuthority
from app.cpl.cases.lifecycle import create_case, transition_case_status
from app.cpl.cases.outcomes import CaseOutcome
from app.cpl.models.case import Case
from app.cpl.models.runner_artifact import RunnerArtifact
from app.cpl.models.runner_execution import RunnerExecution
from app.db.engine import session_scope

from pgdr.domain.media import PrimaryDiagnosticMedia
from pgdr.models import Answer, Consent, InitialComplaint, PreGarageDiagnosticRequest, UserContext
from pgdr.session_controller import SessionController
from pgdr.models import DiagnosticSession
from vir.domain.models import VehicleIdentityResolution as VIRVehicleIdentityResolution

from product_integration.cpl_registration import VIRRegistrationOutcome, VIRRegistrationResult, register_vir_execution
from product_integration.orchestration.errors import CaseNotFoundError, CaseOrchestrationTransitionError, VIRArtifactNotFoundError
from product_integration.pgdr.errors import VIRPGDRHandoffError
from product_integration.pgdr.handoff_mapper import map_resolution
from product_integration.pgdr.session_adapter import (
    PGDRAdapterResult,
    PGDRSessionOutcome,
    continue_pgdr_session,
    start_pgdr_session,
)
from product_integration.vir.client import VIRClient
from product_integration.vir.schemas import VehicleIdentityRequest

# CPL's own domain/case_type vocabulary is free text (no CHECK-constrained
# enum, confirmed by reading app/cpl/models/case.py directly) -- these are
# this product's own chosen values, not CPL-mandated ones.
CASE_DOMAIN = "AUTOMOTIVE"
OWNER_RELATIONSHIP = "OWNER"
CASE_TYPE = "VEHICLE_DIAGNOSTIC"


class RegistrationOutcome:
    SUCCESS = "SUCCESS"
    AUTHORITY_REJECTION = "AUTHORITY_REJECTION"
    CONFLICT = "CONFLICT"
    NOT_FOUND = "NOT_FOUND"
    CPL_PERSISTENCE_FAILURE = "CPL_PERSISTENCE_FAILURE"


class DiagnosticStartOutcome:
    BLOCKED = "BLOCKED"
    COMPLETED = "COMPLETED"
    PI02_HANDOFF_REFUSED = "PI02_HANDOFF_REFUSED"
    VIR_ARTIFACT_NOT_FOUND = "VIR_ARTIFACT_NOT_FOUND"
    CASE_NOT_FOUND = "CASE_NOT_FOUND"
    AUTHORITY_REJECTION = "AUTHORITY_REJECTION"
    CONFLICT = "CONFLICT"
    PGDR_TECHNICAL_FAILURE = "PGDR_TECHNICAL_FAILURE"
    CPL_PERSISTENCE_FAILURE = "CPL_PERSISTENCE_FAILURE"
    # PI-04-VF-01 repair: the PGDR domain result was already persisted
    # correctly by PI-03 (execution + artifact, if terminal), but the
    # subsequent Case-side synchronization (current_execution_id + status
    # transition) failed. Genuinely distinct from PGDR_TECHNICAL_FAILURE
    # (PGDR itself never failed here) and from CPL_PERSISTENCE_FAILURE
    # (PI-03's own persistence never failed here either) — this is a
    # narrower, PI-04-local category naming exactly which layer failed.
    # Reconcilable via reconcile_case_orchestration(), never by
    # re-invoking PGDR or creating new Case/execution state.
    CASE_ORCHESTRATION_FAILURE = "CASE_ORCHESTRATION_FAILURE"


class ReconciliationOutcome:
    RECONCILED = "RECONCILED"
    NOTHING_TO_RECONCILE = "NOTHING_TO_RECONCILE"
    CASE_ORCHESTRATION_FAILURE = DiagnosticStartOutcome.CASE_ORCHESTRATION_FAILURE
    EXECUTION_NOT_FOUND = "EXECUTION_NOT_FOUND"


@dataclass
class RegistrationResult:
    outcome: str
    contact_id: Optional[UUID] = None
    asset_id: Optional[UUID] = None
    detail: Optional[str] = None


@dataclass
class VehicleIdentityResolutionResult:
    outcome: str  # a VIRRegistrationOutcome value, passed through directly (§ below)
    contact_id: Optional[UUID] = None
    asset_id: Optional[UUID] = None
    case_id: Optional[UUID] = None
    vir_execution_id: Optional[UUID] = None
    vir_artifact_id: Optional[UUID] = None
    cpl_resolution_status: Optional[str] = None
    detail: Optional[str] = None


@dataclass
class DiagnosticStartResult:
    outcome: str
    case_id: Optional[UUID] = None
    pgdr_execution_id: Optional[UUID] = None
    pgdr_session: Optional[DiagnosticSession] = None  # caller must retain (PI-03's own disclosed limitation)
    pending_questions: list = field(default_factory=list)
    pgdr_artifact_id: Optional[UUID] = None
    detail: Optional[str] = None
    primary_diagnostic_media_reference: Optional[str] = None
    """Block A repair (VIR_PHOTO_PGDR_BUILD_DECOMPOSITION_v1, §A): echoed
    from PGDRAdapterResult — the explicit typed diagnostic-input surface,
    not governance metadata. See session_adapter.py's PGDRAdapterResult
    docstring for the full repair rationale."""


@dataclass
class DiagnosticContinueResult:
    outcome: str
    case_id: Optional[UUID] = None
    pgdr_execution_id: Optional[UUID] = None
    pgdr_session: Optional[DiagnosticSession] = None
    pending_questions: list = field(default_factory=list)
    pgdr_artifact_id: Optional[UUID] = None
    detail: Optional[str] = None


@dataclass
class ReconciliationResult:
    """PI-04-VF-01 repair: the result of `reconcile_case_orchestration`.
    Never carries a PGDR session/answer — reconciliation only ever
    re-derives Case state from the already-persisted PGDR RunnerExecution
    row, it never talks to PGDR itself."""
    outcome: str
    case_id: Optional[UUID] = None
    pgdr_execution_id: Optional[UUID] = None
    pgdr_artifact_id: Optional[UUID] = None
    observed_pgdr_status: Optional[str] = None
    detail: Optional[str] = None


def register_vehicle_for_contact(
    *,
    contact_type: str = "PERSON",
    display_name: Optional[str] = None,
    asset_domain: str,
    asset_type: str,
    authority: AuthorityContext,
    contact_idempotency_key: str,
    asset_idempotency_key: str,
    existing_contact_id: Optional[UUID] = None,
    owner_relationship_idempotency_key: Optional[str] = None,
) -> RegistrationResult:
    """§8: ensure a product user/contact has a registered vehicle
    represented in CPL. No VIR resolution happens here (§8 — identity
    resolution is `resolve_vehicle_identity`'s own, separate concern);
    this function only establishes the Contact and Asset CPL already knows
    how to create, reused verbatim, not reimplemented.

    If `existing_contact_id` is supplied, it is looked up via `get_contact`
    rather than creating a new Contact — a Contact may register multiple
    vehicles, and a vehicle may be diagnosed multiple times, so this
    function is deliberately reusable rather than tied to a single Case.

    With `owner_relationship_idempotency_key`, the Contact is also recorded
    as the vehicle's OWNER through CPL's own `establish_relationship`, in
    the same transaction: the record per-owner access is derived from."""
    with session_scope() as session:
        try:
            if existing_contact_id is not None:
                contact_result = get_contact(session, existing_contact_id, authority=authority)
                if contact_result.outcome != OperationOutcome.SUCCESS:
                    session.commit()
                    return RegistrationResult(
                        outcome=RegistrationOutcome.NOT_FOUND, detail=f"existing_contact_id lookup: {contact_result.outcome!r}",
                    )
                contact_id = contact_result.object_id
            else:
                contact_result = create_contact(
                    session, contact_type=contact_type, display_name=display_name,
                    authority=authority, idempotency_key=contact_idempotency_key,
                )
                if contact_result.outcome != OperationOutcome.SUCCESS:
                    session.commit()
                    return RegistrationResult(
                        outcome=_map_operation_outcome(contact_result.outcome),
                        detail=f"create_contact outcome {contact_result.outcome!r}: {contact_result.detail}",
                    )
                contact_id = contact_result.object_id

            asset_result = create_asset(
                session, asset_domain=asset_domain, asset_type=asset_type,
                authority=authority, idempotency_key=asset_idempotency_key,
            )
        except AuthorityDeniedError as exc:
            # create_contact/get_contact/create_asset all call
            # authority.require(...) unconditionally and let
            # AuthorityDeniedError propagate as a raw exception (confirmed
            # by direct source read — unlike B6's runner layer, B3/B4's
            # identity/asset layer does not catch and wrap it into a typed
            # outcome) — caught here, at the one place PI-04 owns, and
            # translated into this orchestration's own typed result.
            session.rollback()
            return RegistrationResult(outcome=RegistrationOutcome.AUTHORITY_REJECTION, detail=str(exc))

        if asset_result.outcome != OperationOutcome.SUCCESS:
            session.rollback()
            return RegistrationResult(
                outcome=_map_operation_outcome(asset_result.outcome),
                contact_id=contact_id,
                detail=f"create_asset outcome {asset_result.outcome!r}: {asset_result.detail}",
            )
        if owner_relationship_idempotency_key is not None:
            try:
                relationship = establish_relationship(
                    session, contact_id=contact_id, asset_id=asset_result.object_id,
                    relationship_type=OWNER_RELATIONSHIP, evidence={"basis": "registered by the account holder"},
                    source="pi-account-registration", authority=authority,
                    idempotency_key=owner_relationship_idempotency_key,
                )
            except AuthorityDeniedError as exc:
                session.rollback()
                return RegistrationResult(outcome=RegistrationOutcome.AUTHORITY_REJECTION, detail=str(exc))
            if relationship.outcome != OperationOutcome.SUCCESS:
                session.rollback()
                return RegistrationResult(
                    outcome=_map_operation_outcome(relationship.outcome), contact_id=contact_id,
                    detail=f"establish_relationship outcome {relationship.outcome!r}",
                )
        session.commit()
        return RegistrationResult(outcome=RegistrationOutcome.SUCCESS, contact_id=contact_id, asset_id=asset_result.object_id)


async def resolve_vehicle_identity(
    *,
    contact_id: UUID,
    asset_id: UUID,
    vir_client: VIRClient,
    vir_request: VehicleIdentityRequest,
    authority: AuthorityContext,
    case_idempotency_key: str,
    resolver_version: str = "unknown",
) -> VehicleIdentityResolutionResult:
    """§9: run the complete PI-01 VIR integration for the registered
    vehicle, under a freshly-created (or replayed) Case. PI-01's own
    outcome vocabulary is passed straight through in `.outcome` — never
    re-wrapped or reinterpreted, so a caller inspecting a
    VehicleIdentityResolutionResult sees exactly the same distinctions
    PI-01 itself already guarantees (§21's failure-boundary requirement,
    satisfied by reuse rather than re-derivation)."""
    with session_scope() as session:
        try:
            case_result = create_case(
                session, primary_contact_id=contact_id, asset_id=asset_id, domain=CASE_DOMAIN, case_type=CASE_TYPE,
                authority=authority, idempotency_key=case_idempotency_key,
            )
        except AuthorityDeniedError as exc:
            session.rollback()
            return VehicleIdentityResolutionResult(
                outcome=VIRRegistrationOutcome.AUTHORITY_REJECTION, contact_id=contact_id, asset_id=asset_id,
                detail=str(exc),
            )
        if case_result.outcome != CaseOutcome.SUCCESS:
            session.commit()
            return VehicleIdentityResolutionResult(
                outcome=_map_case_outcome(case_result.outcome), contact_id=contact_id, asset_id=asset_id,
                detail=f"create_case outcome {case_result.outcome!r}: {case_result.detail}",
            )
        case_id = case_result.object_id
        session.commit()

    vir_result: VIRRegistrationResult = await register_vir_execution(
        vir_client=vir_client, case_id=case_id, asset_id=asset_id, vir_request=vir_request,
        authority=authority, resolver_version=resolver_version,
    )

    if vir_result.outcome == VIRRegistrationOutcome.SUCCESS:
        sync_error = _sync_case_with_execution(
            case_id=case_id, execution_id=vir_result.execution_id, target_status="IN_PROGRESS", authority=authority,
            observed_status_label=vir_result.outcome,
        )
        if sync_error is not None:
            # PI-04-VF-01 repair: VIR's own execution/artifact are already
            # correctly persisted by PI-01 (unaffected by this failure) —
            # report the honest, typed Case-sync failure rather than
            # letting the raw underlying exception propagate. Retrying
            # this whole function is safe here (unlike PGDR): both
            # create_case and register_vir_execution are themselves
            # idempotent by their own governed request identity, so a
            # caller can simply call resolve_vehicle_identity again with
            # the same idempotency keys.
            return VehicleIdentityResolutionResult(
                outcome=DiagnosticStartOutcome.CASE_ORCHESTRATION_FAILURE, contact_id=contact_id, asset_id=asset_id,
                case_id=case_id, vir_execution_id=vir_result.execution_id, vir_artifact_id=vir_result.artifact_id,
                cpl_resolution_status=vir_result.cpl_resolution_status,
                detail="VIR resolution persisted correctly, but Case synchronization failed.",
            )

    return VehicleIdentityResolutionResult(
        outcome=vir_result.outcome, contact_id=contact_id, asset_id=asset_id, case_id=case_id,
        vir_execution_id=vir_result.execution_id, vir_artifact_id=vir_result.artifact_id,
        cpl_resolution_status=vir_result.cpl_resolution_status, detail=vir_result.detail,
    )


async def start_vehicle_diagnostic(
    *,
    case_id: UUID,
    session_controller: SessionController,
    initial_complaint: InitialComplaint,
    user_context: UserContext,
    consent: Consent,
    authority: AuthorityContext,
    resolver_version: str = "unknown",
    primary_diagnostic_media_reference: Optional[str] = None,
) -> DiagnosticStartResult:
    """§10/§15/§16: start PGDR under the same Case, only after the VIR
    identity handoff is admissible. `initial_complaint`/`user_context`/
    `consent` are USER-ORIGINATED (§6's boundary — never derived from VIR
    data anywhere in this function).

    `primary_diagnostic_media_reference` (Block A, REPAIRED — VIR_PHOTO_
    PGDR_BUILD_DECOMPOSITION_v1, §A): PRIMARY DIAGNOSTIC MEDIA, transported
    through to PI-03's own explicit, typed `PGDRAdapterResult.primary_
    diagnostic_media_reference` (NOT execution_purpose/governance
    metadata — see session_adapter.py's start_pgdr_session docstring for
    the full repair rationale) and echoed onto this function's own
    `DiagnosticStartResult`. Not Evidence, not interpreted here, not
    merged into `initial_complaint`. PGDR itself is untouched by this
    parameter for Block A; no Observation/Identification/Confidence/
    Evidence is produced from it in this function."""
    with session_scope() as session:
        case = session.get(Case, case_id)
        if case is None:
            return DiagnosticStartResult(outcome=DiagnosticStartOutcome.CASE_NOT_FOUND, case_id=case_id)
        asset_id = case.asset_id

        vir_execution = (
            session.query(RunnerExecution)
            .filter(RunnerExecution.case_id == case_id, RunnerExecution.runner_type == "VIR")
            .order_by(desc(RunnerExecution.created_at))
            .first()
        )
        if vir_execution is None:
            raise VIRArtifactNotFoundError(case_id)
        vir_artifact = (
            session.query(RunnerArtifact)
            .filter(RunnerArtifact.execution_id == vir_execution.execution_id, RunnerArtifact.artifact_type == "vir_resolution")
            .order_by(desc(RunnerArtifact.created_at))
            .first()
        )
        if vir_artifact is None:
            raise VIRArtifactNotFoundError(case_id)
        vir_payload = dict(vir_artifact.payload)
        vir_artifact_id = vir_artifact.artifact_id

    # §15's exact §14 reuse: reconstruct the real VIR VehicleIdentityResolution
    # from the durable, governed artifact payload (not a live VIR round-trip)
    # and use PI-02's richer map_resolution() path -- this is genuinely the
    # same VIR object PI-01 persisted, not an approximation.
    vir_resolution = VIRVehicleIdentityResolution.model_validate(vir_payload)

    try:
        vehicle_identity_context = map_resolution(vir_resolution)
    except VIRPGDRHandoffError as exc:
        # §16: PI-02 refusal -- do NOT start PGDR. Preserve VIR's domain
        # truth: nothing about the VIR result is altered or reinterpreted;
        # the Case simply cannot proceed to PGDR with this identity result.
        sync_error = _sync_case_with_execution(
            case_id=case_id, execution_id=None, target_status="WAITING_FOR_EXTERNAL_INFORMATION", authority=authority,
            observed_status_label="PI02_HANDOFF_REFUSED",
        )
        if sync_error is not None:
            return DiagnosticStartResult(
                outcome=DiagnosticStartOutcome.CASE_ORCHESTRATION_FAILURE, case_id=case_id,
                detail=f"PI-02 refused the VIR handoff (a true, unaffected fact), but Case synchronization to "
                       f"WAITING_FOR_EXTERNAL_INFORMATION failed: {sync_error.underlying_error}",
            )
        return DiagnosticStartResult(
            outcome=DiagnosticStartOutcome.PI02_HANDOFF_REFUSED, case_id=case_id,
            detail=f"PI-02 refused the VIR handoff: {exc}",
        )

    request = PreGarageDiagnosticRequest(
        request_id=f"PI04-{case_id}", vehicle_identity_context=vehicle_identity_context,
        initial_complaint=initial_complaint, user_context=user_context, consent=consent,
        # Block B1 (PGDR_BLOCK_B1_PRIMARY_DIAGNOSTIC_MEDIA_CONTRACT_v0): the
        # reference now reaches PGDR's own typed request surface directly,
        # replacing Block A's stop point (which only echoed the value back
        # through PI's own result objects without ever constructing PGDR's
        # PrimaryDiagnosticMedia). No interpretation occurs from this --
        # SessionController stores it on the case's request but never acts
        # on it (Block B1's own scope, confirmed by PGDR-side tests).
        primary_diagnostic_media=(
            PrimaryDiagnosticMedia(reference=primary_diagnostic_media_reference)
            if primary_diagnostic_media_reference is not None else None
        ),
    )

    pgdr_result: PGDRAdapterResult = start_pgdr_session(
        session_controller=session_controller, request=request, case_id=case_id, asset_id=asset_id,
        vir_artifact_id=vir_artifact_id, authority=authority, resolver_version=resolver_version,
        primary_diagnostic_media_reference=primary_diagnostic_media_reference,
    )

    sync_error = _sync_case_with_pgdr_result(
        case_id=case_id, pgdr_execution_id=pgdr_result.execution_id, pgdr_outcome=pgdr_result.outcome,
        authority=authority,
    )
    if sync_error is not None:
        # PI-04-VF-01 repair: pgdr_result was already fully and correctly
        # persisted by PI-03 (RunnerExecution, and RunnerArtifact if
        # terminal) BEFORE this point — that data is NOT rolled back or
        # discarded merely because the subsequent Case-side sync failed
        # (§6 of the repair instruction). The caller gets a typed,
        # reconcilable failure carrying everything already-true about
        # PGDR's own state (execution_id, session, pending_questions,
        # artifact_id) alongside the fact that the Case doesn't yet
        # reflect it — never a raw exception, never a silent false
        # success (§4/§5/§7).
        return DiagnosticStartResult(
            outcome=DiagnosticStartOutcome.CASE_ORCHESTRATION_FAILURE, case_id=case_id,
            pgdr_execution_id=pgdr_result.execution_id, pgdr_session=pgdr_result.session,
            pending_questions=pgdr_result.pending_questions, pgdr_artifact_id=pgdr_result.artifact_id,
            detail=f"PGDR outcome {pgdr_result.outcome!r} was persisted correctly, but Case synchronization "
                   f"failed: {sync_error.underlying_error}. Call reconcile_case_orchestration(case_id={case_id!r}, "
                   f"pgdr_execution_id={pgdr_result.execution_id!r}) to safely retry — do not re-invoke PGDR.",
            primary_diagnostic_media_reference=pgdr_result.primary_diagnostic_media_reference,
        )

    return DiagnosticStartResult(
        outcome=pgdr_result.outcome, case_id=case_id, pgdr_execution_id=pgdr_result.execution_id,
        pgdr_session=pgdr_result.session, pending_questions=pgdr_result.pending_questions,
        pgdr_artifact_id=pgdr_result.artifact_id, detail=pgdr_result.detail,
        primary_diagnostic_media_reference=pgdr_result.primary_diagnostic_media_reference,
    )


async def continue_vehicle_diagnostic(
    *,
    case_id: UUID,
    execution_id: UUID,
    session_controller: SessionController,
    pgdr_session: DiagnosticSession,
    answer: Answer,
    authority: AuthorityContext,
) -> DiagnosticContinueResult:
    """§11: resume a PGDR diagnostic waiting for caller-supplied user
    input. Delegates entirely to PI-03 -- never fabricates an answer, never
    silently starts a new session on failure (§11's explicit prohibitions)."""
    with session_scope() as session:
        case = session.get(Case, case_id)
        if case is None:
            raise CaseNotFoundError(case_id)

    pgdr_result: PGDRAdapterResult = continue_pgdr_session(
        session_controller=session_controller, pgdr_session=pgdr_session, answer=answer,
        execution_id=execution_id, authority=authority,
    )

    sync_error = _sync_case_with_pgdr_result(
        case_id=case_id, pgdr_execution_id=pgdr_result.execution_id, pgdr_outcome=pgdr_result.outcome,
        authority=authority,
    )
    if sync_error is not None:
        return DiagnosticContinueResult(
            outcome=DiagnosticStartOutcome.CASE_ORCHESTRATION_FAILURE, case_id=case_id,
            pgdr_execution_id=pgdr_result.execution_id, pgdr_session=pgdr_result.session,
            pending_questions=pgdr_result.pending_questions, pgdr_artifact_id=pgdr_result.artifact_id,
            detail=f"PGDR outcome {pgdr_result.outcome!r} was persisted correctly, but Case synchronization "
                   f"failed: {sync_error.underlying_error}. Call reconcile_case_orchestration(case_id={case_id!r}, "
                   f"pgdr_execution_id={pgdr_result.execution_id!r}) to safely retry — do not re-invoke PGDR.",
        )

    return DiagnosticContinueResult(
        outcome=pgdr_result.outcome, case_id=case_id, pgdr_execution_id=pgdr_result.execution_id,
        pgdr_session=pgdr_result.session, pending_questions=pgdr_result.pending_questions,
        pgdr_artifact_id=pgdr_result.artifact_id, detail=pgdr_result.detail,
    )


# -- internal helpers -------------------------------------------------------

CASE_SYNC_UNDERLYING_ERROR = "internal error"


def _sync_case_with_execution(
    *, case_id: UUID, execution_id: Optional[UUID], target_status: str, authority: AuthorityContext,
    observed_status_label: str,
) -> Optional[CaseOrchestrationTransitionError]:
    """PI-04-VF-01 repair — the single place Case.current_execution_id and
    the corresponding status transition are written, always together in
    ONE transaction (reduces, though per §5/§14 of the repair instruction
    cannot eliminate, the window between the two facts becoming true —
    a single Postgres statement can still fail mid-flight for reasons
    outside this code's control, which is exactly why the honest,
    reconcilable failure path below still exists rather than assuming
    "one transaction" alone is sufficient).

    Never lets an underlying exception propagate raw (§7 of the repair
    instruction): any failure is caught and returned (not raised) as a
    `CaseOrchestrationTransitionError` describing exactly what already-true
    domain fact could not yet be reflected in the Case.

    General-purpose across every execution-to-Case sync PI-04 performs —
    VIR admission (IN_PROGRESS) and PGDR (WAITING_FOR_USER/RESOLVED) all
    share the identical class of defect PI-04-VF-01 identified, so all
    three are fixed with this one function, not three parallel copies.
    Also the ONLY place this logic lives — both the normal flow and
    `reconcile_case_orchestration` call this exact function, so retrying
    reconciliation can never drift from the original logic."""
    try:
        with session_scope() as session:
            if execution_id is not None:
                case = session.get(Case, case_id)
                if case is not None:
                    case.current_execution_id = execution_id
            transition_case_status(
                session, case_id=case_id, new_status=target_status, authority=authority,
                idempotency_key=f"case-transition:{case_id}:{target_status}:{execution_id}",
            )
            session.commit()
        return None
    except Exception:  # noqa: BLE001 — the entire point of this repair: never let this propagate raw
        # Fixed text, never str(exc): it is copied into API answers and may carry SQL, parameters or the database host.
        return CaseOrchestrationTransitionError(
            case_id=case_id, pgdr_execution_id=execution_id, observed_pgdr_status=observed_status_label,
            intended_case_status=target_status, underlying_error=CASE_SYNC_UNDERLYING_ERROR,
        )


def _sync_case_with_pgdr_result(
    *, case_id: UUID, pgdr_execution_id: Optional[UUID], pgdr_outcome: str, authority: AuthorityContext,
) -> Optional[CaseOrchestrationTransitionError]:
    """Thin PGDR-outcome-specific wrapper around `_sync_case_with_execution`
    (the shared, honest-failure sync primitive) — derives the target Case
    status from a PGDR outcome and delegates. Returns `None` immediately
    for outcomes the Case doesn't track at all (AUTHORITY_REJECTION/
    CONFLICT/PGDR_TECHNICAL_FAILURE/CPL_PERSISTENCE_FAILURE — unchanged
    from the original candidate's own reasoning: these are adapter/
    authority-layer outcomes, not governed domain observations about the
    Case)."""
    if pgdr_outcome == PGDRSessionOutcome.BLOCKED:
        target_status = "WAITING_FOR_USER"
    elif pgdr_outcome == PGDRSessionOutcome.COMPLETED:
        target_status = "RESOLVED"
    else:
        return None

    return _sync_case_with_execution(
        case_id=case_id, execution_id=pgdr_execution_id, target_status=target_status, authority=authority,
        observed_status_label=pgdr_outcome,
    )


def reconcile_case_orchestration(
    *, case_id: UUID, pgdr_execution_id: UUID, authority: AuthorityContext,
) -> ReconciliationResult:
    """PI-04-VF-01 repair: safely retries Case synchronization after a
    `CASE_ORCHESTRATION_FAILURE`, using the ALREADY-PERSISTED PGDR
    `RunnerExecution` row as the sole source of truth — never re-invokes
    PGDR (`SessionController` is not even a parameter here), never
    fabricates an answer, never creates a new Case or a new execution
    (§10/§11/§12 of the repair instruction).

    Idempotent (§18): re-derives the target Case status from the
    execution's own *current* persisted status every time it is called,
    and delegates to the same `_sync_case_with_pgdr_result` the normal
    flow uses — `transition_case_status`'s own existing idempotency
    (same idempotency_key -> NO_CHANGE/replay, confirmed unchanged from
    B5) means calling this repeatedly after a successful reconciliation
    is a safe no-op, not a duplicate transition."""
    with session_scope() as session:
        execution = session.get(RunnerExecution, pgdr_execution_id)
        if execution is None or execution.case_id != case_id:
            return ReconciliationResult(
                outcome=ReconciliationOutcome.EXECUTION_NOT_FOUND, case_id=case_id,
                pgdr_execution_id=pgdr_execution_id,
                detail=f"no PGDR RunnerExecution {pgdr_execution_id} found under case {case_id}",
            )
        observed_status = execution.execution_status
        artifact = (
            session.query(RunnerArtifact)
            .filter(RunnerArtifact.execution_id == pgdr_execution_id)
            .order_by(desc(RunnerArtifact.created_at))
            .first()
        )
        artifact_id = artifact.artifact_id if artifact is not None else None

    if observed_status == "BLOCKED":
        pgdr_outcome = PGDRSessionOutcome.BLOCKED
    elif observed_status == "COMPLETED":
        pgdr_outcome = PGDRSessionOutcome.COMPLETED
    else:
        return ReconciliationResult(
            outcome=ReconciliationOutcome.NOTHING_TO_RECONCILE, case_id=case_id,
            pgdr_execution_id=pgdr_execution_id, pgdr_artifact_id=artifact_id, observed_pgdr_status=observed_status,
            detail=f"execution_status {observed_status!r} requires no Case-level write",
        )

    sync_error = _sync_case_with_pgdr_result(
        case_id=case_id, pgdr_execution_id=pgdr_execution_id, pgdr_outcome=pgdr_outcome, authority=authority,
    )
    if sync_error is not None:
        return ReconciliationResult(
            outcome=ReconciliationOutcome.CASE_ORCHESTRATION_FAILURE, case_id=case_id,
            pgdr_execution_id=pgdr_execution_id, pgdr_artifact_id=artifact_id, observed_pgdr_status=observed_status,
            detail=sync_error.underlying_error,
        )
    return ReconciliationResult(
        outcome=ReconciliationOutcome.RECONCILED, case_id=case_id, pgdr_execution_id=pgdr_execution_id,
        pgdr_artifact_id=artifact_id, observed_pgdr_status=observed_status,
    )


def _map_operation_outcome(outcome: str) -> str:
    """Maps app.cpl.identity.outcomes.OperationOutcome's real values
    (SUCCESS, NOT_FOUND, REJECTED, INVALID, CONFLICTING, ALREADY_EXISTS —
    confirmed by direct source read; this is NOT the same vocabulary as
    RunnerOutcome/CaseOutcome, which use AUTHORITY_REJECTION/CONFLICT)."""
    if outcome == OperationOutcome.NOT_FOUND:
        return RegistrationOutcome.NOT_FOUND
    if outcome == OperationOutcome.CONFLICTING:
        return RegistrationOutcome.CONFLICT
    return RegistrationOutcome.CPL_PERSISTENCE_FAILURE


def _map_case_outcome(outcome: str) -> str:
    if outcome == CaseOutcome.CONFLICT:
        return VIRRegistrationOutcome.CONFLICT
    return VIRRegistrationOutcome.CPL_PERSISTENCE_FAILURE
