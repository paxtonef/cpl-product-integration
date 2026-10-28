"""Railway 3 — the read-only verifications of the infrastructure reception.

deploy/verifier_sauvegarde.sh checks a backup of deploy/sauvegarder.sh (manifest, checksums, archives readable)
before an external transfer and on a copy brought back before a restoration; it changes nothing. A backup is
restored on an isolated target (another database, other directories) and the result checked.
deploy/railway/verifier_service.sh is the reception check of a running service, here against the real
scripts/lancer_montage.sh in proxy mode on the loopback: the real VIR mode is required, a secret is never
printed, and the launcher keeps its behaviour (an absent mode still starts VIR simulated: reported, not fixed).
deploy/railway/demarrer.sh, the entry point of the production image, refuses to start unless VIR_PROVIDER_MODE is
exactly real (absent, empty, simulated or anything else: code 2, nothing started, nothing written under /data).
Given arguments (a pre-deploy command passed to it rather than replacing it), it runs only taches.sh <task>, with
taches.sh's code, without volume nor launcher; any other command is refused (code 2) and nothing is run.
K8: taches.sh sauvegarde and restaurer refuse (code 5) before any write, task lock included, unless the major
versions of the server, pg_dump and pg_restore actually run are equal; verifier_service.sh reports it BLOQUANT.

Fictitious data, temporary databases and directories only; the periods are test values, never approved.
"""
from __future__ import annotations

import base64
import hashlib
import io
import os
import shutil
import tarfile
from pathlib import Path

import pytest
from sqlalchemy.engine import make_url

from tests import conservation_support as cs
from tests.conftest import make_vin_request
from tests.test_3a_lancement_reel import Montage, free_port
from tests.test_conservation_sauvegardes import REPO, base_env, fresh_database, media, query, tree, vir_db
from tests.test_railway_proxy import _proxy_env, _start_proxy

VERIFY_BACKUP = ["bash", str(REPO / "deploy" / "verifier_sauvegarde.sh")]
VERIFY_SERVICE = ["bash", str(REPO / "deploy" / "railway" / "verifier_service.sh")]


def _backup(tmp: Path, env: dict) -> Path:
    r = cs.run(["bash", str(REPO / "deploy" / "sauvegarder.sh")], env)
    assert r.returncode == 0, r.stderr
    return Path(r.stdout.strip().split("Sauvegarde : ", 1)[1])


def _copy(source: Path, dest: Path) -> Path:
    shutil.copytree(source, dest)
    for p in [dest, *dest.iterdir()]:
        os.chmod(p, 0o700 if p.is_dir() else 0o600)
    return dest


def _resum(d: Path) -> None:
    lines = [f"{hashlib.sha256((d / n).read_bytes()).hexdigest()}  {n}" for n in ("postgresql.dump", "vir.db", "medias.tar")]
    (d / "SHA256SUMS").write_text("\n".join(lines) + "\n")


def test_a_fresh_backup_is_verified_without_change_and_each_alteration_is_refused(tmp_path):
    vir_db(tmp_path / "vir.db")
    media(tmp_path / "media")
    env = base_env(tmp_path)
    src = _backup(tmp_path, env)
    before = tree(src)
    r = cs.run(VERIFY_BACKUP, {**env, "SOURCE": str(src)})
    assert r.returncode == 0, r.stdout + r.stderr
    assert "Sauvegarde vérifiée" in r.stdout and "schémas cpl, automotive, pi_auth" in r.stdout
    assert "medias.tar lisible : 2 fichiers" in r.stdout and "SQLite intègre" in r.stdout
    assert os.environ["VIR_DATA_ENCRYPTION_KEY"] not in r.stdout + r.stderr
    assert tree(src) == before                                    # read-only

    altered = _copy(src, tmp_path / "alteree")
    with open(altered / "medias.tar", "ab") as fh:
        fh.write(b"\0")
    missing = _copy(src, tmp_path / "incomplete")
    (missing / "vir.db").unlink()
    extra = _copy(src, tmp_path / "en-trop")
    (extra / "cle.key").write_text("fictive")
    bad_dump = _copy(src, tmp_path / "dump-illisible")
    (bad_dump / "postgresql.dump").write_bytes(b"not a dump")
    _resum(bad_dump)
    unsafe = _copy(src, tmp_path / "medias-dangereux")
    with tarfile.open(unsafe / "medias.tar", "w") as tar:
        info = tarfile.TarInfo("../hors.png")
        info.size = 3
        tar.addfile(info, io.BytesIO(b"png"))
    _resum(unsafe)
    no_manifest = _copy(src, tmp_path / "sans-manifeste")
    (no_manifest / "MANIFESTE").unlink()
    for d, message in [(altered, "medias.tar altéré"), (missing, "manquants : vir.db"), (extra, "en trop : cle.key"),
                       (bad_dump, "illisible par pg_restore"), (unsafe, "entrées refusées"),
                       (no_manifest, "MANIFESTE absent")]:
        r = cs.run(VERIFY_BACKUP, {**env, "SOURCE": str(d)})
        assert r.returncode == 1 and message in r.stdout and "NON vérifiée" in r.stdout, (d.name, r.stdout + r.stderr)
    assert cs.run(VERIFY_BACKUP, {k: v for k, v in env.items() if k != "SOURCE"}).returncode == 2


