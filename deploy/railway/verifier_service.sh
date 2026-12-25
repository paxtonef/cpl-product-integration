#!/usr/bin/env bash
# Vérification de réception du service en marche (railway ssh -- deploy/railway/taches.sh verifier), en
# LECTURE SEULE : configuration du service (valeurs non secrètes seulement ; d'un secret, seule sa présence),
# volume, composition installée, migrations, santé de PI, VIR et PGDR sur la boucle locale, mode du fournisseur
# VIR, versions majeures PostgreSQL (K8 : serveur, pg_dump, pg_restore). Ne démarre, n'arrête ni ne modifie
# rien ; n'appelle aucun fournisseur (VIR /health seulement). N'est PAS appelé au démarrage : le lanceur garde son
# comportement (VIR_PROVIDER_MODE absente = simulated).
# Chaque ligne : OK ; BLOQUANT (ouverture publique impossible en l'état) ; ATTENTION (à examiner).
# Codes : 0 aucun BLOQUANT ; 1 au moins un BLOQUANT.
set -uo pipefail
umask 077
donnees="${CPL_DONNEES:-/data}"
n_bloquants=0
ok() { echo "OK        $*"; }
bloquant() { echo "BLOQUANT  $*"; n_bloquants=$((n_bloquants + 1)); }
attention() { echo "ATTENTION $*"; }
vrai() { case "$(printf '%s' "${1:-}" | tr '[:upper:]' '[:lower:]')" in 1|true|yes|on) return 0 ;; *) return 1 ;; esac; }

echo "== Configuration du service"
case "${VIR_PROVIDER_MODE:-}" in
  real) ok "VIR_PROVIDER_MODE=real" ;;
  "") bloquant "VIR_PROVIDER_MODE absente ou vide : le lanceur et VIR prennent « simulated »" ;;
  simulated) bloquant "VIR_PROVIDER_MODE=simulated : interdit en production (décision du propriétaire)" ;;
  *) bloquant "VIR_PROVIDER_MODE : valeur inattendue (« real » exigé ; VIR refuse de démarrer)" ;;
esac
[ "${PI_TLS_TERMINATION:-}" = proxy ] && ok "PI_TLS_TERMINATION=proxy" \
  || bloquant "PI_TLS_TERMINATION=proxy attendu (HTTPS terminé par Railway)"
case "${PI_PUBLIC_ORIGIN:-}" in
  https://*/*) bloquant "PI_PUBLIC_ORIGIN : origine seule attendue (https://hôte, sans chemin)" ;;
  https://?*) ok "PI_PUBLIC_ORIGIN=$PI_PUBLIC_ORIGIN" ;;
  *) bloquant "PI_PUBLIC_ORIGIN absente ou non https://" ;;
esac
case "${PORT:-}" in
  ''|*[!0-9]*) bloquant "PORT absent ou non numérique (injecté par Railway)" ;;
  *) ok "PORT=$PORT" ;;
esac
case "${DATABASE_URL:-}" in
  postgresql+psycopg2://*@*.railway.internal[:/]*) ok "DATABASE_URL : pilote psycopg2, hôte du réseau privé (*.railway.internal)" ;;
  postgresql+psycopg2://*) attention "DATABASE_URL : pilote psycopg2, mais hôte hors de *.railway.internal (base hors du réseau privé ?)" ;;
  "") bloquant "DATABASE_URL absente" ;;
  *) bloquant "DATABASE_URL : schéma postgresql+psycopg2:// attendu (psycopg n'est pas installé)" ;;
esac
for name in VIR_SERVICE_TOKEN VIR_DATA_ENCRYPTION_KEY PGDR_IDENTITY_HANDOFF_TOKEN PI_LOGIN_THROTTLE_SECRET; do
  [ -n "${!name:-}" ] && ok "$name présent (valeur non affichée)" || bloquant "$name absent"
done
throttle="${PI_LOGIN_THROTTLE_SECRET:-}"
[ -z "$throttle" ] || [ "${#throttle}" -ge 32 ] || bloquant "PI_LOGIN_THROTTLE_SECRET : 32 caractères au moins"
unset throttle
[ "${VIR_RETENTION_DAYS:-}" = 30 ] && ok "VIR_RETENTION_DAYS=30" \
  || bloquant "VIR_RETENTION_DAYS=30 attendu (décision du propriétaire du 2026-10-20)"
