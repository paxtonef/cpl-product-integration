#!/usr/bin/env bash
# Contrôle K8 (docs/GUIDE_RAILWAY.md §11.2.1 ; relevé automatique de R1.7, docs/RECEPTION_RAILWAY.md), partagé
# par deploy/railway/taches.sh (avant toute sauvegarde et toute restauration, avant le verrou des tâches) et par
# deploy/railway/verifier_service.sh (contrôle bloquant de la réception). Versions RÉELLEMENT exécutées :
#   serveur     majeure de « show server_version », relevée sur le serveur de DATABASE_URL par la commande de R1.7 ;
#   pg_dump     majeure de « pg_dump --version », binaire trouvé dans le PATH (celui qu'appelle la sauvegarde) ;
#   pg_restore  majeure de « pg_restore --version » (celui qu'appelle la restauration).
# Les trois majeures doivent être égales ; aucune valeur attendue n'est fixée ici (l'épinglage du client dans
# deploy/railway/Dockerfile la donne). Un relevé impossible (commande absente, échec, réponse inattendue) est un
# échec. Aucune écriture : ni fichier, ni verrou, ni base (une seule requête, en lecture) ; aucune donnée ni secret
# affichés (sortie d'erreur de psql écartée).
#   DATABASE_URL=<url> deploy/railway/versions_postgresql.sh
# Codes : 0 majeures égales (une ligne sur la sortie standard) ; 5 différentes ou non relevées (sortie d'erreur).
set -uo pipefail
umask 077
regle="règle K8 (docs/GUIDE_RAILWAY.md §11.2.1 ; R1.7 de docs/RECEPTION_RAILWAY.md)"
majeure() {  # texte motif : le premier groupe du motif si le texte est une seule ligne qui lui est conforme
  [[ "$1" != *$'\n'* && "$1" =~ $2 ]] && printf '%s' "${BASH_REMATCH[1]}"
}
serveur=""
if [ -n "${DATABASE_URL:-}" ]; then
  serveur="$(PGCONNECT_TIMEOUT="${PGCONNECT_TIMEOUT:-10}" psql "${DATABASE_URL/+psycopg2/}" -Atc "show server_version" \
    2>/dev/null)" || serveur=""
fi
dump="$(pg_dump --version 2>/dev/null)" || dump=""
restore="$(pg_restore --version 2>/dev/null)" || restore=""
v_serveur="$(majeure "$serveur" '^([0-9]+)([^0-9].*)?$')"
v_dump="$(majeure "$dump" '^pg_dump \(PostgreSQL\) ([0-9]+)([^0-9].*)?$')"
v_restore="$(majeure "$restore" '^pg_restore \(PostgreSQL\) ([0-9]+)([^0-9].*)?$')"
releve="serveur ${v_serveur:-non relevé}, pg_dump ${v_dump:-non relevé}, pg_restore ${v_restore:-non relevé}"
if [ -z "$v_serveur" ] || [ -z "$v_dump" ] || [ -z "$v_restore" ]; then
  echo "Versions majeures PostgreSQL non relevées ($releve) : $regle non vérifiable. STOP : ni sauvegarde ni restauration." >&2
  exit 5
fi
if [ "$v_serveur" != "$v_dump" ] || [ "$v_serveur" != "$v_restore" ]; then
  echo "Versions majeures PostgreSQL différentes ($releve) : $regle non satisfaite. STOP : ni sauvegarde ni restauration." >&2
  exit 5
fi
echo "Versions majeures PostgreSQL égales ($releve) : $regle satisfaite."