def test_a_backup_brought_back_restores_on_an_isolated_target_and_the_result_is_checked(tmp_path):
    vir_db(tmp_path / "vir.db")
    media(tmp_path / "media")
    env = base_env(tmp_path)
    source_url = os.environ["DATABASE_URL"]
    counts = "SELECT (SELECT count(*) FROM cpl.cases), (SELECT count(*) FROM pi_auth.credentials)"
    source_before = query(source_url, counts)[0]
    src = _backup(tmp_path, env)
    # the external transfer is not tried: a copy outside the backup root stands for the copy brought back
    back = _copy(src, tmp_path / "rapatriee" / src.name)
    assert cs.run(VERIFY_BACKUP, {**env, "SOURCE": str(back)}).returncode == 0

    target = tmp_path / "cible"
    target.mkdir()
    target_url = fresh_database("pi_infra_cible")
    target_env = base_env(target, PREFIX=env["PREFIX"], DATABASE_URL=target_url, SOURCE=str(back),
                          VIR_RETENTION_DAYS=cs.TEST_DAYS, **cs.policy_env())
    r = cs.run(["bash", str(REPO / "deploy" / "restaurer.sh")], target_env)
    assert r.returncode == 0, r.stdout + r.stderr
    assert not (target / "montage" / "RESTAURATION_A_PURGER").exists()
    # result: schema at head, the same cases and accounts (cases kept without limit here), sessions revoked,
    # VIR storage checked by restaurer.sh, media byte for byte; the source is untouched
    assert query(target_url, "SELECT version_num FROM public.alembic_version")[0][0] == "031"
    assert query(target_url, counts)[0] == source_before
    assert query(target_url, "SELECT count(*) FROM pi_auth.web_sessions")[0][0] == 0
    assert cs.run([str(Path(env["PREFIX"]) / "venv" / "bin" / "vir"), "check-storage"],
                  target_env).returncode == 0
    assert tree(target / "media") == tree(tmp_path / "media")
    assert query(source_url, counts)[0] == source_before


def _service_env(m: Montage, root: Path, **changes) -> None:
    """The service variables of deploy/railway/variables.exemple, test values, and the volume layout of
    deploy/railway/demarrer.sh (directories 0700)."""
    prefix = cs.make_prefix(root)
    (prefix / "COMPOSITION.installee").write_text("PI_COMMIT=essai\nVIR_COMMIT=essai\nPGDR_COMMIT=essai\n"
                                                  "CPL_COMMIT=essai\n")
    external = root / "envoi_externe_fictif.sh"
    external.write_text("#!/bin/sh\nexit 0\n")
    external.chmod(0o700)
    for d in ("media", "montage", "sauvegardes", "verrous"):
        (root / d).mkdir(exist_ok=True)
    for d in (root, root / "media", root / "montage", root / "sauvegardes", root / "verrous"):
        d.chmod(0o700)
    _proxy_env(m, VIR_PROVIDER_MODE="real", PI_DIALOGUE_HISTORIQUE=None)
    m.env.update({"PREFIX": str(prefix), "CPL_DONNEES": str(root), "SAUVEGARDES_DIR": str(root / "sauvegardes"),
                  "VIR_RETENTION_DAYS": "30", "RAILWAY_DEPLOYMENT_DRAINING_SECONDS": "15",
                  "SAUVEGARDE_EXTERNE_SCRIPT": str(external), **cs.policy_env()})
    for name, value in changes.items():
        if value is None:
            m.env.pop(name, None)
        else:
            m.env[name] = value


def _secret_values(m: Montage) -> list[str]:
    return [m.env[n] for n in ("VIR_SERVICE_TOKEN", "VIR_DATA_ENCRYPTION_KEY", "PGDR_IDENTITY_HANDOFF_TOKEN",
                               "PI_LOGIN_THROTTLE_SECRET", "DATABASE_URL")]


