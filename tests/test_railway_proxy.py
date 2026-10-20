"""Railway 1/2 — production behind a TLS-terminating proxy (PI_TLS_TERMINATION=proxy).

Railway terminates HTTPS at its edge and forwards plain HTTP to the PORT it injects. Until this mode, the
production launcher always served HTTPS itself and refused to start without a certificate. In proxy mode:
PI listens in HTTP on PI_PUBLIC_HOST and PORT, VIR and PGDR stay on the loopback, the session cookie stays
Secure, the Origin check uses PI_PUBLIC_ORIGIN (required, https) and never a forwarded header, and no
forwarded header (X-Forwarded-*, X-Real-IP) is believed: the client address is unknown, so login throttling
by address is off and only the per-login counter applies. The direct HTTPS mode is unchanged.

The real scripts/lancer_montage.sh, a FICTIVE notice, loopback only.
"""
from __future__ import annotations

import os
import signal
import subprocess
import time
import uuid

import httpx
import pytest
from sqlalchemy import text

from app.db.engine import SessionLocal
from product_integration.auth import accounts

from tests.test_3a_lancement_reel import REPO, Montage
from tests.test_cloture_arret_normal import FAILURE, _children, _output

ORIGIN = "https://produit.example"


def _launch(m: Montage, timeout: float = 60) -> subprocess.CompletedProcess:
    return subprocess.run(["bash", str(REPO / "scripts" / "lancer_montage.sh")], env=m.env, capture_output=True,
                          text=True, timeout=timeout)


def _proxy_env(m: Montage, **changes) -> None:
    for name in ("PI_TLS_CERT", "PI_TLS_KEY", "PI_PUBLIC_PORT"):
        m.env.pop(name, None)
    m.env.update({"PI_TLS_TERMINATION": "proxy", "PORT": str(m.port), "PI_PUBLIC_ORIGIN": ORIGIN})
    for name, value in changes.items():
        if value is None:
            m.env.pop(name, None)
        else:
            m.env[name] = value


def _start_proxy(m: Montage) -> None:
    m.base = f"http://127.0.0.1:{m.port}"
    m.start()


# -- the refusal this mode lifts, and the direct mode it keeps -------------------------------------------------

def test_without_a_certificate_the_direct_production_mode_still_refuses_to_start(tmp_path):
    m = Montage(tmp_path)
    for name in ("PI_TLS_CERT", "PI_TLS_KEY"):
        m.env.pop(name)
    r = _launch(m)
    assert r.returncode == 2 and "Variable manquante (mode production) : PI_TLS_CERT" in r.stderr


@pytest.mark.parametrize("changes, message", [
    ({"PI_TLS_TERMINATION": "edge"}, "PI_TLS_TERMINATION"),
    ({"PI_TLS_CERT": "/nonexistent/cert.pem"}, "PI_TLS_CERT"),
    ({"PI_PUBLIC_ORIGIN": None}, "PI_PUBLIC_ORIGIN"),
    ({"PI_PUBLIC_ORIGIN": "http://produit.example"}, "PI_PUBLIC_ORIGIN"),
    ({"PI_TRUSTED_PROXIES": "100.64.0.0/10"}, "PI_TRUSTED_PROXIES"),
    ({"PORT": None}, "PORT"),
    ({"PI_PUBLIC_HOST": None}, "PI_PUBLIC_HOST"),
    ({"PI_COOKIE_SECURE": "0"}, "PI_COOKIE_SECURE"),
])
def test_invalid_proxy_configurations_are_refused_before_anything_starts(tmp_path, changes, message):
    m = Montage(tmp_path)
    _proxy_env(m, **changes)
    r = _launch(m)
    assert r.returncode == 2 and message in r.stderr, r.stdout + r.stderr
    assert "Montage prêt" not in r.stdout


# -- proxy mode --------------------------------------------------------------------------------------------------

