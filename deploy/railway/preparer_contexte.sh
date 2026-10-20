#!/usr/bin/env bash
# Prépare, sur la machine de l'exploitant, le contexte PRIVÉ de construction de l'image Railway :
# sources aux commits exacts de deploy/COMPOSITION.env et roue GGM vérifiée. Rien n'est téléchargé,
# rien n'est publié ; le contexte reste local (il contient GGM : ne jamais le commiter ni le partager).
#
#   CONTEXTE=<dossier neuf> GGM_WHEEL=<ggm-1.0.0-py3-none-any.whl> \
#   PI_SRC=<dépôt PI> VIR_SRC=<dépôt VIR> PGDR_SRC=<dépôt PGDR> CPL_SRC=<dépôt CPL> \
#   [PI_COMMIT=<commit PI, défaut : HEAD de PI_SRC>] deploy/railway/preparer_contexte.sh
#   docker build --platform linux/amd64 -f "$CONTEXTE/Dockerfile" -t cpl-produit:<commit PI> "$CONTEXTE"
#
# Contenu : sources/pi (clone de travail détaché au commit PI, sans changement), sources/{vir,pgdr,cpl}.git
# (dépôts nus réduits au seul commit de la composition), ggm/ (la roue, empreinte vérifiée), Dockerfile,
# CONTEXTE.txt (commits). Les dépôts d'origine ne sont jamais modifiés.
set -euo pipefail
umask 077
for name in CONTEXTE GGM_WHEEL PI_SRC VIR_SRC PGDR_SRC CPL_SRC; do
  if [ -z "${!name:-}" ]; then echo "Variable manquante : $name" >&2; exit 2; fi
done
[ ! -e "$CONTEXTE" ] || { echo "CONTEXTE existe déjà : dossier neuf requis" >&2; exit 2; }
PI_COMMIT="${PI_COMMIT:-$(git -C "$PI_SRC" rev-parse HEAD)}"
PI_COMMIT="$(git -C "$PI_SRC" rev-parse --verify "$PI_COMMIT^{commit}")"
compo="$(git -C "$PI_SRC" show "$PI_COMMIT:deploy/COMPOSITION.env")"
valeur() { printf '%s\n' "$compo" | sed -n "s/^$1=//p"; }
VIR_COMMIT="$(valeur VIR_COMMIT)"; PGDR_COMMIT="$(valeur PGDR_COMMIT)"; CPL_COMMIT="$(valeur CPL_COMMIT)"
GGM_WHEEL_SHA256="$(valeur GGM_WHEEL_SHA256)"
echo "$GGM_WHEEL_SHA256  $GGM_WHEEL" | shasum -a 256 -c - >/dev/null \
  || { echo "Empreinte de la roue GGM incorrecte (attendu $GGM_WHEEL_SHA256)" >&2; exit 2; }

mkdir -p "$CONTEXTE/sources" "$CONTEXTE/ggm"
git clone -q --no-hardlinks "$PI_SRC" "$CONTEXTE/sources/pi"
git -C "$CONTEXTE/sources/pi" checkout -q --detach "$PI_COMMIT"
nu() {  # nom source commit : dépôt nu ne contenant que l'historique de ce commit
  local dest="$CONTEXTE/sources/$1.git"
  git init -q --bare "$dest"
  git -C "$dest" fetch -q --no-tags "$2" "$3:refs/heads/composition"
  git -C "$dest" symbolic-ref HEAD refs/heads/composition
  [ "$(git -C "$dest" rev-parse composition)" = "$3" ] || { echo "$1 : commit $3 introuvable" >&2; exit 1; }
}
nu vir "$VIR_SRC" "$VIR_COMMIT"
nu pgdr "$PGDR_SRC" "$PGDR_COMMIT"
nu cpl "$CPL_SRC" "$CPL_COMMIT"
cp "$GGM_WHEEL" "$CONTEXTE/ggm/ggm-1.0.0-py3-none-any.whl"
cp "$CONTEXTE/sources/pi/deploy/railway/Dockerfile" "$CONTEXTE/Dockerfile"
printf 'PI_COMMIT=%s\nVIR_COMMIT=%s\nPGDR_COMMIT=%s\nCPL_COMMIT=%s\nGGM_WHEEL_SHA256=%s\n' \
  "$PI_COMMIT" "$VIR_COMMIT" "$PGDR_COMMIT" "$CPL_COMMIT" "$GGM_WHEEL_SHA256" > "$CONTEXTE/CONTEXTE.txt"
echo "Contexte privé prêt : $CONTEXTE (contient GGM : ne pas commiter, ne pas publier)"
cat "$CONTEXTE/CONTEXTE.txt"
