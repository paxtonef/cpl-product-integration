"""deploy/railway/sauvegarde_externe.py (SAUVEGARDE_EXTERNE_SCRIPT): encryption before sending, copy to an S3 store,
full read-back. The store is a double on the loopback (no provider is called, no TLS); keys and data are fictitious.
"""
from __future__ import annotations

import base64
import hashlib
import importlib.util
import os
import subprocess
from http.client import HTTPConnection
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

import pytest

SCRIPT = Path(__file__).resolve().parents[1] / "deploy" / "railway" / "sauvegarde_externe.py"
NAME = "pi-sauvegarde-20260101T000000Z"
FILES = {"MANIFESTE": b"format=pi-sauvegarde-1\n", "SHA256SUMS": b"fictif\n", "postgresql.dump": b"PGDMP" + b"p" * 300_000,
         "vir.db": b"SQLite fictif" * 1000, "medias.tar": b"m" * 10_240, "COMPOSITION.installee": b"PI_COMMIT=fictif\n"}
SECRET, ACCESS = "secret-fictif-0123456789", "ACCES-FICTIF"


def _load():
    spec = importlib.util.spec_from_file_location("sauvegarde_externe", SCRIPT)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    module.PAUSE = 0
    return module


@pytest.fixture(scope="module")
def keys(tmp_path_factory):
    d = tmp_path_factory.mktemp("cles")
    key, cert = d / "privee.pem", d / "certificat.pem"
    subprocess.run(["openssl", "ecparam", "-name", "prime256v1", "-genkey", "-noout", "-out", str(key)], check=True)
    subprocess.run(["openssl", "req", "-new", "-x509", "-key", str(key), "-subj", "/CN=fictif", "-days", "2",
                    "-out", str(cert)], check=True, capture_output=True)
    return key, cert


class Store:
    """S3 double: keeps the objects, records the requests; `cut` drops the connection of a PUT, `alter` changes what
    a GET of that object returns, `refuse` answers 403 to every request."""

    def __init__(self):
        self.objects, self.calls, self.cut, self.alter, self.refuse = {}, [], None, {}, False
        store = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *a):
                pass

            def _reply(self, code, body=b""):
                self.send_response(code)
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)

            def do_PUT(self):
                name = self.path.rsplit("/", 1)[1]
                store.calls.append(("PUT", self.path, dict(self.headers)))
                if store.refuse:
                    return self._reply(403, f"<Error><Code>AccessDenied</Code><Message>{ACCESS}</Message></Error>".encode())
                if store.cut and name.startswith(store.cut[0]) and store.cut[1] > 0:
                    store.cut[1] -= 1
                    self.rfile.read(10)
                    self.close_connection = True
                    return self.connection.close()
                body = self.rfile.read(int(self.headers["Content-Length"]))
                assert hashlib.sha256(body).hexdigest() == self.headers["x-amz-content-sha256"]
                store.objects[self.path] = body
                self._reply(200)

            def do_GET(self):
                store.calls.append(("GET", self.path, dict(self.headers)))
                body = store.objects[self.path]
                change = store.alter.get(self.path.rsplit("/", 1)[1])
                self._reply(200, change(body) if change else body)

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        Thread(target=self.server.serve_forever, daemon=True).start()


@pytest.fixture
def store():
    s = Store()
    yield s
    s.server.shutdown()
    s.server.server_close()


@pytest.fixture
def run(tmp_path, monkeypatch, capsys, keys, store):
    folder = tmp_path / NAME
    folder.mkdir()
    for name, content in FILES.items():
        (folder / name).write_bytes(content)
    module = _load()
    monkeypatch.setattr(module, "connecter", lambda host: HTTPConnection("127.0.0.1", store.server.server_port, timeout=5))
    for name, value in {"SCW_ACCESS_KEY": ACCESS, "SCW_SECRET_KEY": SECRET, "SAUVEGARDE_S3_SEAU": "seau-fictif",
                        "SAUVEGARDE_S3_REGION": "fr-par",
                        "SAUVEGARDE_CERTIFICAT": base64.b64encode(keys[1].read_bytes()).decode()}.items():
        monkeypatch.setenv(name, value)

    def _run(argument=folder):
        before = {p.name: p.read_bytes() for p in folder.iterdir()}
        code = module.main([str(argument)])
        out = capsys.readouterr()
        assert {p.name: p.read_bytes() for p in folder.iterdir()} == before     # the backup is never modified
        assert SECRET not in out.out + out.err and ACCESS not in out.out + out.err
        assert {c[0] for c in store.calls} <= {"PUT", "GET"}                    # never a remote deletion
        return code, out.out, out.err

    return _run


