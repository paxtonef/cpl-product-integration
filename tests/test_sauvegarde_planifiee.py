"""Daily automatic backup (deploy/railway/sauvegarde_planifiee.py, launched by deploy/railway/demarrer.sh).

The scheduler runs exactly `taches.sh sauvegarde` (the real one, with its K8 check and its task lock) once a day at a
fixed UTC hour; it writes the day's state on the volume before the run, so a restart the same day never starts a
second backup, and an interrupted run is resumed once. It never runs while the task lock is held, in maintenance or
after an unfinished restoration. It writes one journal line per run, without any secret, and a state file. The entry
point starts it detached from the montage, and a scheduler that fails or is refused never stops the montage.

Here deploy/sauvegarder.sh, deploy/verifier_sauvegarde.sh and the external transfer are doubles that record whether the
task lock is held; psql, pg_dump and pg_restore are doubles (equal major versions); flock is a portable double with the
same semantics as util-linux's (flock(2) on the inherited descriptor). Fictitious values only.
"""
from __future__ import annotations

import fcntl
import os
import re
import subprocess
import sys
import time
from pathlib import Path

from tests import conservation_support as cs
from tests.test_conservation_sauvegardes import REPO
from tests.test_railway_infra import START, _entry_env, _pg_doubles, _pg_dump, _pg_restore

SCHEDULER = REPO / "deploy" / "railway" / "sauvegarde_planifiee.py"
SECRET = "fictif-secret-scw-planif-0123456789"
NAME = re.compile(r"pi-sauvegarde-\d{8}T\d{6}Z")
LINE = re.compile(r"sauvegarde planifiée \| début \S+ \| fin \S+ \| résultat [^|]+ \| sauvegarde \S+ \| taille [^|]+"
                  r" \| volume libre [^|]+")

_FLOCK = """#!/bin/sh
# flock -n <fd> : same semantics as util-linux (flock(2) on the inherited open file description)
exec "{py}" -c 'import fcntl, sys
try:
    fcntl.flock(int(sys.argv[1]), fcntl.LOCK_EX | fcntl.LOCK_NB)
except BlockingIOError:
    sys.exit(1)' "$2"
"""
_LOCK_STATE = ('"{py}" -c \'import fcntl, sys\ntry:\n    fh = open(sys.argv[1], "a")\n'
               '    fcntl.flock(fh, fcntl.LOCK_EX | fcntl.LOCK_NB)\n    print("libre")\n'
               'except BlockingIOError:\n    print("tenu")\' "{lock}"')


def _env(tmp: Path) -> tuple[dict, Path, Path]:
    data = tmp / "data"
    for d in ("verrous", "sauvegardes", "montage", "medias", "vir"):
        (data / d).mkdir(parents=True)
    calls, lock = tmp / "appels", data / "verrous" / "taches.lock"
    bindir = tmp / "bin"
    _pg_doubles(bindir, tmp / "versions", lock, "17.11", _pg_dump("17.11"), _pg_restore("17.11"))
    (bindir / "flock").write_text(_FLOCK.format(py=sys.executable))
    state = _LOCK_STATE.format(py=sys.executable, lock=lock)
    prefix = cs.make_prefix(tmp)
    deploy = prefix / "src" / "pi" / "deploy"
    (deploy / "railway").mkdir(parents=True)
    for name in ("taches.sh", "versions_postgresql.sh", "sauvegarde_planifiee.py"):
        (deploy / "railway" / name).symlink_to(REPO / "deploy" / "railway" / name)
    (deploy / "sauvegarder.sh").write_text(
        'set -e\nn="$SAUVEGARDES_DIR/pi-sauvegarde-$(date -u +%Y%m%dT%H%M%SZ)"\nmkdir "$n"\n'
        'printf "format=pi-sauvegarde-1\\n" > "$n/MANIFESTE"\nhead -c 1000 /dev/zero > "$n/postgresql.dump"\n'
        f'echo "sauvegarder|verrou=$({state})" >> "{calls}"\necho "Sauvegarde : $n"\n')
    (deploy / "verifier_sauvegarde.sh").write_text(f'echo "verifier|$SOURCE" >> "{calls}"\necho "Sauvegarde vérifiée"\n')
    external = tmp / "envoi.sh"
    external.write_text(f'#!/bin/sh\necho "envoi|$(basename "$1")|verrou=$({state})" >> "{calls}"\n'
                        f'echo "réponse du stockage : $SCW_SECRET_KEY"\n'
                        f'if [ -e "{tmp}/envoi_en_echec" ]; then echo "Copie externe NON vérifiée : coupure" >&2; exit 1; fi\n'
                        'echo "Copie externe chiffrée et vérifiée"\n')
    external.chmod(0o755)
    (bindir / "flock").chmod(0o755)
    env = {k: v for k, v in os.environ.items() if not k.startswith(("PI_CONSERVATION_", "SAUVEGARDE_"))}
    env.pop("CPL_MAINTENANCE", None)
    env.update({"PATH": f"{bindir}:/usr/bin:/bin", "PREFIX": str(prefix), "CPL_DONNEES": str(data),
                "SAUVEGARDES_DIR": str(data / "sauvegardes"), "MONTAGE_DIR": str(data / "montage"),
                "SAUVEGARDE_PLANIFIEE": "quotidienne", "SAUVEGARDE_EXTERNE_SCRIPT": str(external),
                "SCW_SECRET_KEY": SECRET, "DATABASE_URL": "postgresql+psycopg2://essai:mdp-fictif@127.0.0.1:1/essai"})
    return env, data, calls