drain="${RAILWAY_DEPLOYMENT_DRAINING_SECONDS:-}"
case "$drain" in
  ''|*[!0-9]*) bloquant "RAILWAY_DEPLOYMENT_DRAINING_SECONDS absente : SIGKILL sans délai de grâce possible" ;;
  *) [ "$drain" -ge 15 ] && ok "RAILWAY_DEPLOYMENT_DRAINING_SECONDS=$drain" \
       || bloquant "RAILWAY_DEPLOYMENT_DRAINING_SECONDS=$drain : 15 au moins" ;;
esac
for name in PGDR_V1_TRI PGDR_V1_TRI_FAUX PGDR_V1_ESSAI_TRI PGDR_V1_DEV_TRIAL PI_DIALOGUE_HISTORIQUE \
            PI_TLS_CERT PI_TLS_KEY PI_TRUSTED_PROXIES; do
  [ -z "${!name:-}" ] || bloquant "$name posée : interdite en production"
done
[ "${PI_COOKIE_SECURE:-1}" != 0 ] || bloquant "PI_COOKIE_SECURE=0 : interdit en production"
[ "${CPL_MAINTENANCE:-}" != 1 ] || bloquant "CPL_MAINTENANCE=1 : maintenance, montage non lancé"
if [ "${VIR_PROVIDER_MODE:-}" = real ] && ! vrai "${VIR_REGCHECK_ENABLED:-}" && ! vrai "${VIR_VINCARIO_ENABLED:-}"; then
  attention "aucun adaptateur VIR réel activé (VIR_REGCHECK_ENABLED, VIR_VINCARIO_ENABLED) : identifications non résolues"
fi
[ -n "${PGDR_V1_MANIFEST:-}" ] || attention "PGDR_V1_MANIFEST absente : aucune notice, PGDR affiche « Notice indisponible »"

echo "== Volume et fichiers"
if command -v mountpoint >/dev/null; then
  mountpoint -q "$donnees" && ok "$donnees est un point de montage (volume)" \
    || bloquant "$donnees n'est pas un point de montage : données perdues au redéploiement"
else
  attention "$donnees : point de montage non vérifiable (commande mountpoint absente)"
fi
for d in "$(dirname "${VIR_DATABASE_PATH:-/nonexistent/x}")" "${PI05_MEDIA_STORAGE_DIR:-}" "${MONTAGE_DIR:-}" \
         "${SAUVEGARDES_DIR:-}" "$donnees/verrous"; do
  if [ -n "$d" ] && [ -d "$d" ] && [ -O "$d" ] && [ -n "$(find "$d" -maxdepth 0 -perm 700)" ]; then
    ok "$d : dossier 0700 du service"
  else
    bloquant "${d:-(dossier non configuré)} : absent, d'un autre propriétaire ou autre que 0700"
  fi
done
[ ! -e "${MONTAGE_DIR:-/nonexistent}/.env" ] || bloquant "MONTAGE_DIR contient un .env"
[ ! -e "${MONTAGE_DIR:-/nonexistent}/RESTAURATION_A_PURGER" ] \
  || bloquant "RESTAURATION_A_PURGER présent : restauration non terminée"
if [ -f "${PREFIX:-/nonexistent}/COMPOSITION.installee" ]; then
  ok "COMPOSITION.installee : $(grep -E '^(PI|VIR|PGDR|CPL)_COMMIT=' "$PREFIX/COMPOSITION.installee" | cut -c1-20 | tr '\n' ' ')"
else
  bloquant "COMPOSITION.installee absente (image non construite par deploy/installer.sh)"
fi

echo "== Base"
if (cd "${PREFIX:-/nonexistent}/src/cpl" 2>/dev/null && "$PREFIX/venv/bin/alembic" -c alembic.ini current 2>/dev/null) \
     | grep -q '(head)'; then
  ok "migrations CPL à la tête"
else
  bloquant "migrations CPL absentes ou en retard (taches.sh migrer)"
fi
if python - <<'PY' 2>/dev/null
from sqlalchemy import text
from app.db.engine import engine
with engine.connect() as conn:
    found = conn.execute(text("SELECT count(*) FROM information_schema.schemata WHERE schema_name = 'pi_auth'")).scalar()