def test_the_whole_folder_is_encrypted_copied_and_verified_and_only_the_private_key_reads_it(run, store, keys, tmp_path):
    code, out, err = run()
    assert code == 0, err
    prefix = f"/sauvegardes/{NAME}/"
    assert set(store.objects) == {prefix + f"{n}.cms" for n in FILES} | {prefix + "EMPREINTES.sha256"}
    assert store.calls[-1][:2] == ("GET", prefix + "EMPREINTES.sha256")          # written and read back last
    summary = dict(reversed(l.split("  ")) for l in store.objects[prefix + "EMPREINTES.sha256"].decode().splitlines())
    for name, content in FILES.items():
        sent = store.objects[f"{prefix}{name}.cms"]
        assert content[:40] not in sent
        assert summary[f"{name}.cms"] == hashlib.sha256(sent).hexdigest()
        (tmp_path / "recu.cms").write_bytes(sent)
        r = subprocess.run(["openssl", "cms", "-decrypt", "-binary", "-inform", "DER", "-in", str(tmp_path / "recu.cms"),
                            "-inkey", str(keys[0])], capture_output=True)
        assert r.returncode == 0 and r.stdout == content
    assert "Copie externe chiffrée et vérifiée" in out
    assert not any(SECRET in str(headers) for _, _, headers in store.calls)


def test_an_interrupted_sending_is_retried_then_fails_without_the_final_summary(run, store):
    store.cut = ["postgresql.dump", 1]
    assert run()[0] == 0
    store.objects.clear()
    store.cut = ["postgresql.dump", 99]
    code, out, err = run()
    assert code == 1 and "postgresql.dump.cms : interrompu" in err and "NON vérifiée" in err
    assert not any(k.endswith("EMPREINTES.sha256") for k in store.objects)


@pytest.mark.parametrize("change, reason", [(lambda b: bytes([b[0] ^ 1]) + b[1:], "empreinte distante différente"),
                                            (lambda b: b[:-1], "taille distante")], ids=["checksum", "size"])
def test_a_remote_copy_that_differs_is_never_taken_for_a_backup(run, store, change, reason):
    store.alter = {"vir.db.cms": change}
    code, out, err = run()
    assert code == 1 and "vir.db.cms" in err and reason in err
    assert not any(k.endswith("EMPREINTES.sha256") for k in store.objects)


def test_a_refusal_of_the_store_shows_only_its_code(run, store):
    store.refuse = True
    code, _, err = run()
    assert code == 1 and "HTTP 403 AccessDenied" in err
    assert len(store.calls) == 1                                                # a refusal is not retried


@pytest.mark.parametrize("name", ["SCW_ACCESS_KEY", "SCW_SECRET_KEY", "SAUVEGARDE_S3_SEAU", "SAUVEGARDE_CERTIFICAT"])
def test_an_absent_variable_refuses_before_any_request(run, store, monkeypatch, name):
    monkeypatch.delenv(name)
    code, _, err = run()
    assert code == 2 and name in err and store.calls == []


def test_a_private_key_or_an_unexpected_folder_is_refused_before_any_request(run, store, monkeypatch, keys, tmp_path):
    assert run(tmp_path)[0] == 2
    (tmp_path / NAME / "MANIFESTE").rename(tmp_path / "ailleurs")
    assert run()[0] == 2
    (tmp_path / "ailleurs").rename(tmp_path / NAME / "MANIFESTE")
    monkeypatch.setenv("SAUVEGARDE_CERTIFICAT", base64.b64encode(keys[0].read_bytes()).decode())
    code, _, err = run()
    assert code == 2 and "PRIVÉE" in err and store.calls == []


def test_the_script_is_executable_as_the_tasks_call_it():
    assert os.access(SCRIPT, os.X_OK)
    r = subprocess.run([str(SCRIPT)], capture_output=True, text=True)
    assert r.returncode == 2 and "usage" in r.stderr