def _tick(env: dict, at: str) -> subprocess.CompletedProcess:
    return cs.run([sys.executable, "-I", str(SCHEDULER), "--une-fois", "--maintenant", at], env, timeout=60)


def _state(data: Path) -> dict[str, str]:
    lines = (data / "montage" / "sauvegarde_planifiee.etat").read_text().splitlines()
    return dict(line.split("=", 1) for line in lines)


def _journal(data: Path) -> list[str]:
    path = data / "montage" / "sauvegarde_planifiee.log"
    return path.read_text().splitlines() if path.exists() else []


def _calls(calls: Path) -> list[str]:
    return calls.read_text().splitlines() if calls.exists() else []


def _no_secret(data: Path, *outputs: str) -> None:
    for text in (*outputs, *(p.read_text() for p in (data / "montage").iterdir() if p.is_file())):
        assert SECRET not in text and "mdp-fictif" not in text


def test_the_daily_backup_runs_the_real_task_once_after_its_hour_with_the_transfer_under_the_task_lock(tmp_path):
    env, data, calls = _env(tmp_path)
    r = _tick(env, "2026-12-26T02:59:00Z")
    assert r.returncode == 0 and "Décision : attente" in r.stdout, r.stdout + r.stderr
    assert not _calls(calls) and not _journal(data)

    r = _tick(env, "2026-12-26T03:00:20Z")
    assert r.returncode == 0 and "Décision : reussie" in r.stdout, r.stdout + r.stderr
    made = list((data / "sauvegardes").iterdir())
    assert len(made) == 1 and NAME.fullmatch(made[0].name)
    assert _calls(calls) == ["sauvegarder|verrou=tenu", f"verifier|{made[0]}", f"envoi|{made[0].name}|verrou=tenu"]
    state = _state(data)
    assert state["jour"] == "2026-12-26" and state["statut"] == "reussie" and state["code"] == "0"
    assert state["sauvegarde"] == made[0].name and state["debut"] == "2026-12-26T03:00:20Z"
    [line] = _journal(data)
    assert LINE.fullmatch(line), line
    assert "résultat RÉUSSIE" in line and f"sauvegarde {made[0].name}" in line and "taille 1023 o" in line
    assert line in r.stdout                                              # also in the Railway logs
    out = (data / "montage" / "sauvegarde_planifiee.derniere_sortie").read_text()
    assert "réponse du stockage : *****" in out and "Transfert externe terminé" in out
    assert oct((data / "montage" / "sauvegarde_planifiee.etat").stat().st_mode & 0o777) == "0o600"

    r = _tick(env, "2026-12-26T21:00:00Z")                               # same day: nothing more
    assert "Décision : faite" in r.stdout and len(_calls(calls)) == 3 and len(_journal(data)) == 1
    _no_secret(data, r.stdout, r.stderr)


