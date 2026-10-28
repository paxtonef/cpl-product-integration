#!/usr/bin/env bash
# Contrôle d'intégrité d'une sauvegarde de deploy/sauvegarder.sh, en LECTURE SEULE, sans clé ni base :
# avant chaque transfert externe, puis sur toute copie rapatriée avant une restauration.
#   SOURCE=<dossier de sauvegarde> deploy/verifier_sauvegarde.sh
# Contrôles : MANIFESTE (format pi-sauvegarde-1 ; fichiers annoncés = fichiers présents) ; empreintes
# (SHA256SUMS, qui couvre postgresql.dump, vir.db et medias.tar) ; archive PostgreSQL lisible par pg_restore,
# avec les schémas cpl, automotive et pi_auth ; base VIR SQLite intègre (PRAGMA integrity_check ; ses lignes
# chiffrées ne sont pas déchiffrées ici : vir check-storage le fait à la restauration) ; archive des médias
# lisible, sans chemin absolu, « .. » ni entrée autre que fichier ou dossier.
# Aucun contenu n'est affiché (seulement des nombres et COMPOSITION.installee, qui ne porte que des commits).
# Codes : 0 sauvegarde vérifiée ; 1 défaut constaté ; 2 usage.
set -euo pipefail
umask 077
if [ -z "${SOURCE:-}" ]; then echo "Variable manquante : SOURCE" >&2; exit 2; fi
[ -d "$SOURCE" ] || { echo "SOURCE n'est pas un dossier" >&2; exit 2; }
command -v pg_restore >/dev/null || { echo "pg_restore introuvable" >&2; exit 2; }
py="${PREFIX:+$PREFIX/venv/bin/python}"
py="${py:-python3}"
exec "$py" - "$SOURCE" <<'PY'
import hashlib, sqlite3, subprocess, sys, tarfile
from pathlib import Path

src = Path(sys.argv[1])
defects = []


def defect(text):
    defects.append(text)
    print(f"DÉFAUT  {text}")


def ok(text):
    print(f"OK      {text}")


manifest = src / "MANIFESTE"
announced = []
if not manifest.is_file():
    defect("MANIFESTE absent : dossier non créé par deploy/sauvegarder.sh")
else:
    fields = dict(line.split("=", 1) for line in manifest.read_text().splitlines() if "=" in line)
    if fields.get("format") != "pi-sauvegarde-1":
        defect("MANIFESTE : format pi-sauvegarde-1 attendu")
    announced = fields.get("fichiers", "").split()
    present = sorted(p.name for p in src.iterdir() if p.name != "MANIFESTE")
    if sorted(announced) != present:
        missing = sorted(set(announced) - set(present))
        extra = sorted(set(present) - set(announced))
        defect(f"fichiers différents du MANIFESTE (manquants : {', '.join(missing) or 'aucun'} ; "
               f"en trop : {', '.join(extra) or 'aucun'})")
    else:
        ok(f"MANIFESTE pi-sauvegarde-1, créée le {fields.get('creee_le', '?')}, {len(present)} fichiers annoncés présents")

required = ["postgresql.dump", "vir.db", "medias.tar"]
sums = src / "SHA256SUMS"
if not sums.is_file():
    defect("SHA256SUMS absent")
else:
    expected = {}
    for line in sums.read_text().splitlines():
        digest, _, name = line.partition("  ")
        expected[name.strip()] = digest.strip()
    if sorted(expected) != sorted(required):
        defect("SHA256SUMS doit couvrir exactement postgresql.dump, vir.db et medias.tar")
    bad = []
    for name in required:
        path = src / name
        if not path.is_file():
            bad.append(f"{name} absent")
            continue
        h = hashlib.sha256()
        with open(path, "rb") as fh:
            for block in iter(lambda: fh.read(1 << 20), b""):
                h.update(block)
        if h.hexdigest() != expected.get(name):
            bad.append(f"{name} altéré")
    if bad:
        defect("empreintes : " + ", ".join(bad))
    else:
        ok("empreintes SHA256SUMS conformes (postgresql.dump, vir.db, medias.tar)")

dump = src / "postgresql.dump"
if dump.is_file():
    r = subprocess.run(["pg_restore", "--list", str(dump)], capture_output=True, text=True)
    if r.returncode != 0:
        defect("postgresql.dump illisible par pg_restore")
    else:
        schemas = {line.split(" SCHEMA - ", 1)[1].split()[0] for line in r.stdout.splitlines()
                   if not line.startswith(";") and " SCHEMA - " in line}
        entries = sum(1 for line in r.stdout.splitlines() if line and not line.startswith(";"))
        absent = [s for s in ("cpl", "automotive", "pi_auth") if s not in schemas]
        if absent:
            defect("postgresql.dump sans schéma " + ", ".join(absent))
        else:
            ok(f"postgresql.dump lisible par pg_restore : {entries} entrées, schémas cpl, automotive, pi_auth")

vir = src / "vir.db"
if vir.is_file():
    try:
        conn = sqlite3.connect(f"{vir.resolve().as_uri()}?mode=ro", uri=True)
        try:
            result = conn.execute("PRAGMA integrity_check").fetchone()[0]
            tables = conn.execute("SELECT count(*) FROM sqlite_master WHERE type = 'table'").fetchone()[0]
        finally:
            conn.close()
        if result != "ok" or not tables:
            defect("vir.db : base SQLite non intègre ou vide de tables")
        else:
            ok(f"vir.db : SQLite intègre, {tables} tables (déchiffrement vérifié à la restauration)")
    except sqlite3.Error:
        defect("vir.db : base SQLite illisible")

medias = src / "medias.tar"
if medias.is_file():
    try:
        with tarfile.open(medias) as tar:
            members = tar.getmembers()
        unsafe = [m for m in members if m.name.startswith("/") or ".." in Path(m.name).parts
                  or not (m.isfile() or m.isdir())]
        if unsafe:
            defect(f"medias.tar : {len(unsafe)} entrées refusées (chemin absolu, « .. » ou type non ordinaire)")
        else:
            ok(f"medias.tar lisible : {sum(1 for m in members if m.isfile())} fichiers")
    except (tarfile.TarError, OSError):
        defect("medias.tar illisible")

composition = src / "COMPOSITION.installee"
if composition.is_file():
    commits = [line for line in composition.read_text().splitlines() if "_COMMIT=" in line]
    ok("COMPOSITION.installee : " + " ".join(commits))
elif "COMPOSITION.installee" not in announced:
    print("NOTE    COMPOSITION.installee absente (sauvegarde faite hors d'une installation de deploy/installer.sh)")

if defects:
    print(f"Sauvegarde NON vérifiée : {len(defects)} défaut(s). Ne pas la restaurer ni la tenir pour une sauvegarde.")
    sys.exit(1)
print(f"Sauvegarde vérifiée : {src}")
PY
