# Image du montage (PI + VIR + PGDR + CPL) pour Railway. Construite depuis le contexte PRIVÉ de
# deploy/railway/preparer_contexte.sh (contient la roue GGM : l'image aussi, elle doit rester privée).
#   docker build --platform linux/amd64 -f "$CONTEXTE/Dockerfile" -t cpl-produit:<commit PI> "$CONTEXTE"
# Accès réseau pendant la construction : images de base (Docker Hub), paquets Debian, PyPI et npm
# (dépendances verrouillées de deploy/requirements.lock et frontend/package-lock.json) ; rien d'autre.
# Aucun secret, aucune base, aucun .env dans l'image ; données persistantes sur le volume /data.

# python:3.14.2-slim-trixie, index multi-architecture épinglé par empreinte
ARG PYTHON_IMAGE=python@sha256:1a3c6dbfd2173971abba880c3cc2ec4643690901f6ad6742d0827bae6cefc925

FROM ${PYTHON_IMAGE} AS construction
RUN apt-get update \
 && apt-get install -y --no-install-recommends git rsync nodejs npm ca-certificates \
 && rm -rf /var/lib/apt/lists/*
COPY sources /srv/sources
COPY ggm /srv/ggm
# L'installateur livré : commits exacts de deploy/COMPOSITION.env, verrou, pip check, frontend construit,
# COMPOSITION.installee. Puis ni copies de construction ni historiques git dans l'image.
RUN cd /srv/sources/pi \
 && PYTHON=python3.14 PREFIX=/opt/cpl-produit \
    VIR_SRC=/srv/sources/vir.git PGDR_SRC=/srv/sources/pgdr.git CPL_SRC=/srv/sources/cpl.git \
    GGM_WHEEL=/srv/ggm/ggm-1.0.0-py3-none-any.whl bash deploy/installer.sh \
 && rm -rf /opt/cpl-produit/build /opt/cpl-produit/src/*/.git

FROM ${PYTHON_IMAGE}
# postgresql-client : pg_dump/pg_restore des sauvegardes ; curl : sondes de santé du lanceur ;
# setpriv et flock (util-linux, déjà présents) : abandon des privilèges et verrou des tâches.
RUN apt-get update \
 && apt-get install -y --no-install-recommends postgresql-client-17 curl ca-certificates \
 && rm -rf /var/lib/apt/lists/* \
 && groupadd --system --gid 10001 cpl-produit \
 && useradd --system --uid 10001 --gid 10001 --home-dir /data --no-create-home --shell /usr/sbin/nologin cpl-produit
COPY --from=construction /opt/cpl-produit /opt/cpl-produit
RUN chown -R root:cpl-produit /opt/cpl-produit && chmod -R u=rwX,g=rX,o= /opt/cpl-produit
# VIR_PROVIDER_MODE n'est pas fixé dans l'image : la production n'utilise pas le mode simulé (décision du
# propriétaire). Variable du service, à poser à « real » (deploy/railway/variables.exemple). Le point d'entrée
# de l'image (demarrer.sh) refuse de démarrer si elle est absente, vide ou différente de « real » (code 2,
# garde K1). scripts/lancer_montage.sh, appelé hors de ce point d'entrée, garde son défaut « simulated » : il
# n'est pas concerné par la garde.
ENV PREFIX=/opt/cpl-produit \
    PATH=/opt/cpl-produit/venv/bin:/usr/local/bin:/usr/bin:/bin \
    PI_FRONTEND_DIST=/opt/cpl-produit/frontend-dist \
    PI_TLS_TERMINATION=proxy \
    PI_PUBLIC_HOST=0.0.0.0 \
    CPL_DONNEES=/data \
    MONTAGE_DIR=/data/montage \
    VIR_DATABASE_PATH=/data/vir/vir.db \
    PI05_MEDIA_STORAGE_DIR=/data/medias \
    SAUVEGARDES_DIR=/data/sauvegardes \
    VIR_RETENTION_DAYS=30
STOPSIGNAL SIGTERM
ENTRYPOINT ["/opt/cpl-produit/src/pi/deploy/railway/demarrer.sh"]