def test_a_failed_transfer_is_recorded_once_and_not_retried_the_same_day(tmp_path):
    env, data, calls = _env(tmp_path)
    (tmp_path / "envoi_en_echec").touch()
    r = _tick(env, "2026-12-26T03:01:00Z")
    assert r.returncode == 0 and "Décision : echec" in r.stdout, r.stdout + r.stderr
    state = _state(data)
    assert state["statut"] == "echec" and state["code"] == "1" and NAME.fullmatch(state["sauvegarde"])
    [line] = _journal(data)
    assert LINE.fullmatch(line) and "résultat ÉCHEC (code 1)" in line and state["sauvegarde"] in line, line
    assert "Copie externe NON vérifiée" in (data / "montage" / "sauvegarde_planifiee.derniere_sortie").read_text()
    assert "Transfert externe terminé" not in (data / "montage" / "sauvegarde_planifiee.derniere_sortie").read_text()

    r = _tick(env, "2026-12-26T09:00:00Z")
    assert "Décision : faite" in r.stdout and len(_journal(data)) == 1
    assert [c.split("|")[0] for c in _calls(calls)] == ["sauvegarder", "verifier", "envoi"]

    (tmp_path / "envoi_en_echec").unlink()
    time.sleep(1.1)                                                      # distinct backup name
    r = _tick(env, "2026-12-27T03:00:05Z")                               # the next day runs again
    assert "Décision : reussie" in r.stdout and len(_journal(data)) == 2
    assert len(list((data / "sauvegardes").iterdir())) == 2             # nothing deleted
    _no_secret(data, r.stdout, r.stderr)


def test_a_held_task_lock_defers_the_backup_without_running_anything(tmp_path):
    env, data, calls = _env(tmp_path)
    with open(data / "verrous" / "taches.lock", "a") as held:            # a manual backup, purge or restoration
        fcntl.flock(held, fcntl.LOCK_EX | fcntl.LOCK_NB)
        r = _tick(env, "2026-12-26T03:00:00Z")
        assert r.returncode == 0 and "Décision : reportee" in r.stdout, r.stdout + r.stderr
        assert not _calls(calls) and not list((data / "sauvegardes").iterdir())
        state = _state(data)
        assert state["statut"] == "reportee" and state["essais"] == "0"
        assert state["essai_apres"] == "2026-12-26T03:05:00Z"
        [line] = _journal(data)
        assert "REPORTÉE (autre tâche en cours" in line
        r = _tick(env, "2026-12-26T03:02:00Z")                           # before the next try: waits
        assert "Décision : attente" in r.stdout and len(_journal(data)) == 1
    r = _tick(env, "2026-12-26T03:05:00Z")                               # lock released: runs
    assert "Décision : reussie" in r.stdout and _state(data)["essais"] == "1"
    assert [c.split("|")[0] for c in _calls(calls)] == ["sauvegarder", "verifier", "envoi"]


def test_a_second_scheduler_never_runs_beside_the_first(tmp_path):
    env, data, calls = _env(tmp_path)
    with open(data / "verrous" / "sauvegarde_planifiee.lock", "a") as held:
        fcntl.flock(held, fcntl.LOCK_EX | fcntl.LOCK_NB)
        r = _tick(env, "2026-12-26T03:00:00Z")
    assert r.returncode == 4 and "Un autre planificateur" in r.stderr
    assert not _calls(calls) and not (data / "montage" / "sauvegarde_planifiee.etat").exists()


def test_a_restart_the_same_day_neither_skips_nor_doubles_the_backup(tmp_path):
    env, data, calls = _env(tmp_path)
    etat = data / "montage" / "sauvegarde_planifiee.etat"
    # restarted at 15:00, the day's hour passed, yesterday's run only: catch-up now
    etat.write_text("jour=2026-12-25\nstatut=reussie\nessais=1\n")
    r = _tick(env, "2026-12-26T15:00:00Z")
    assert "Décision : reussie" in r.stdout and len(_calls(calls)) == 3
    # restarted again later that day: no second backup
    r = _tick(env, "2026-12-26T16:00:00Z")
    assert "Décision : faite" in r.stdout and len(_calls(calls)) == 3

    # interrupted during the run (state left en_cours): resumed once, never a third time, and only once the start-up
    # delay is over (nothing is written while it runs)
    etat.write_text("jour=2026-12-27\nstatut=en_cours\nessais=1\ndebut=2026-12-27T03:00:00Z\n")
    lines = len(_journal(data))
    r = cs.run([sys.executable, "-I", str(SCHEDULER), "--une-fois", "--maintenant", "2026-12-27T03:08:00Z",
                "--pendant-le-delai"], env, timeout=60)
    assert "Décision : attente" in r.stdout and len(_journal(data)) == lines and _state(data)["statut"] == "en_cours"
    time.sleep(1.1)
    r = _tick(env, "2026-12-27T03:10:00Z")
    assert "Décision : reussie" in r.stdout and _state(data)["essais"] == "2", r.stdout + r.stderr
    assert any("INTERROMPUE (reprise)" in line for line in _journal(data))
    etat.write_text("jour=2026-12-28\nstatut=en_cours\nessais=2\ndebut=2026-12-28T03:00:00Z\n")
    before = len(_calls(calls))
    r = _tick(env, "2026-12-28T03:20:00Z")
    assert "Décision : faite" in r.stdout and len(_calls(calls)) == before
    assert _state(data)["statut"] == "interrompue"
    assert "INTERROMPUE (aucune nouvelle reprise aujourd'hui)" in _journal(data)[-1]
    for line in _journal(data):
        assert LINE.fullmatch(line), line