def test_the_reception_check_passes_on_a_real_mode_service_and_prints_no_secret(tmp_path):
    m = Montage(tmp_path)
    _service_env(m, tmp_path)
    _start_proxy(m)
    try:
        r = cs.run(VERIFY_SERVICE, m.env, timeout=120)
    finally:
        m.stop()
    out = r.stdout + r.stderr
    assert r.returncode == 0, out
    assert "BLOQUANT  " not in r.stdout
    for line in ("OK        VIR_PROVIDER_MODE=real", "OK        VIR /health : provider_mode real",
                 "OK        PI /health : ok", "OK        PGDR /health : répond", "OK        migrations CPL à la tête",
                 "OK        schéma pi_auth présent", "OK        politique de conservation complète",
                 "OK        Versions majeures PostgreSQL égales (serveur 16, pg_dump 16, pg_restore 16)"):
        assert line in r.stdout, out
    # on the loopback of this test: no private-network host, and the volume is not a mount point here
    assert "ATTENTION DATABASE_URL" in r.stdout
    assert "aucun adaptateur VIR réel activé" in r.stdout
    for value in _secret_values(m):
        assert value not in out
    assert m.proc.returncode == 0


def test_the_reception_check_reports_the_silent_simulated_fallback_and_forbidden_settings(tmp_path):
    m = Montage(tmp_path)
    _service_env(m, tmp_path, VIR_PROVIDER_MODE=None, SAUVEGARDE_EXTERNE_SCRIPT=None,
                 PI_CONSERVATION_DOSSIERS_JOURS=None, RAILWAY_DEPLOYMENT_DRAINING_SECONDS=None)
    _start_proxy(m)                                    # the launcher still starts: VIR simulated (unchanged)
    try:
        assert "(simulated)" in (tmp_path / "montage.out").read_text()
        r = cs.run(VERIFY_SERVICE, {**m.env, "PI_DIALOGUE_HISTORIQUE": "1"}, timeout=120)
    finally:
        m.stop()
    out = r.stdout + r.stderr
    assert r.returncode == 1, out
    for line in ("BLOQUANT  VIR_PROVIDER_MODE absente ou vide", "BLOQUANT  VIR /health : provider_mode simulated",
                 "BLOQUANT  PI_DIALOGUE_HISTORIQUE posée", "BLOQUANT  politique de conservation incomplète",
                 "BLOQUANT  SAUVEGARDE_EXTERNE_SCRIPT absent", "BLOQUANT  RAILWAY_DEPLOYMENT_DRAINING_SECONDS absente"):
        assert line in r.stdout, out
    assert "ouverture publique impossible" in r.stdout
    for value in _secret_values(m):
        assert value not in out


def test_a_restoration_interrupted_before_the_data_is_never_finished_nor_reopened(tmp_path):
    vir_db(tmp_path / "vir.db")
    media(tmp_path / "media")
    env = base_env(tmp_path)
    src = _copy(_backup(tmp_path, env), tmp_path / "refusee")
    (src / "postgresql.dump").write_bytes(b"not a dump")          # checksums made to match: pg_restore refuses it
    _resum(src)
    target = tmp_path / "cible"
    target.mkdir()
    target_url = fresh_database("pi_infra_interrompue")
    target_env = base_env(target, PREFIX=env["PREFIX"], DATABASE_URL=target_url, SOURCE=str(src),
                          VIR_RETENTION_DAYS=cs.TEST_DAYS, **cs.policy_env())
    lock = target / "montage" / "RESTAURATION_A_PURGER"
    r = cs.run(["bash", str(REPO / "deploy" / "restaurer.sh")], target_env)
    assert r.returncode != 0 and lock.exists() and "donnees_restaurees=" not in lock.read_text(), r.stdout + r.stderr
    finish = cs.run(["bash", str(REPO / "deploy" / "finir_restauration.sh")], target_env)
    assert finish.returncode == 1 and "Relancer deploy/restaurer.sh" in finish.stderr and lock.exists()
    launch = cs.run(["bash", str(REPO / "scripts" / "lancer_montage.sh")],
                    {**target_env, "VIR_SERVICE_TOKEN": "fictive", "PGDR_IDENTITY_HANDOFF_TOKEN": "fictive",
                     "PI_LOGIN_THROTTLE_SECRET": "fictive-throttle-" + "x" * 32}, timeout=30)
    assert launch.returncode == 2 and "démarrage refusé" in launch.stderr


