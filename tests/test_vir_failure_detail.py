"""A4 (frontend V1 closure): the `detail` PI returns after a VIR technical
failure is built from fixed texts chosen by the exception class, never from
str(exc) or repr(exc). The only value carried over is a VIR error code that
matches exactly ^VIR-ERR-[0-9]{3}$.

Every value is fictitious: reserved .invalid hosts, placeholder token, VIN
and plate made up for the test. No network: transports never open a socket.
"""
from __future__ import annotations

import logging
import uuid

import httpx
import pytest

from product_integration.api.deps import get_vir_client
from product_integration.cpl_registration import (
    VIRRegistrationOutcome, register_vir_execution, vir_failure_detail,
)
from product_integration.vir.client import VIRClient
from product_integration.vir.errors import (
    VIRClientError, VIRInvalidResponseError, VIRResolutionNotFoundError, VIRTechnicalFailureError,
    VIRTimeoutError, VIRTransportError,
)
from tests.conftest import make_vin_request
from tests.test_product_api import _register_vehicle, api_client, vir_isolated_store  # noqa: F401 (fixtures)

VIN = "FAUXVNZZZ00000044"                     # 17 characters, fictitious
PLATE = "ZZ-999-ZZ"
HOST = "vir-interne.test.invalid"
URL = f"https://{HOST}:8443/v1/vehicle-identities/resolve?vin={VIN}&plate={PLATE}&token=jeton-fictif-0001"
TOKEN = "jeton-fictif-0001"
SECRET = "secret-fictif-0002"
SENSITIVE = (VIN, PLATE, HOST, URL, TOKEN, SECRET, ":8443", "?vin=", "&plate=", "token=", "https://", "http://")
LOADED = f"connection to {URL} failed: certificate not valid for '{HOST}', token {TOKEN}, secret {SECRET}, VIN {VIN}, plate {PLATE}"


def _assert_clean(text: str) -> None:
    for value in SENSITIVE:
        assert value not in text, value


class TestVIRFailureDetail:

    @pytest.mark.parametrize("exc, expected", [
        (VIRTransportError(LOADED), "VIR technical failure: VIR could not be reached."),
        (VIRTimeoutError(LOADED), "VIR technical failure: VIR did not answer in time."),
        (VIRResolutionNotFoundError(LOADED), "VIR technical failure: VIR resolution not found."),
        (VIRInvalidResponseError(LOADED, status_code=502, body=LOADED), "VIR technical failure: VIR returned an invalid response."),
        (VIRTechnicalFailureError("VIR-ERR-012", LOADED, http_status=422, recoverable=False),
         "VIR technical failure: VIR returned error VIR-ERR-012."),
        (VIRClientError(LOADED), "VIR technical failure."),
    ])
    def test_fixed_text_per_class_never_the_exception_text(self, exc, expected):
        detail = vir_failure_detail(exc)
        assert detail == expected
        _assert_clean(detail)
        assert str(exc) not in detail and repr(exc) not in detail

    def test_unknown_subclass_gets_the_generic_text(self):
        class _Other(VIRClientError):
            pass
        assert vir_failure_detail(_Other(LOADED)) == "VIR technical failure."

    @pytest.mark.parametrize("code", [
        f"VIR-ERR-003 {URL}", "VIR-ERR-0031", "VIR-ERR-03", "VIR-ERR-003\n", " VIR-ERR-003", "vir-err-003",
        "VIR-ERR-STORAGE", "VIR-ERR-٠٠٣", VIN, "", None, 12,
    ])
    def test_vir_code_kept_only_on_exact_match(self, code):
        exc = VIRTechnicalFailureError(code, LOADED, http_status=500, recoverable=False)
        detail = vir_failure_detail(exc)
        assert detail == "VIR technical failure: VIR returned an error."
        _assert_clean(detail)

    async def test_register_vir_execution_returns_the_controlled_detail(
        self, cpl_case_context, full_authority, vir_isolated_store, caplog,  # noqa: F811
    ):
        def _fail(request):
            raise httpx.ConnectError(LOADED)
        caplog.set_level(logging.DEBUG)
        async with httpx.AsyncClient(transport=httpx.MockTransport(_fail), base_url=f"https://{HOST}:8443") as http_client:
            result = await register_vir_execution(
                vir_client=VIRClient(http_client), case_id=cpl_case_context["case_id"],
                asset_id=cpl_case_context["asset_id"], vir_request=make_vin_request(vin=VIN), authority=full_authority,
            )
        assert result.outcome == VIRRegistrationOutcome.VIR_TECHNICAL_FAILURE
        assert result.detail == "VIR technical failure: VIR could not be reached."
        _assert_clean(caplog.text)


