#!/usr/bin/env bash
# Tâches d'exploitation dans le conteneur Railway (railway ssh -- deploy/railway/taches.sh <tâche>), sous
# l'utilisateur sans privilèges cpl-produit. Le volume n'étant attaché qu'au service applicatif, sauvegarde,
# purge, nettoyage et restauration s'exécutent ici, une à la fois (verrou $CPL_DONNEES/verrous/taches.lock).
#
#   migrer                    deploy/migrer.sh upgrade (base seule ; utilisable en commande de pré-déploiement)
#   controle                  contrôle de préparation de la conservation
#   purge [--executer]        deploy/purger.sh : simulation par défaut ; exécution refusée sans politique
#   nettoyage [--executer]    deploy/nettoyer_sauvegardes.sh : simulation par défaut
#   sauvegarde                deploy/sauvegarder.sh dans SAUVEGARDES_DIR (volume), puis transfert externe par
#                             SAUVEGARDE_EXTERNE_SCRIPT (exécutable fourni par l'exploitant, reçoit le dossier) ;
#                             sans lui : code 3, la copie sur le volume n'est PAS une sauvegarde externe
#   restaurer                 deploy/restaurer.sh (SOURCE=...) ; seulement en maintenance (CPL_MAINTENANCE=1)
#   finir-restauration        deploy/finir_restauration.sh, après correction (ex. politique définie) ; maintenance
#   verifier                  deploy/railway/verifier_service.sh : réception du service en marche (lecture seule)
#   verifier-sauvegarde       deploy/verifier_sauvegarde.sh (SOURCE=...) : intégrité d'une sauvegarde (lecture seule)
# La sauvegarde est vérifiée (deploy/verifier_sauvegarde.sh) avant tout transfert externe ; défaut : code 1,
# rien n'est transféré. Copie, vérification et transfert se font sous un même verrou : ni une autre sauvegarde
# (manuelle ou planifiée, deploy/railway/sauvegarde_planifiee.py), ni une purge, ni une restauration ne s'y mêlent.
# sauvegarde et restaurer : contrôle K8 d'abord (deploy/railway/versions_postgresql.sh : majeures du serveur, de
# pg_dump et de pg_restore égales), avant le verrou et toute écriture ; défaut : code 5, rien n'est fait.
# Codes : ceux de la commande appelée ; 3 transfert externe absent ; 4 autre tâche en cours ; 5 versions PostgreSQL
# différentes ou non relevées (K8).
set -euo pipefail
umask 077
if [ "$(id -u)" = 0 ]; then
  exec setpriv --reuid=cpl-produit --regid=cpl-produit --init-groups --inh-caps=-all -- "$0" "$@"
fi
deploy="$PREFIX/src/pi/deploy"
tache="${1:-}"
shift || true
verrou() {  # commande... : une seule tâche à la fois
  exec 9>"${CPL_DONNEES:-/data}/verrous/taches.lock"
  if ! flock -n 9; then echo "Une autre tâche est en cours : rien n'est fait." >&2; exit 4; fi
  "$@"
}
sauvegarde_complete() {  # copie, vérification et transfert externe, sous un même verrou
  local sortie dossier
  sortie="$(bash "$deploy/sauvegarder.sh")"
  echo "$sortie"
  dossier="$(printf '%s\n' "$sortie" | sed -n 's/^Sauvegarde : //p')"
  SOURCE="$dossier" bash "$deploy/verifier_sauvegarde.sh" || { echo "Sauvegarde non vérifiée : rien n'est transféré." >&2; exit 1; }
  if [ -z "${SAUVEGARDE_EXTERNE_SCRIPT:-}" ] || [ ! -x "$SAUVEGARDE_EXTERNE_SCRIPT" ]; then
    echo "Copie locale sur le volume seulement : ce n'est PAS une sauvegarde externe (SAUVEGARDE_EXTERNE_SCRIPT absent)." >&2
    exit 3
  fi
  "$SAUVEGARDE_EXTERNE_SCRIPT" "$dossier"
  echo "Transfert externe terminé : $dossier"
}
case "$tache" in
  migrer) exec bash "$deploy/migrer.sh" upgrade ;;
  controle) exec python -m product_integration.conservation.cli controle ;;
  purge) verrou bash "$deploy/purger.sh" "$@" ;;
  nettoyage) verrou bash "$deploy/nettoyer_sauvegardes.sh" "$@" ;;
  sauvegarde)
    bash "$deploy/railway/versions_postgresql.sh" || exit 5
    verrou sauvegarde_complete
    ;;
  restaurer)
    if [ "${CPL_MAINTENANCE:-}" != 1 ]; then
      echo "Restauration refusée : service en marche (redéployer avec CPL_MAINTENANCE=1)." >&2
      exit 2
    fi
    bash "$deploy/railway/versions_postgresql.sh" || exit 5
    verrou bash "$deploy/restaurer.sh"
    ;;
  finir-restauration)
    if [ "${CPL_MAINTENANCE:-}" != 1 ]; then
      echo "Refusé : service en marche (redéployer avec CPL_MAINTENANCE=1)." >&2
      exit 2
    fi
    verrou bash "$deploy/finir_restauration.sh"
    ;;
  verifier) exec bash "$deploy/railway/verifier_service.sh" ;;
  verifier-sauvegarde) exec bash "$deploy/verifier_sauvegarde.sh" ;;
  *) echo "usage : taches.sh migrer | controle | purge [--executer] | nettoyage [--executer] | sauvegarde | restaurer | finir-restauration | verifier | verifier-sauvegarde" >&2
     exit 2 ;;
esac