async def _restore_with_another_vir_key(tmp_path, vir_client, vir_isolated_store):
    """A backup whose VIR store holds one encrypted row, restored on an isolated target with another
    VIR_DATA_ENCRYPTION_KEY; the assertions on this first attempt belong to each test."""
    await vir_client.resolve(make_vin_request())                 # one encrypted row in the VIR store
    media(tmp_path / "media")
    env = base_env(tmp_path, VIR_DATABASE_PATH=vir_isolated_store.database_path)
    src = _backup(tmp_path, env)
    target = tmp_path / "cible"
    target.mkdir()
    other_key = base64.urlsafe_b64encode(os.urandom(32)).decode()
    target_env = base_env(target, PREFIX=env["PREFIX"], DATABASE_URL=fresh_database("pi_infra_autre_cle"),
                          SOURCE=str(src), VIR_RETENTION_DAYS=cs.TEST_DAYS, VIR_DATA_ENCRYPTION_KEY=other_key,
                          **cs.policy_env())
    r = cs.run(["bash", str(REPO / "deploy" / "restaurer.sh")], target_env)
    return r, target_env, target / "montage" / "RESTAURATION_A_PURGER", other_key


async def test_a_restoration_with_another_vir_key_stops_with_an_explicit_message_and_no_key(tmp_path, vir_client,
                                                                                            vir_isolated_store):
    r, _, lock, other_key = await _restore_with_another_vir_key(tmp_path, vir_client, vir_isolated_store)
    out = r.stdout + r.stderr
    assert r.returncode == 1 and "VIR_DATA_ENCRYPTION_KEY différente" in r.stderr and lock.exists(), out
    assert other_key not in out and os.environ["VIR_DATA_ENCRYPTION_KEY"] not in out


async def test_a_restoration_stopped_by_another_vir_key_cannot_be_finished(tmp_path, vir_client, vir_isolated_store):
    r, target_env, lock, _ = await _restore_with_another_vir_key(tmp_path, vir_client, vir_isolated_store)
    assert r.returncode != 0 and lock.exists(), r.stdout + r.stderr
    assert cs.run(["bash", str(REPO / "deploy" / "finir_restauration.sh")], target_env).returncode == 1


async def test_a_restoration_stopped_by_another_vir_key_succeeds_again_with_the_same_key(tmp_path, vir_client,
                                                                                         vir_isolated_store):
    # the whole scenario, with no assertion on the stop message nor on the refused finish
    r, target_env, lock, other_key = await _restore_with_another_vir_key(tmp_path, vir_client, vir_isolated_store)
    out = r.stdout + r.stderr
    assert r.returncode != 0 and lock.exists(), out
    assert other_key not in out and os.environ["VIR_DATA_ENCRYPTION_KEY"] not in out
    cs.run(["bash", str(REPO / "deploy" / "finir_restauration.sh")], target_env)
    # the same key restores it (the key is never in the backup: it must be kept apart for any restoration)
    same = cs.run(["bash", str(REPO / "deploy" / "restaurer.sh")],
                  {**target_env, "VIR_DATA_ENCRYPTION_KEY": os.environ["VIR_DATA_ENCRYPTION_KEY"]})
    assert same.returncode == 0 and not lock.exists(), same.stdout + same.stderr


def test_the_pre_deploy_migration_needs_no_volume_and_can_run_twice(tmp_path):
    # Railway runs the pre-deploy command (taches.sh migrer) in a separate container where the service volume
    # is not mounted: every /data path of the image points at a directory that does not exist, and must not
    # be created; the database alone is migrated to the head, and a second run changes nothing
    absent = tmp_path / "data"
    prefix = cs.make_prefix(tmp_path)
    (prefix / "src" / "pi").symlink_to(REPO)
    url = fresh_database("pi_infra_pre_deploiement")
    env = {k: v for k, v in os.environ.items() if not k.startswith("PI_CONSERVATION_")}
    env.update({"PREFIX": str(prefix), "DATABASE_URL": url, "CPL_DONNEES": str(absent),
                "MONTAGE_DIR": str(absent / "montage"), "VIR_DATABASE_PATH": str(absent / "vir" / "vir.db"),
                "PI05_MEDIA_STORAGE_DIR": str(absent / "medias"), "SAUVEGARDES_DIR": str(absent / "sauvegardes")})
    versions = ("SELECT (SELECT version_num FROM public.alembic_version), "
                "(SELECT max(version) FROM pi_auth.schema_version), (SELECT count(*) FROM pi_auth.schema_version)")
    for run in (1, 2):
        r = cs.run(["bash", str(REPO / "deploy" / "railway" / "taches.sh"), "migrer"], env)
        assert r.returncode == 0, r.stdout + r.stderr
        assert r.stdout.strip().splitlines()[-1].startswith("031 (head)"), r.stdout
        assert not absent.exists()
        if run == 1:
            after_first = query(url, versions)[0]
            assert after_first[:2] == ("031", 4)
    assert query(url, versions)[0] == after_first


