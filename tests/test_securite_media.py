"""Security D3 — POST /media (photo upload into PI's own storage) is not served by the production entry.

Its only consumer is the legacy PGDR dialogue (start_diagnostic_route), so it lives on the legacy dialogue router:

  1. The production entry (api.production) never serves it, whatever PI_DIALOGUE_HISTORIQUE says (absent, empty,
     0, another value, even 1): a signed-in user's upload is answered like an unknown route and writes nothing
     (no file in the media storage, no media ownership row); an anonymous one too (not even a 401).
  2. An API assembly serves it only when the legacy dialogue is explicitly asked for (legacy_dialogue=True, or
     PI_DIALOGUE_HISTORIQUE=1 exactly); otherwise it is absent the same way.

Fictive accounts and a fictive 88-byte JPEG only.
"""
from __future__ import annotations

import os
from contextlib import asynccontextmanager
from pathlib import Path

import httpx
import pytest
from sqlalchemy import text

from app.db.engine import SessionLocal

from tests.auth_support import TINY_JPEG, log_in, new_account

LEGACY_ENV = "PI_DIALOGUE_HISTORIQUE"
NOT_LEGACY = [None, "", "0", "true"]          # anything but exactly "1" (None: absent)
UPLOAD = {"file": ("dashboard.jpg", TINY_JPEG, "image/jpeg")}


def _set_legacy_env(monkeypatch, value):
    if value is None:
        monkeypatch.delenv(LEGACY_ENV, raising=False)
    else:
        monkeypatch.setenv(LEGACY_ENV, value)


def _stored_files() -> int:
    storage = Path(os.environ["PI05_MEDIA_STORAGE_DIR"])
    return sum(1 for _ in storage.iterdir()) if storage.is_dir() else 0


def _owned_media(contact_id: str) -> int:
    with SessionLocal() as session:
        return session.execute(text("SELECT count(*) FROM pi_auth.media_ownership WHERE contact_id = :c"),
                               {"c": contact_id}).scalar_one()


def _production_app(tmp_path):
    from product_integration.api.production import create_production_app
    (tmp_path / "index.html").write_text("<!doctype html><title>app</title>")
    return create_production_app(frontend_dist=str(tmp_path))


@asynccontextmanager
async def _signed_in(application, base_url: str):
    """A client of `application` carrying a real session of a new fictive account, and that account's contact."""
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=application), base_url=base_url) as client:
        session = await log_in(client, *new_account("media"))
        yield client, session["contact_id"]


@pytest.mark.asyncio
@pytest.mark.parametrize("legacy_env", NOT_LEGACY + ["1"])
async def test_the_production_entry_never_serves_the_upload(monkeypatch, tmp_path, legacy_env):
    monkeypatch.delenv("PI_COOKIE_SECURE", raising=False)
    _set_legacy_env(monkeypatch, legacy_env)
    application = _production_app(tmp_path)
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=application), base_url="http://prod.test") as anon:
        r = await anon.post("/api/media", files=UPLOAD)
        assert r.status_code in (404, 405), r.text          # absent: not even an authentication refusal
    files_before = _stored_files()
    async with _signed_in(application, "http://prod.test/api") as (client, contact_id):
        assert (await client.get("/me")).status_code == 200   # the session itself is valid in production
        r = await client.post("/media", files=UPLOAD)
    assert r.status_code in (404, 405), r.text
    assert _stored_files() == files_before
    assert _owned_media(contact_id) == 0


@pytest.mark.asyncio
@pytest.mark.parametrize("legacy_env", NOT_LEGACY)
async def test_an_api_assembly_without_the_legacy_dialogue_does_not_serve_the_upload(monkeypatch, legacy_env):
    from product_integration.api.app import create_app
    _set_legacy_env(monkeypatch, legacy_env)
    files_before = _stored_files()
    async with _signed_in(create_app(), "http://api.test") as (client, contact_id):
        r = await client.post("/media", files=UPLOAD)
    assert r.status_code in (404, 405), r.text
    assert _stored_files() == files_before
    assert _owned_media(contact_id) == 0


@pytest.mark.asyncio
@pytest.mark.parametrize("how", ["argument", "environment"])
async def test_the_upload_is_served_only_when_the_legacy_dialogue_is_asked_for(monkeypatch, how):
    from product_integration.api.app import create_app
    if how == "argument":
        monkeypatch.delenv(LEGACY_ENV, raising=False)
        application = create_app(legacy_dialogue=True)
    else:
        monkeypatch.setenv(LEGACY_ENV, "1")
        application = create_app()
    async with _signed_in(application, "http://api.test") as (client, contact_id):
        r = await client.post("/media", files=UPLOAD)
    assert r.status_code == 201, r.text
    assert len(r.json()["media_id"]) == 32
    assert _owned_media(contact_id) == 1