async def _post_case(client, veh, **identity) -> httpx.Response:
    return await client.post("/cases", json={
        "contact_id": veh["contact_id"], "asset_id": veh["asset_id"], "request_id": f"a4-{uuid.uuid4().hex[:10]}",
        "registration_country_code": "FR", "consent": {"external_lookup_allowed": True},
        "case_idempotency_key": f"case-{uuid.uuid4().hex[:10]}", **identity,
    })


class TestPostCasesVIRFailureDetail:
    """The HTTP answer of POST /cases: 201, VIR_TECHNICAL_FAILURE, and no sensitive value anywhere in the body."""

    def _override(self, client, handler) -> None:
        async def _broken_vir_client():
            async with httpx.AsyncClient(transport=httpx.MockTransport(handler), base_url=f"https://{HOST}:8443") as c:
                yield VIRClient(c)
        client.app.dependency_overrides[get_vir_client] = _broken_vir_client

    @pytest.mark.parametrize("identity", [{"vin": VIN}, {"registration_number": PLATE}])
    async def test_transport_failure_with_url_host_token_and_identifiers(self, api_client, identity, caplog):  # noqa: F811
        def _fail(request):
            raise httpx.ConnectError(LOADED)
        self._override(api_client, _fail)
        caplog.set_level(logging.DEBUG)
        r = await _post_case(api_client, await _register_vehicle(api_client), **identity)
        assert r.status_code == 201, r.status_code
        body = r.json()
        assert body["outcome"] == VIRRegistrationOutcome.VIR_TECHNICAL_FAILURE
        assert body["detail"] == "VIR technical failure: VIR could not be reached."
        _assert_clean(r.text)
        _assert_clean(caplog.text)

    async def test_timeout(self, api_client):  # noqa: F811
        def _slow(request):
            raise httpx.ReadTimeout(LOADED)
        self._override(api_client, _slow)
        r = await _post_case(api_client, await _register_vehicle(api_client), vin=VIN)
        assert r.json()["detail"] == "VIR technical failure: VIR did not answer in time."
        _assert_clean(r.text)

    async def test_structured_vir_error_keeps_only_its_code(self, api_client):  # noqa: F811
        def _error(request):
            return httpx.Response(422, json={"error_code": "VIR-ERR-012", "message": LOADED, "recoverable": False})
        self._override(api_client, _error)
        r = await _post_case(api_client, await _register_vehicle(api_client), vin=VIN)
        assert r.json()["detail"] == "VIR technical failure: VIR returned error VIR-ERR-012."
        _assert_clean(r.text)

    async def test_structured_vir_error_with_a_non_conforming_code(self, api_client):  # noqa: F811
        def _error(request):
            return httpx.Response(500, json={"error_code": f"VIR-ERR-500 {URL}", "message": LOADED, "recoverable": False})
        self._override(api_client, _error)
        r = await _post_case(api_client, await _register_vehicle(api_client), vin=VIN)
        assert r.json()["detail"] == "VIR technical failure: VIR returned an error."
        _assert_clean(r.text)

    async def test_unparseable_error_body(self, api_client):  # noqa: F811
        def _error(request):
            return httpx.Response(503, text=LOADED)
        self._override(api_client, _error)
        r = await _post_case(api_client, await _register_vehicle(api_client), vin=VIN)
        assert r.json()["detail"] == "VIR technical failure: VIR returned an invalid response."
        _assert_clean(r.text)

    async def test_real_vir_refusal_still_a_technical_failure_with_its_code(self, api_client):  # noqa: F811
        # Real VIR (ASGI): a country it does not enable (VIR-ERR-012), unchanged functional behaviour.
        r = await _post_case(api_client, await _register_vehicle(api_client), vin=VIN, registration_country_code="DE")
        assert r.status_code == 201
        assert r.json()["outcome"] == VIRRegistrationOutcome.VIR_TECHNICAL_FAILURE
        assert r.json()["detail"] == "VIR technical failure: VIR returned error VIR-ERR-012."