START = REPO / "deploy" / "railway" / "demarrer.sh"


def _entry_env(tmp: Path, mode: str | None) -> tuple[dict, Path, Path]:
    """The image entry point outside a container: a $PREFIX whose launcher is a neutral double (it only
    records that it was started), every /data path under a directory that does not exist, fictitious secrets."""
    launcher = tmp / "prefix" / "src" / "pi" / "scripts" / "lancer_montage.sh"
    launcher.parent.mkdir(parents=True)
    started = tmp / "lanceur_demarre"
    launcher.write_text(f'#!/bin/sh\necho "double du lanceur : $VIR_PROVIDER_MODE" > "{started}"\n'
                        'echo "Montage prêt (double)"\n')
    absent = tmp / "data"
    env = {k: v for k, v in os.environ.items() if k != "VIR_PROVIDER_MODE"}
    env.update({"PREFIX": str(tmp / "prefix"), "CPL_DONNEES": str(absent), "MONTAGE_DIR": str(absent / "montage"),
                "VIR_DATABASE_PATH": str(absent / "vir" / "vir.db"), "PI05_MEDIA_STORAGE_DIR": str(absent / "medias"),
                "SAUVEGARDES_DIR": str(absent / "sauvegardes"), "VIR_SERVICE_TOKEN": "fictif-jeton-vir-k1",
                "PGDR_IDENTITY_HANDOFF_TOKEN": "fictif-jeton-pgdr-k1", "PI_LOGIN_THROTTLE_SECRET": "fictif-k1-" + "x" * 32})
    if mode is not None:
        env["VIR_PROVIDER_MODE"] = mode
    return env, started, absent


@pytest.mark.parametrize("mode, shown", [(None, "absente"), ("", "vide"), ("simulated", "« simulated »"),
                                         ("reel", "« reel »"), ("Real", "« Real »")],
                         ids=["absent", "empty", "simulated", "reel", "Real"])
def test_the_image_entry_point_refuses_to_start_unless_the_vir_mode_is_exactly_real(tmp_path, mode, shown):
    env, started, absent = _entry_env(tmp_path, mode)
    r = cs.run(["bash", str(START)], env, timeout=30)
    out = r.stdout + r.stderr
    assert r.returncode == 2, out
    assert f"Démarrage refusé : VIR_PROVIDER_MODE {shown} ; « real » exigé" in r.stderr, out
    assert not started.exists() and "Montage prêt" not in out    # no launcher, hence no VIR, PGDR nor PI
    assert not absent.exists()                                    # nothing written under /data
    for name in ("VIR_SERVICE_TOKEN", "PGDR_IDENTITY_HANDOFF_TOKEN", "PI_LOGIN_THROTTLE_SECRET", "DATABASE_URL"):
        assert env[name] not in out


def test_the_image_entry_point_goes_on_to_the_launcher_in_real_mode(tmp_path):
    env, started, _ = _entry_env(tmp_path, "real")
    r = cs.run(["bash", str(START)], env, timeout=30)
    assert r.returncode == 0, r.stdout + r.stderr
    assert started.read_text() == "double du lanceur : real\n" and "Montage prêt (double)" in r.stdout


def _pre_deploy_env(tmp: Path, url: str) -> tuple[dict, Path, Path]:
    """The pre-deploy container: the entry point with its arguments, deploy/ of this tree, the launcher a
    neutral double, no volume (every /data path points at a directory that does not exist)."""
    cs.make_prefix(tmp)
    env, started, absent = _entry_env(tmp, "real")
    (tmp / "prefix" / "src" / "pi" / "deploy").symlink_to(REPO / "deploy")
    env["DATABASE_URL"] = url
    env = {k: v for k, v in env.items() if not k.startswith("PI_CONSERVATION_")}
    return env, started, absent


_VERSIONS = ("SELECT (SELECT version_num FROM public.alembic_version), "
             "(SELECT max(version) FROM pi_auth.schema_version), (SELECT count(*) FROM pi_auth.schema_version)")


@pytest.mark.parametrize("command", ["installed", "taches.sh"])
def test_the_entry_point_runs_the_pre_deploy_migration_passed_as_its_arguments(tmp_path, command):
    # Railway may pass the pre-deploy command to the image entry point instead of replacing it: migrer runs,
    # its code is the entry point's, without a volume, without the launcher, and a second run changes nothing
    url = fresh_database("pi_infra_k12_arguments")
    env, started, absent = _pre_deploy_env(tmp_path, url)
    first = str(tmp_path / "prefix" / "src" / "pi" / "deploy" / "railway" / "taches.sh") if command == "installed" \
        else "taches.sh"
    for run in (1, 2):
        r = cs.run(["bash", str(START), first, "migrer"], env)
        out = r.stdout + r.stderr
        assert r.returncode == 0, out
        assert r.stdout.strip().splitlines()[-1].startswith("031 (head)"), out
        assert "pi_auth schema version 4" in out and "Montage prêt" not in out, out
        assert not started.exists() and not absent.exists()
        if run == 1:
            after_first = query(url, _VERSIONS)[0]
            assert after_first[:2] == ("031", 4)
    assert query(url, _VERSIONS)[0] == after_first


