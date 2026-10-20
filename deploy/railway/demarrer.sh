#!/usr/bin/env bash
# Point d'entrée du conteneur Railway. Lancé en root par le conteneur, il prépare seulement le volume (/data,
# racine détenue par root chez Railway, et ses sous-dossiers vir, medias, montage, sauvegardes, verrous ;
# 0700, propriété cpl-produit), puis abandonne
# tous ses privilèges (setpriv) avant de lancer scripts/lancer_montage.sh, qui devient le processus
# principal : SIGTERM de Railway → services arrêtés, code 0 ; service tombé → code 1.
#   CPL_MAINTENANCE=1  ne lance pas le montage (restauration, opérations à froid) : attente sans service,
#                      arrêt propre sur SIGTERM.
set -euo pipefail
umask 077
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
exec bash "$PREFIX/src/pi/scripts/lancer_montage.sh"