raise SystemExit(0 if found else 1)
PY
then ok "schéma pi_auth présent"; else bloquant "schéma pi_auth absent ou base injoignable"; fi
# K8 (R1.7 automatique) : le contrôle de taches.sh sauvegarde et restaurer
if versions="$(bash "$(dirname "$0")/versions_postgresql.sh" 2>&1)"; then ok "$versions"; else bloquant "$versions"; fi

echo "== Santé (boucle locale)"
sante() { curl -fsS -m 5 "$1" 2>/dev/null; }
pi="$(sante "http://127.0.0.1:${PORT:-0}/health")"
[ "$pi" = '{"status":"ok"}' ] && ok "PI /health : ok" || bloquant "PI /health : pas de réponse ok sur le port PORT"
vir="$(sante "http://127.0.0.1:${VIR_PORT:-8001}/health")"
mode="$(printf '%s' "$vir" | python -c 'import json,sys
try: print(json.load(sys.stdin).get("provider_mode", ""))
except Exception: print("")' 2>/dev/null)"
case "$mode" in
  real) ok "VIR /health : provider_mode real" ;;
  "") bloquant "VIR /health : pas de réponse (127.0.0.1:${VIR_PORT:-8001})" ;;
  *) bloquant "VIR /health : provider_mode $mode (real exigé)" ;;
esac
sante "http://127.0.0.1:${PGDR_PORT:-8002}/health" >/dev/null && ok "PGDR /health : répond" \
  || bloquant "PGDR /health : pas de réponse (127.0.0.1:${PGDR_PORT:-8002})"

echo "== Conservation et sauvegardes"
if python -m product_integration.conservation.cli controle >/dev/null 2>&1; then
  ok "politique de conservation complète"
else
  bloquant "politique de conservation incomplète (durées PI_CONSERVATION_* : décision du propriétaire)"
fi
if [ -n "${SAUVEGARDE_EXTERNE_SCRIPT:-}" ] && [ -x "$SAUVEGARDE_EXTERNE_SCRIPT" ]; then
  ok "SAUVEGARDE_EXTERNE_SCRIPT exécutable (transfert non essayé ici : taches.sh sauvegarde)"
else
  bloquant "SAUVEGARDE_EXTERNE_SCRIPT absent ou non exécutable : aucune sauvegarde externe"
fi
# Sauvegarde planifiée (deploy/railway/sauvegarde_planifiee.py) : état de la dernière exécution, sans rien lancer.
etat_planif="${MONTAGE_DIR:-/nonexistent}/sauvegarde_planifiee.etat"
lire_planif() { sed -n "s/^$1=//p" "$etat_planif" 2>/dev/null | head -n 1; }
if [ "${SAUVEGARDE_PLANIFIEE:-}" != quotidienne ]; then
  attention "SAUVEGARDE_PLANIFIEE=quotidienne absente : aucune sauvegarde ne part sans déclenchement manuel"
elif [ ! -f "$etat_planif" ]; then
  attention "sauvegarde planifiée active, aucune exécution encore notée ($etat_planif absent)"
else
  p_jour="$(lire_planif jour)"; p_statut="$(lire_planif statut)"; p_nom="$(lire_planif sauvegarde)"
  p_fin="$(lire_planif fin)"
  p_age="$(python -c 'import datetime as d, sys
try:
    f = d.datetime.fromisoformat(sys.argv[1].replace("Z", "+00:00"))
    print(int((d.datetime.now(d.timezone.utc) - f).total_seconds() // 3600))
except ValueError:
    print("")' "$p_fin" 2>/dev/null)"
  if [ "$p_statut" = reussie ] && [ -n "$p_age" ] && [ "$p_age" -lt 26 ]; then
    ok "dernière sauvegarde planifiée réussie : ${p_nom:-?} (il y a ${p_age} h)"
  else
    attention "dernière sauvegarde planifiée : jour ${p_jour:-?}, statut ${p_statut:-?}${p_nom:+, $p_nom}${p_age:+, il y a $p_age h} (journal : sauvegarde_planifiee.log)"
  fi
  unset p_jour p_statut p_nom p_fin p_age
fi

if [ "$n_bloquants" -gt 0 ]; then
  echo "Résultat : $n_bloquants BLOQUANT(S) — ouverture publique impossible en l'état."
  exit 1
fi
echo "Résultat : aucun BLOQUANT (ceci ne vaut pas réception : voir docs/RECEPTION_RAILWAY.md)."