@pytest.mark.parametrize("args", [["sh", "-c", "touch {mark}; taches.sh migrer"],
                                  ["/bin/sh", "-c", "touch {mark}; {taches} migrer"],
                                  ["bash", "{taches}", "migrer"], ["migrer"], ["touch", "{mark}"],
                                  ["deploy/railway/taches.sh", "migrer"], ["taches.sh;touch {mark}", "migrer"]],
                         ids=["sh-c", "bin-sh-c", "bash", "task-alone", "other-command", "relative-path", "joined"])
def test_the_entry_point_refuses_any_other_command_and_runs_nothing(tmp_path, args):
    url = fresh_database("pi_infra_k12_refus")
    env, started, absent = _pre_deploy_env(tmp_path, url)
    mark = tmp_path / "commande_executee"
    taches = tmp_path / "prefix" / "src" / "pi" / "deploy" / "railway" / "taches.sh"
    r = cs.run(["bash", str(START), *[a.format(mark=mark, taches=taches) for a in args]], env, timeout=30)
    out = r.stdout + r.stderr
    assert r.returncode == 2 and "Commande refusée par le point d'entrée" in r.stderr, out
    assert not mark.exists() and not started.exists() and not absent.exists()
    assert query(url, "SELECT to_regclass('public.alembic_version')")[0][0] is None        # nothing migrated
    assert env["VIR_SERVICE_TOKEN"] not in out


@pytest.mark.parametrize("command", ["installed", "taches.sh"])
def test_a_failed_pre_deploy_migration_fails_the_entry_point(tmp_path, command):
    unreachable = make_url(os.environ["DATABASE_URL"]).set(port=free_port()).render_as_string(hide_password=False)
    env, started, absent = _pre_deploy_env(tmp_path, unreachable)
    first = str(tmp_path / "prefix" / "src" / "pi" / "deploy" / "railway" / "taches.sh") if command == "installed" \
        else "taches.sh"
    r = cs.run(["bash", str(START), first, "migrer"], env, timeout=120)
    out = r.stdout + r.stderr
    assert r.returncode != 0 and "031 (head)" not in out, out
    assert not started.exists() and not absent.exists()


# K8, automatic check (deploy/railway/versions_postgresql.sh): the major versions of the server actually connected
# and of the pg_dump and pg_restore actually run must be equal, checked by taches.sh before any write of a backup
# or a restoration (the task lock included) and by verifier_service.sh as a BLOQUANT line. psql, pg_dump and
# pg_restore are doubles here (no server is asked): each one records its call and whether the task lock exists.
VERSIONS_CHECK = REPO / "deploy" / "railway" / "versions_postgresql.sh"
FAIL, ABSENT = "échec", "absent"
_PASSWORD = "fictif-mdp-k8b"


def _pg_doubles(bindir: Path, journal: Path, lock: Path, server: str, dump: str, restore: str) -> None:
    """psql answers show server_version with `server`, pg_dump and pg_restore answer --version with `dump` and
    `restore`; FAIL: code 2 and no answer; ABSENT: no such command in the PATH."""
    bindir.mkdir(parents=True, exist_ok=True)
    for name, answer in (("psql", server), ("pg_dump", dump), ("pg_restore", restore)):
        if answer == ABSENT:
            continue
        reply = "exit 2" if answer == FAIL else f"printf '%s\\n' '{answer}'"
        (bindir / name).write_text(f'#!/bin/sh\nfor a; do last="$a"; done\n'
                                   f'if [ -e "{lock}" ]; then v=oui; else v=non; fi\n'
                                   f'echo "{name}|$last|verrou=$v" >> "{journal}"\n{reply}\n')
    (bindir / "flock").write_text("#!/bin/sh\nexit 0\n")             # util-linux, absent from macOS
    for f in bindir.iterdir():
        f.chmod(0o755)
    (bindir / "bash").symlink_to(shutil.which("bash"))