def test_proxy_mode_serves_http_on_port_with_secure_cookie_origin_check_and_internal_services(tmp_path):
    m = Montage(tmp_path)
    _proxy_env(m)
    _start_proxy(m)
    try:
        c = httpx.Client(base_url=m.base, timeout=30)
        r = c.get("/health")
        assert r.status_code == 200 and r.headers["Strict-Transport-Security"]
        with pytest.raises(httpx.HTTPError):                                    # no TLS in the container
            httpx.get(f"https://127.0.0.1:{m.port}/health", verify=False, timeout=5)
        for port in (m.env["VIR_PORT"], m.env["PGDR_PORT"]):                    # internal services: loopback only
            out = subprocess.run(["lsof", "-nP", f"-iTCP:{port}", "-sTCP:LISTEN"], capture_output=True,
                                 text=True).stdout
            assert "127.0.0.1:" in out and "*:" not in out
        login, password = f"proxy-{uuid.uuid4().hex[:8]}", "fictive-" + uuid.uuid4().hex
        accounts.create_account(login, password)
        # Origin: the configured public origin only; a forwarded host or scheme changes nothing.
        r = c.post("/api/auth/login", json={"login": login, "password": password},
                   headers={"Origin": "http://127.0.0.1", "X-Forwarded-Host": "127.0.0.1", "X-Forwarded-Proto": "http"})
        assert r.status_code == 403
        r = c.post("/api/auth/login", json={"login": login, "password": password}, headers={"Origin": ORIGIN})
        assert r.status_code == 200, r.text
        cookie = r.headers["set-cookie"]
        assert "Secure" in cookie and "HttpOnly" in cookie and "SameSite=strict" in cookie.replace("Strict", "strict")
        # CSRF: a write without the session's token is refused even with the right Origin.
        session = cookie.split(";", 1)[0]
        r = c.post("/api/auth/logout", headers={"Origin": ORIGIN, "Cookie": session})
        assert r.status_code == 403
    finally:
        m.stop()
    assert m.proc.returncode == 0, _output(m)


def test_forwarded_addresses_are_never_believed_so_address_throttling_is_off(tmp_path):
    m = Montage(tmp_path)
    _proxy_env(m)
    _start_proxy(m)
    try:
        c = httpx.Client(base_url=m.base, timeout=30, headers={"Origin": ORIGIN})
        login, password = f"proxy-{uuid.uuid4().hex[:8]}", "fictive-" + uuid.uuid4().hex
        accounts.create_account(login, password)
        # More failures than the per-(login, address) limit, each "from" another forged address: in direct
        # mode the same peer would be locked after 5; here no address is known, so only the per-login counter
        # (ACCOUNT_MAX_FAILURES) counts, and the forged headers have no effect at all.
        for i in range(accounts.MAX_FAILED_ATTEMPTS + 1):
            r = c.post("/api/auth/login", json={"login": login, "password": "wrong-" + str(i)},
                       headers={"X-Forwarded-For": f"203.0.113.{i}", "X-Real-IP": f"198.51.100.{i}"})
            assert r.status_code == 401
        assert c.post("/api/auth/login", json={"login": login, "password": password}).status_code == 200
        key = m.secret.encode()                                  # the assembly's own throttling secret
        places = [accounts._digest("origin", a, key) for a in
                  ["127.0.0.1", "unknown"] + [f"203.0.113.{i}" for i in range(9)] + [f"198.51.100.{i}" for i in range(9)]]
        with SessionLocal() as s:
            scopes = {row[0] for row in s.execute(text(
                "SELECT scope FROM pi_auth.login_throttle WHERE subject_hash = :h OR origin_hash = ANY(:p)"),
                {"h": accounts._digest("login", login, key), "p": places})}
        assert scopes == {"login"}                               # no address-based counter at all
    finally:
        m.stop()


def test_proxy_mode_requested_stop_is_clean_and_a_crash_is_a_failure(tmp_path):
    (tmp_path / "a").mkdir()
    (tmp_path / "b").mkdir()
    m = Montage(tmp_path / "a")
    _proxy_env(m)
    _start_proxy(m)
    children = _children(m)
    assert len(children) == 3
    os.kill(m.proc.pid, signal.SIGTERM)                      # Railway signals the container's main process
    started = time.monotonic()
    assert m.proc.wait(timeout=30) == 0, _output(m)
    assert time.monotonic() - started < 12 and FAILURE not in _output(m)
    time.sleep(0.5)
    for pid in children:
        assert subprocess.run(["kill", "-0", str(pid)], capture_output=True).returncode != 0, pid

    n = Montage(tmp_path / "b")
    _proxy_env(n)
    _start_proxy(n)
    os.kill(_children(n)[1], signal.SIGKILL)                 # PGDR crashes
    assert n.proc.wait(timeout=30) == 1 and FAILURE in _output(n)