def test_no_backup_starts_in_maintenance_nor_after_an_unfinished_restoration(tmp_path):
    env, data, calls = _env(tmp_path)
    r = _tick({**env, "CPL_MAINTENANCE": "1"}, "2026-12-26T03:00:00Z")
    assert "Décision : reportee" in r.stdout and not _calls(calls)
    assert _state(data)["raison"] == "maintenance" and "REPORTÉE (maintenance)" in _journal(data)[-1]
    r = _tick({**env, "CPL_MAINTENANCE": "1"}, "2026-12-26T03:06:00Z")  # same reason: no new journal line
    assert "Décision : reportee" in r.stdout and len(_journal(data)) == 1

    (data / "montage" / "RESTAURATION_A_PURGER").write_text("")
    r = _tick(env, "2026-12-26T03:12:00Z")
    assert "Décision : reportee" in r.stdout and not _calls(calls)
    assert "REPORTÉE (restauration inachevée)" in _journal(data)[-1]
    assert not list((data / "sauvegardes").iterdir())


def test_the_scheduler_refuses_an_unexpected_configuration(tmp_path):
    env, data, calls = _env(tmp_path)
    for change, shown in (({"SAUVEGARDE_PLANIFIEE": "oui"}, "SAUVEGARDE_PLANIFIEE=quotidienne attendue"),
                          ({"SAUVEGARDE_PLANIFIEE_HEURE": "3h"}, "« HH:MM »")):
        r = _tick({**env, **change}, "2026-12-26T03:00:00Z")
        assert r.returncode == 2 and shown in r.stderr
    assert not _calls(calls) and not _journal(data)


def _python_double(env: dict, tmp: Path, code: int) -> Path:
    mark = tmp / "planificateur_lance"
    bindir = Path(env["PREFIX"]) / "venv" / "bin"
    bindir.mkdir(parents=True, exist_ok=True)
    (bindir / "python").write_text(f'#!/bin/sh\necho "$*" > "{mark}"\nexit {code}\n')
    (bindir / "python").chmod(0o755)
    return mark


def _wait_for(path: Path) -> bool:
    for _ in range(50):
        if path.exists():
            return True
        time.sleep(0.1)
    return False


def test_the_entry_point_starts_the_scheduler_detached_and_the_montage_even_if_the_scheduler_fails(tmp_path):
    env, started, _ = _entry_env(tmp_path, "real")
    mark = _python_double(env, tmp_path, 1)
    r = cs.run(["bash", str(START)], {**env, "SAUVEGARDE_PLANIFIEE": "quotidienne"}, timeout=30)
    assert r.returncode == 0 and "Montage prêt (double)" in r.stdout, r.stdout + r.stderr
    assert started.exists() and _wait_for(mark)
    assert mark.read_text().split() == ["-I", str(Path(env["PREFIX"]) / "src" / "pi" / "deploy" / "railway"
                                                   / "sauvegarde_planifiee.py")]


def test_the_entry_point_starts_no_scheduler_when_absent_refused_or_in_maintenance(tmp_path):
    env, started, _ = _entry_env(tmp_path, "real")
    mark = _python_double(env, tmp_path, 0)
    r = cs.run(["bash", str(START)], env, timeout=30)
    assert r.returncode == 0 and "Sauvegarde planifiée : inactive" in r.stdout and started.exists()
    started.unlink()
    r = cs.run(["bash", str(START)], {**env, "SAUVEGARDE_PLANIFIEE": "oui"}, timeout=30)
    assert r.returncode == 0 and "Sauvegarde planifiée refusée" in r.stderr and started.exists()

    p = subprocess.Popen(["bash", str(START)], env={**env, "SAUVEGARDE_PLANIFIEE": "quotidienne",
                                                    "CPL_MAINTENANCE": "1"},
                         stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    time.sleep(1.5)
    p.terminate()
    out, _ = p.communicate(timeout=10)
    assert "Maintenance (CPL_MAINTENANCE=1)" in out
    time.sleep(0.5)
    assert not mark.exists()