def _tasks_env(tmp: Path, server: str, dump: str, restore: str, doubles: bool = False) -> tuple[dict, Path, Path]:
    """taches.sh outside a container: a volume with an earlier backup and a montage directory, the real deploy/
    (or, with doubles, sauvegarder.sh, restaurer.sh and verifier_sauvegarde.sh recording the lock state), a PATH
    holding only the doubles and the system tools, a fictitious database password."""
    data = tmp / "data"
    for d in ("verrous", "sauvegardes/pi-sauvegarde-ancienne", "montage", "medias", "vir"):
        (data / d).mkdir(parents=True)
    (data / "sauvegardes" / "pi-sauvegarde-ancienne" / "MANIFESTE").write_text("format=pi-sauvegarde-1\n")
    (data / "montage" / "etat").write_text("avant\n")
    journal, lock = tmp / "journal", data / "verrous" / "taches.lock"
    _pg_doubles(tmp / "bin", journal, lock, server, dump, restore)
    prefix = cs.make_prefix(tmp)
    deploy = prefix / "src" / "pi" / "deploy"
    if doubles:
        (deploy / "railway").mkdir(parents=True)
        for name in ("taches.sh", "versions_postgresql.sh"):
            (deploy / "railway" / name).symlink_to(REPO / "deploy" / "railway" / name)
        for name in ("sauvegarder", "restaurer"):
            (deploy / f"{name}.sh").write_text(f'if [ -e "{lock}" ]; then v=oui; else v=non; fi\n'
                                               f'echo "{name}|verrou=$v" >> "{journal}"\n'
                                               f'echo "Sauvegarde : {tmp}/double"\n')
        (deploy / "verifier_sauvegarde.sh").write_text("exit 0\n")
    else:
        deploy.parent.mkdir(parents=True, exist_ok=True)
        deploy.symlink_to(REPO / "deploy")
    source = tmp / "source"
    source.mkdir()
    (source / "SHA256SUMS").write_text("")
    env = {k: v for k, v in os.environ.items() if not k.startswith("PI_CONSERVATION_")}
    env.update({"PATH": f"{tmp / 'bin'}:/usr/bin:/bin", "PREFIX": str(prefix), "CPL_DONNEES": str(data),
                "SAUVEGARDES_DIR": str(data / "sauvegardes"), "MONTAGE_DIR": str(data / "montage"),
                "VIR_DATABASE_PATH": str(data / "vir" / "vir.db"), "PI05_MEDIA_STORAGE_DIR": str(data / "medias"),
                "VIR_DATA_ENCRYPTION_KEY": "fictive-cle-k8b", "VIR_RETENTION_DAYS": "30", "SOURCE": str(source),
                "CPL_MAINTENANCE": "1",
                "DATABASE_URL": f"postgresql+psycopg2://essai:{_PASSWORD}@127.0.0.1:{free_port()}/essai"})
    env.pop("SAUVEGARDE_EXTERNE_SCRIPT", None)
    return env, journal, data


def _state(root: Path) -> dict[str, bytes | None]:
    return {str(p.relative_to(root)): p.read_bytes() if p.is_file() else None for p in sorted(root.rglob("*"))}


def _pg_dump(v: str) -> str:
    return f"pg_dump (PostgreSQL) {v} (Debian {v}-0+deb13u1)"


def _pg_restore(v: str) -> str:
    return f"pg_restore (PostgreSQL) {v} (Debian {v}-0+deb13u1)"


@pytest.mark.parametrize("server, tools", [("16.13", "16.13"), ("17.11 (Debian 17.11-1.pgdg13+1)", "17.11"),
                                           ("18.1", "18.1")], ids=["16", "17", "18"])
def test_the_version_check_passes_when_the_three_major_versions_are_equal(tmp_path, server, tools):
    env, journal, _ = _tasks_env(tmp_path, server, _pg_dump(tools), _pg_restore(tools))
    r = cs.run(["bash", str(VERSIONS_CHECK)], env)
    major = tools.split(".")[0]
    assert r.returncode == 0, r.stdout + r.stderr
    assert r.stdout == (f"Versions majeures PostgreSQL égales (serveur {major}, pg_dump {major}, pg_restore {major})"
                        " : règle K8 (docs/GUIDE_RAILWAY.md §11.2.1 ; R1.7 de docs/RECEPTION_RAILWAY.md) satisfaite.\n")
    assert journal.read_text().splitlines() == ["psql|show server_version|verrou=non", "pg_dump|--version|verrou=non",
                                                "pg_restore|--version|verrou=non"]


def test_the_version_check_fixes_no_expected_version():
    # equality only: the value comes from the client pinned in deploy/railway/Dockerfile
    assert "17" not in VERSIONS_CHECK.read_text()


