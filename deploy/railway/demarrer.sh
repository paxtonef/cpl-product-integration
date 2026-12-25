#!/usr/bin/env bash
# Point d'entrée du conteneur Railway. Lancé en root par le conteneur, il prépare seulement le volume (/data,
# racine détenue par root chez Railway, et ses sous-dossiers vir, medias, montage, sauvegardes, verrous ;
# 0700, propriété cpl-produit), puis abandonne
# tous ses privilèges (setpriv) avant de lancer scripts/lancer_montage.sh, qui devient le processus
# principal : SIGTERM de Railway → services arrêtés, code 0 ; service tombé → code 1.
#   VIR_PROVIDER_MODE  exactement « real », sinon démarrage refusé (code 2) avant toute action : ce point
#                      d'entrée est celui de la production ; le mode simulé reste aux essais locaux qui lancent
#                      scripts/lancer_montage.sh directement (hors de ce point d'entrée).
#   CPL_MAINTENANCE=1  ne lance pas le montage (restauration, opérations à froid) : attente sans service,
#                      arrêt propre sur SIGTERM ; ni la sauvegarde planifiée.
#   SAUVEGARDE_PLANIFIEE=quotidienne  lance aussi, détachée du montage, la sauvegarde automatique quotidienne
#                      (deploy/railway/sauvegarde_planifiee.py) ; absente : aucune.
# Avec des arguments (commande de pré-déploiement passée au point d'entrée au lieu de le remplacer) : seule
# « taches.sh <tâche> » ou « $PREFIX/src/pi/deploy/railway/taches.sh <tâche> » est acceptée et exécutée par
# deploy/railway/taches.sh, dont le code est rendu ; ni volume, ni montage, ni contrôle du mode. Toute autre
# commande est refusée (code 2) sans rien exécuter.
# Codes : 2 démarrage ou commande refusés ; sinon ceux du lanceur (0 arrêt demandé, 1 service tombé,
# 2 configuration) ou de taches.sh.
set -euo pipefail
umask 077
if [ "$#" -gt 0 ]; then
  taches="$PREFIX/src/pi/deploy/railway/taches.sh"
  case "$1" in
    taches.sh | "$taches") shift; exec "$taches" "$@" ;;
  esac
  echo "Commande refusée par le point d'entrée : seule « taches.sh <tâche> » ($taches <tâche>) est acceptée." \
       "Rien n'est exécuté, aucun service lancé." >&2
  exit 2
fi
if [ "${VIR_PROVIDER_MODE-}" != real ]; then
  if [ -z "${VIR_PROVIDER_MODE+x}" ]; then recu="absente"
  elif [ -z "$VIR_PROVIDER_MODE" ]; then recu="vide"
  else recu="« $VIR_PROVIDER_MODE »"; fi
  echo "Démarrage refusé : VIR_PROVIDER_MODE $recu ; « real » exigé en production (variable du service)." \
       "Aucun service lancé." >&2
  exit 2
fi
donnees="${CPL_DONNEES:-/data}"
if [ "$(id -u)" = 0 ]; then
  for d in "$donnees" "$(dirname "$VIR_DATABASE_PATH")" "$PI05_MEDIA_STORAGE_DIR" "$MONTAGE_DIR" "$SAUVEGARDES_DIR" \
           "$donnees/verrous"; do
    mkdir -p "$d"
    chown cpl-produit:cpl-produit "$d"
    chmod 700 "$d"
  done
  exec setpriv --reuid=cpl-produit --regid=cpl-produit --init-groups --inh-caps=-all -- "$0" "$@"
fi
if [ "${CPL_MAINTENANCE:-}" = 1 ]; then
  echo "Maintenance (CPL_MAINTENANCE=1) : montage non lancé ; opérations par deploy/railway/taches.sh."
  trap 'exit 0' INT TERM
  while :; do sleep 2 & wait $!; done
fi
# Sauvegarde automatique quotidienne (deploy/railway/sauvegarde_planifiee.py), seulement si
# SAUVEGARDE_PLANIFIEE=quotidienne : processus détaché du montage (setsid), qui n'en est ni le parent ni l'enfant
# suivi ; son échec, ou son absence, n'arrête ni ne retarde le montage.
planificateur="$PREFIX/src/pi/deploy/railway/sauvegarde_planifiee.py"
case "${SAUVEGARDE_PLANIFIEE-}" in
  "") echo "Sauvegarde planifiée : inactive (SAUVEGARDE_PLANIFIEE absente)." ;;
  quotidienne)
    if command -v setsid >/dev/null 2>&1; then
      setsid -f "$PREFIX/venv/bin/python" -I "$planificateur" </dev/null \
        || echo "Sauvegarde planifiée non lancée : le montage démarre sans elle." >&2
    else
      ( "$PREFIX/venv/bin/python" -I "$planificateur" </dev/null & ) \
        || echo "Sauvegarde planifiée non lancée : le montage démarre sans elle." >&2
    fi ;;
  *) echo "Sauvegarde planifiée refusée : SAUVEGARDE_PLANIFIEE inattendue (seule « quotidienne » est admise) ;" \
          "le montage démarre sans elle." >&2 ;;
esac
exec bash "$PREFIX/src/pi/scripts/lancer_montage.sh"