_REFUSED = {
    "server-differs": ("16.13", _pg_dump("17.11"), _pg_restore("17.11"),
                       "différentes (serveur 16, pg_dump 17, pg_restore 17)"),
    "pg_dump-differs": ("17.11 (Debian 17.11-1.pgdg13+1)", _pg_dump("18.1"), _pg_restore("17.11"),
                        "différentes (serveur 17, pg_dump 18, pg_restore 17)"),
    "pg_restore-differs": ("17.11", _pg_dump("17.11"), _pg_restore("16.13"),
                           "différentes (serveur 17, pg_dump 17, pg_restore 16)"),
    "server-fails": (FAIL, _pg_dump("17.11"), _pg_restore("17.11"),
                     "non relevées (serveur non relevé, pg_dump 17, pg_restore 17)"),
    "server-unexpected": ("version inconnue", _pg_dump("17.11"), _pg_restore("17.11"),
                          "non relevées (serveur non relevé, pg_dump 17, pg_restore 17)"),
    "pg_dump-unexpected": ("17.11", "pg_dump 17.11", _pg_restore("17.11"),
                           "non relevées (serveur 17, pg_dump non relevé, pg_restore 17)"),
    "pg_restore-absent": ("17.11", _pg_dump("17.11"), ABSENT,
                          "non relevées (serveur 17, pg_dump 17, pg_restore non relevé)"),
}


@pytest.mark.parametrize("task", ["sauvegarde", "restaurer"])
@pytest.mark.parametrize("case", list(_REFUSED), ids=list(_REFUSED))
def test_a_backup_or_restoration_is_refused_before_any_write_when_the_versions_differ_or_are_unknown(tmp_path,
                                                                                                   task, case):
    server, dump, restore, shown = _REFUSED[case]
    env, journal, data = _tasks_env(tmp_path, server, dump, restore)
    before = _state(data)
    r = cs.run(["bash", str(REPO / "deploy" / "railway" / "taches.sh"), task], env)
    out = r.stdout + r.stderr
    assert r.returncode == 5, out
    assert f"Versions majeures PostgreSQL {shown} : règle K8" in r.stderr and "R1.7" in r.stderr, out
    assert "STOP : ni sauvegarde ni restauration" in r.stderr, out
    assert _PASSWORD not in out and env["VIR_DATA_ENCRYPTION_KEY"] not in out
    assert _state(data) == before                     # no backup file, no task lock, no restoration lock
    assert all(line.endswith("verrou=non") and line.split("|")[1] in ("show server_version", "--version")
               for line in journal.read_text().splitlines())     # only the three version queries were made


@pytest.mark.parametrize("task, last", [("sauvegarde", "sauvegarder|verrou=oui"),
                                        ("restaurer", "restaurer|verrou=oui")])
def test_each_backup_and_restoration_entry_point_checks_the_versions_before_its_first_write(tmp_path, task, last):
    env, journal, _ = _tasks_env(tmp_path, "17.11", _pg_dump("17.11"), _pg_restore("17.11"), doubles=True)
    r = cs.run(["bash", str(REPO / "deploy" / "railway" / "taches.sh"), task], env)
    assert r.returncode == (3 if task == "sauvegarde" else 0), r.stdout + r.stderr   # 3: no external transfer
    assert journal.read_text().splitlines() == ["psql|show server_version|verrou=non", "pg_dump|--version|verrou=non",
                                                "pg_restore|--version|verrou=non", last]


@pytest.mark.parametrize("server, dump, line", [
    ("16.13", _pg_dump("17.11"),
     "BLOQUANT  Versions majeures PostgreSQL différentes (serveur 16, pg_dump 17, pg_restore 17) : règle K8"),
    (FAIL, _pg_dump("17.11"),
     "BLOQUANT  Versions majeures PostgreSQL non relevées (serveur non relevé, pg_dump 17, pg_restore 17) : règle K8"),
    ("17.11", _pg_dump("17.11"),
     "OK        Versions majeures PostgreSQL égales (serveur 17, pg_dump 17, pg_restore 17) : règle K8"),
], ids=["differs", "unknown", "equal"])
def test_the_reception_check_blocks_on_unequal_or_unknown_postgresql_versions(tmp_path, server, dump, line):
    env, _, _ = _tasks_env(tmp_path, server, dump, _pg_restore("17.11"))
    env.update({"PATH": f"{tmp_path / 'bin'}:{os.environ['PATH']}", "PORT": str(free_port()),
                "VIR_PORT": str(free_port()), "PGDR_PORT": str(free_port())})
    r = cs.run(VERIFY_SERVICE, env, timeout=120)
    assert r.returncode == 1, r.stdout + r.stderr                 # other BLOQUANT lines: no service runs here
    assert line in r.stdout, r.stdout
    assert _PASSWORD not in r.stdout + r.stderr
