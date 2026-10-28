# Guide Railway — préparation du déploiement

**Statut : préparation.** Aucun projet, service, volume, registre ni variable Railway n'a été créé ; aucune
image n'a été envoyée ; aucun déploiement n'a été exécuté. Les faits Railway cités viennent de sa
documentation officielle (sources en fin de document) ; ce qui n'y est pas garanti est signalé.

**Base PI (mise à jour du 2026-10-28) :** branche `railway-prep-v1`, créée depuis la consolidation validée
`302c01b` (`integration-frontend-v1-pi`), qui descend de `pi-railway-proxy` @ `10d4cea` sans modifier
`deploy/`, `docs/` ni `scripts/`. `pi-railway-proxy` reste intacte (configuration Railway antérieure).
Composition VIR `a4c0172`, PGDR `c94d54f`, CPL `ced7e4b` (`deploy/COMPOSITION.env`).

**Fournisseur VIR (décision du propriétaire) :** le premier déploiement destiné aux conducteurs n'utilise
pas `VIR_PROVIDER_MODE=simulated` ; tant que le fournisseur réel n'est pas prêt, le déploiement public est
bloqué. L'image ne fixe plus `VIR_PROVIDER_MODE` : variable du service, `real`, à poser explicitement
(absente, le lanceur et VIR prennent « simulated » par défaut). Conditions de prêt :
`docs/LIVRAISON_SYSTEME_V1.md` §5.

**Infrastructure (mise à jour du 2026-10-28, branche `railway-infra-prep-v1`) :** réglages des services,
PostgreSQL, volume, redémarrage, sauvegardes et sécurité au §11 ; décisions et conditions ouvertes au §12 ;
vérifications en lecture seule `taches.sh verifier` et `verifier-sauvegarde` ; procédure de réception
technique, exécutable seulement sur autorisation distincte : `docs/RECEPTION_RAILWAY.md`.

## 1. Architecture

| Élément | Railway | Contenu |
|---|---|---|
| Service applicatif `cpl-produit` | image privée construite localement (§3), une seule réplique | le montage existant : PI public en HTTP sur `PORT` derrière le HTTPS de Railway (`PI_TLS_TERMINATION=proxy`), VIR et PGDR sur la boucle locale du conteneur |
| Volume du service | un seul volume, monté sur `/data` | `vir/` (base VIR chiffrée), `medias/`, `montage/` (journaux, verrou de restauration), `sauvegardes/` (copies locales, pas externes), `verrous/` (tâches) ; `notice/` quand une notice revue sera installée |
| Service PostgreSQL | service séparé du projet, joint par le réseau privé (`DATABASE_URL` en variable de référence) | CPL et `pi_auth` |
| Stockage externe des sauvegardes | **à choisir** (aucun fournisseur choisi ni acheté) | raccordé par `SAUVEGARDE_EXTERNE_SCRIPT` (§7) |

Faits Railway utilisés : écoute sur `0.0.0.0` et le port de `PORT` ; certificats et HTTPS public par
Railway ; trafic transmis au conteneur en HTTP ; un volume par service, monté au démarrage (pas pendant la
construction ni la commande de pré-déploiement), redéploiement avec une courte interruption, pas de
réplique avec un volume ; contrôle de santé au déploiement seulement (hôte `healthcheck.railway.app`) ;
SIGTERM puis SIGKILL après `RAILWAY_DEPLOYMENT_DRAINING_SECONDS` (0 par défaut) ; registre privé réservé
au forfait Pro ; tâches planifiées = services distincts qui doivent se terminer ; `railway ssh` exécute une
commande dans le conteneur déployé.

La photo du parcours PGDR n'est pas conservée (comportement existant). En production : aucun faux tri,
aucune notice fictive, pas d'ancien dialogue (absent du point d'entrée de production) ; sans notice
installée, PGDR affiche l'écran « Notice indisponible pour ce véhicule » et les consignes de sécurité.

## 2. Fichiers ajoutés (dépôt PI, branche `pi-railway-proxy`)

| Fichier | Rôle |
|---|---|
| `scripts/lancer_montage.sh` (mode `PI_TLS_TERMINATION=proxy`) | PI en HTTP derrière le proxy TLS ; aucun en-tête transféré cru (guide de mise en ligne §6.1) |
| `deploy/railway/preparer_contexte.sh` | contexte de construction privé : sources aux commits de `deploy/COMPOSITION.env`, roue GGM vérifiée |
| `deploy/railway/Dockerfile` | image en deux étapes par l'installateur livré ; utilisateur `cpl-produit` (uid 10001) |
| `deploy/railway/demarrer.sh` | point d'entrée : sous-dossiers du volume, abandon des privilèges, lanceur en processus principal ; `CPL_MAINTENANCE=1` |
| `deploy/railway/taches.sh` | migrer, contrôle, purge, nettoyage, sauvegarde, restauration ; une tâche à la fois (verrou) |
| `deploy/railway/variables.exemple` | variables du service, sans valeur secrète |
| `deploy/railway/verifier_service.sh` (2026-10-28) | réception du service en marche, lecture seule (`taches.sh verifier`) |
| `deploy/verifier_sauvegarde.sh` (2026-10-28) | intégrité d'une sauvegarde, lecture seule, sans clé (`taches.sh verifier-sauvegarde`) ; appelé par `taches.sh sauvegarde` avant tout transfert externe |

## 3. Construction locale avec GGM privé

GGM n'est publié nulle part : la roue (empreinte `414591587d29adf756f16e39ad03cffe0fa2328c8a41e5bbf3ba6b0aa42799a7`,
dans `deploy/COMPOSITION.env`) est fournie à la construction **par le contexte local privé**, jamais commitée,
publiée ni téléchargée. **L'image contient GGM : elle doit rester privée ; son transfert reste soumis aux
droits applicables à GGM, qui ne sont pas déclarés acquis ici.**

```bash
CONTEXTE=<dossier neuf, local> GGM_WHEEL=<chemin de ggm-1.0.0-py3-none-any.whl> \
PI_SRC=<dépôt PI> VIR_SRC=<dépôt VIR> PGDR_SRC=<dépôt PGDR> CPL_SRC=<dépôt CPL> \
PI_COMMIT=<commit PI retenu> deploy/railway/preparer_contexte.sh
docker build --platform linux/amd64 -f "$CONTEXTE/Dockerfile" -t cpl-produit:<commit PI> "$CONTEXTE"
```

Accès réseau de la construction : images de base (Docker Hub, `python:3.14.2-slim-trixie` épinglée par
empreinte), paquets Debian, PyPI et npm (verrous livrés). Les paquets Debian ne sont pas épinglés
(version de la distribution au moment de la construction). Supprimer le contexte après construction.

## 4. Registre privé et transfert ultérieur (non fait)

Railway ne tire une image privée qu'avec le **forfait Pro** (Free, Trial et Hobby exclus) : condition du
déploiement. Registre compatible : par exemple GitHub Container Registry privé (jeton en lecture
`read:packages` saisi dans les identifiants de registre du service) ou Docker Hub privé. Transfert, après
décision :

```bash
docker tag cpl-produit:<commit PI> <registre>/<espace>/cpl-produit:<commit PI>
docker push <registre>/<espace>/cpl-produit:<commit PI>     # paquet PRIVÉ ; jamais public (GGM)
```

## 5. Services, volume, variables

1. Projet Railway ; service PostgreSQL du projet.
2. Service `cpl-produit` depuis l'image privée (identifiants du registre dans ses réglages), une réplique.
3. Volume attaché au service, point de montage `/data`.
4. Variables : `deploy/railway/variables.exemple` (secrets scellés, saisis dans Railway) ;
   `RAILWAY_DEPLOYMENT_DRAINING_SECONDS=15` au moins ; `PI_PUBLIC_ORIGIN` = adresse Railway du service ;
   `DATABASE_URL` **composée** en `postgresql+psycopg2://…` à partir des variables de référence du service
   PostgreSQL (SQLAlchemy 2.1 choisit `psycopg`, non installé, pour une URL `postgresql://` nue : constaté
   à l'essai).
5. Contrôle de santé : chemin `/health`.
6. Commande de pré-déploiement (base seule, le volume n'y est pas monté) :
   `/opt/cpl-produit/src/pi/deploy/railway/taches.sh migrer` ; **avant tout déploiement qui apporte des
   migrations sur une base contenant des données : sauvegarde externe vérifiée d'abord.**

## 6. Migrations, comptes, santé, arrêt

- Migrations : CPL jusqu'à 031, `pi_auth` v4 (`taches.sh migrer`, idempotent).
- Comptes : `railway ssh -- python -m product_integration.auth.cli create-account --login <identifiant>`
  (mot de passe saisi sans écho dans la session).
- Santé : `/health` (200 ; 503 si la base est injoignable).
- Arrêt : SIGTERM au processus principal → services arrêtés en 10 s au plus, code 0.

## 7. Sauvegarde, conservation, restauration

Toutes dans le service applicatif (le volume n'est attaché qu'à lui ; un service de tâches planifiées ne
le verrait pas), par `railway ssh -- /opt/cpl-produit/src/pi/deploy/railway/taches.sh <tâche>`, une à la
fois (verrou `/data/verrous/taches.lock`). Aucune tâche réelle n'est créée ni planifiée ici.

- `sauvegarde` : `deploy/sauvegarder.sh` dans `/data/sauvegardes`, contrôle d'intégrité
  (`deploy/verifier_sauvegarde.sh` ; défaut : code 1, rien n'est transféré), puis transfert par
  `SAUVEGARDE_EXTERNE_SCRIPT` (interface au §11.5 ; à écrire pour le stockage externe choisi). Sans lui :
  code 3 — **la copie sur le volume n'est pas une sauvegarde externe.**
- `verifier-sauvegarde` (`SOURCE=<dossier>`) : intégrité d'une sauvegarde, lecture seule, sans clé.
- `purge [--executer]`, `nettoyage [--executer]` : simulation par défaut ; exécution refusée sans politique
  explicite (durées PI non décidées ; aucune remplacée par `illimitee`). VIR purge à 30 jours (approuvé).
- `restaurer` : redéployer avec `CPL_MAINTENANCE=1` (montage arrêté), copier la sauvegarde sur le volume
  (lisible par `cpl-produit`), `SOURCE=<dossier> taches.sh restaurer` (migrations, sessions révoquées,
  conservation ; verrou `RESTAURATION_A_PURGER` tant que ce n'est pas abouti). Sans politique : code 1,
  verrou conservé ; une fois la politique définie, `taches.sh finir-restauration`. Puis retirer
  `CPL_MAINTENANCE` et redéployer.

## 8. Adresse Railway, domaine

Réception initiale sur l'adresse fournie par Railway (`https://<service>.up.railway.app`) : la mettre dans
`PI_PUBLIC_ORIGIN`. Raccordement ultérieur d'un domaine : CNAME vers la cible donnée par Railway, certificat
par Railway, puis `PI_PUBLIC_ORIGIN=https://<domaine>` et redéploiement (le contrôle d'Origine n'accepte
qu'une origine).

## 9. Réception après déploiement, retour arrière

Procédure détaillée (2026-10-28) : `docs/RECEPTION_RAILWAY.md` — elle remplace, pour Railway, la mention
« VIR en mode simulé » de la checklist générale. Checklist de `docs/LIVRAISON_SYSTEME_V1.md` §8, avec : `COMPOSITION.installee` dans l'image
(`railway ssh -- cat /opt/cpl-produit/COMPOSITION.installee`) ; HTTPS de Railway ; aucun port interne
exposé ; deux comptes isolés ; `/health` de VIR en mode `real` ; identification VIR par le fournisseur
réel retenu (aucune réception publique en mode simulé : décision du propriétaire) ;
PGDR sans notice ; redémarrage ; journaux ; sauvegarde externe et restauration sur une cible isolée.
Retour arrière : redéployer l'image précédente ; si le schéma diffère ou si une descente est refusée
(030 après expurgation, 031 après suppression), restaurer la sauvegarde prise avant la migration ; aucune
donnée purgée n'est récupérable autrement.

## 10. Vérification locale (essai Linux en conteneur, 2026-10-20)

**Exécuté en conteneur Linux `linux/amd64`**, émulé (qemu) sur un Mac arm64 par Docker (colima existant,
démarré sans changer sa configuration) ; ce n'est pas un essai Railway. Ressources toutes temporaires et
fictives : réseau, volumes, PostgreSQL 17 d'essai (même base Debian), proxy TLS local (certificat d'essai)
représentant le bord Railway, comptes et secrets générés pour l'essai ; VIR simulé ; aucune notice.

| Contrôle | Résultat |
|---|---|
| Construction depuis le contexte privé (commits exacts, GGM par empreinte), `pip check` | réussie ; image amd64 de 155 Mo ; 39 paquets du verrou et les 5 composants ; `pg_dump` 17 |
| Contenu de l'image | aucun `.env`, base, clé, dump, roue GGM isolée ni historique git ; `COMPOSITION.installee` conforme ; utilisateur `cpl-produit` (uid 10001) |
| Migrations (conteneur jetable, comme la commande de pré-déploiement) | CPL `031 (head)`, `pi_auth` v4 |
| Lancement derrière le proxy HTTPS | processus principal en uid 10001 ; PI en HTTP sur 8080 (non publié) ; VIR et PGDR sur 127.0.0.1 ; `/health` 200 en HTTPS par le proxy ; frontend construit, CSP, HSTS, `X-Frame-Options` ; `/api/me` 401 |
| Navigateur (Chromium sur le Mac, comme client) | deux comptes créés par la CLI du conteneur ; A : identification VIR simulée, identité affichée ; notice : refus PGDR puis « Notice indisponible pour ce véhicule » et consignes ; ancienne route du dialogue absente ; B refusé (404) sur le dossier de A |
| Redémarrage (`docker stop` = SIGTERM, puis `start`) | arrêt en moins de 1 s, **code 0** ; dossier et identité identiques ; isolement inchangé |
| Tâches | `sauvegarde` : copie sur le volume puis **code 3** sans stockage externe ; avec un script d'envoi fictif : code 0, copie transmise ; tâche concurrente refusée (**code 4**, verrou) ; `purge` : simulation (8 catégories « aucune politique »), `--executer` refusée (code 2) ; `restaurer` en service refusée |
| Restauration sur cible isolée (autre PostgreSQL, autre volume, `CPL_MAINTENANCE=1`) | sans politique : sessions révoquées, verrou conservé (code 1) ; `finir-restauration` avec des durées d'essai de 30 jours (non approuvées) : code 0, verrou levé ; montage sur la cible : ancienne session refusée, dossier et identité de A identiques, B refusé ; arrêt code 0 |
| Journaux des conteneurs et du montage (149 lignes) | 0 VIN, 0 secret d'essai, 0 identifiant ni mot de passe de compte, 0 trace |

Défauts trouvés et corrigés pendant l'essai (chacun commité, image reconstruite depuis les sources
commitées, contrôles concernés rejoués) : installateur sous Linux (`$PREFIX/build` non créé par rsync 3.x,
`359c08f`) ; racine du volume inaccessible à l'utilisateur sans privilèges (`9ada029`) ; fin de restauration
sans tâche dédiée (`b27701c`). Configuration documentée : `DATABASE_URL` en `postgresql+psycopg2://`.

Non vérifié : exécution sur Railway (plateforme, bord HTTPS réel, volume, registre, `railway ssh`) ; amd64
natif (émulé ici) ; notice revue réelle ; fournisseurs VIR réels (non autorisés).

## 11. Infrastructure préparée (2026-10-28)

Faits Railway relus le 2026-10-28 dans sa documentation officielle (sources en fin de document). Ce qui n'y
est pas écrit est marqué **à vérifier sur Railway** ; rien n'a été créé ni essayé chez Railway.

### 11.1 Réglages du service applicatif `cpl-produit`

La configuration par fichier (`railway.json` / `railway.toml`) est **déclarée obsolète** par Railway (services
existants jusqu'au 2026-12-01) ; aucun fichier de ce type n'est ajouté. Les réglages se font dans le service :

| Réglage | Valeur préparée | Fondement |
|---|---|---|
| Source | image privée `cpl-produit:<commit PI>` (§3, §4) | registre privé : forfait Pro |
| Répliques | 1 | un volume interdit les répliques ; sessions PGDR en mémoire (un seul processus PI) |
| Volume | un seul, monté sur `/data` | un volume par service ; courte interruption au redéploiement |
| Commande de démarrage | aucune (point d'entrée de l'image, `demarrer.sh`) | — |
| Commande de pré-déploiement | `/opt/cpl-produit/src/pi/deploy/railway/taches.sh migrer` | conteneur séparé, **volume non monté**, réseau privé et variables disponibles ; pas de nouvel essai ; échec = déploiement arrêté ; sans délai par défaut (1 à 3600 s réglables) |
| Contrôle de santé | chemin `/health`, délai par défaut (300 s) | appelé **au déploiement seulement**, hôte `healthcheck.railway.app`, réponse 2xx attendue, sur `PORT` ; PI ne filtre pas l'hôte |
| Politique de redémarrage | `On Failure` (défaut, 10 redémarrages) | le lanceur sort en code 1 si un service tombe, en code 0 sur SIGTERM : un arrêt demandé n'est pas relancé ; au-delà de la limite : état `Crashed` et notification |
| `RAILWAY_DEPLOYMENT_DRAINING_SECONDS` | 15 | délai entre SIGTERM et SIGKILL ; le défaut n'est plus indiqué dans la page relue (0 d'après la lecture du 2026-10-20) : posé explicitement |
| Réseau public | **aucun domaine** tant que l'exposition n'est pas décidée (§12) | l'exposition se fait par « Generate Domain » ; HTTPS seul (TLS 1.2 ou plus), HTTP redirigé en 301 |
| Proxy TCP | aucun | — |

Variables : `deploy/railway/variables.exemple` (dont `VIR_PROVIDER_MODE=real`, **à poser** : absente ou
vide, le lanceur prend `simulated` sans erreur). `PORT` : injecté par Railway ; si l'injection devait faire
défaut sans domaine (**à vérifier sur Railway**), le poser à la main (par exemple 8080), comme la
documentation l'indique pour les ports cibles.

### 11.2 PostgreSQL

| Point | Préparé | Fondement / à vérifier |
|---|---|---|
| Service | gabarit PostgreSQL de Railway, **non modifié** (image, commande, variables) | modifié, il n'est plus maintenu par Railway |
| Exposition | **privée** : ne pas ajouter « Public Access » | les bases sont privées par défaut ; « Public Access » crée un proxy TCP et `DATABASE_PUBLIC_URL` |
| Liaison | `DATABASE_URL=postgresql+psycopg2://${{Postgres.PGUSER}}:…@${{Postgres.PGHOST}}:…` | variables `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE` du service ; trafic du réseau privé chiffré (WireGuard), un réseau isolé par environnement ; `verifier_service.sh` signale un hôte hors de `*.railway.internal` |
| Adresses | IPv4 et IPv6 pour les environnements créés après le 2025-10-16 ; IPv6 seul pour les plus anciens | psycopg2 résout les deux ; **à vérifier sur Railway** |
| Version du serveur | non indiquée par la documentation | **à vérifier sur Railway, condition de la sauvegarde** : l'image porte `pg_dump`/`pg_restore` **17** (17.11, Debian trixie). `pg_dump` refuse un serveur de version majeure supérieure ; et une archive de `pg_dump` 17 **ne se restaure pas** sur un serveur 16 (`SET transaction_timeout` refusé, constaté en conteneur le 2026-10-28 ; restauration annulée en bloc, verrou conservé). Serveur attendu : **PostgreSQL 17**, pour la production comme pour la cible de restauration ; sinon, client de l'image à aligner (décision) |
| Persistance | volume propre au service PostgreSQL (gabarit) | sauvegardes : §11.5 |

### 11.3 Volume `/data`

Sous-dossiers créés par `demarrer.sh` (0700, `cpl-produit`) : `vir/`, `medias/`, `montage/`, `sauvegardes/`,
`verrous/`. Taille : 0,5 Go (Free, Trial), 5 Go (Hobby), 50 Go (Pro). Racine détenue par root (constat du
2026-10-20) : traitée par `demarrer.sh`, sans `RAILWAY_RUN_UID`. `verifier_service.sh` contrôle le point de
montage et les droits.

### 11.4 Démarrage, arrêt, reprise

- Démarrage : `demarrer.sh` (root) prépare le volume, abandonne les privilèges, lance `lancer_montage.sh`
  (processus principal) ; VIR et PGDR sur 127.0.0.1, PI sur `0.0.0.0:$PORT`.
- Arrêt : SIGTERM → services arrêtés en 10 s au plus, code 0 (essais locaux du 2026-10-20 et du 2026-10-28).
- Panne d'un service interne → lanceur en code 1 → redémarrage par la politique `On Failure`.
- **Non couvert** : un service bloqué sans s'arrêter (aucun contrôle de santé continu chez Railway).
- Restauration : `CPL_MAINTENANCE=1`, puis §7 ; verrou `RESTAURATION_A_PURGER`.

### 11.5 Sauvegardes externes : interface

Le dispositif local est complet et essayé (sauvegarde, contrôle d'intégrité, restauration sur cible isolée,
vérification du résultat ; tests `test_conservation_sauvegardes`, `test_conservation_integration`,
`test_railway_infra`). **Le transfert externe n'existe pas** : aucun fournisseur n'est choisi.

`SAUVEGARDE_EXTERNE_SCRIPT` (variable du service, chemin d'un exécutable lisible par `cpl-produit`) :
- appelé par `taches.sh sauvegarde`, sous `cpl-produit`, sous le verrou des tâches, **après** un contrôle
  d'intégrité réussi, avec un seul argument : le dossier `/data/sauvegardes/pi-sauvegarde-<horodatage>`
  (fichiers en lecture seule : `MANIFESTE`, `SHA256SUMS`, `postgresql.dump`, `vir.db`, `medias.tar`,
  `COMPOSITION.installee`) ;
- doit copier le dossier entier, sans le modifier, hors de Railway, et ne sortir en code 0 qu'après avoir
  vérifié la copie distante (taille et empreintes de `SHA256SUMS`) ; tout autre code = échec de la tâche ;
- ne doit afficher aucun secret ; ses identifiants d'accès au stockage sont des variables scellées du service,
  aux noms fixés par le fournisseur choisi (aucun nom n'est supposé ici) ;
- chiffrement : `vir.db` reste chiffrée par VIR (sans la clé, qui n'est jamais copiée) ; `postgresql.dump` et
  `medias.tar` **ne sont pas chiffrés** par la sauvegarde : le chiffrement au repos du stockage externe, ou
  un chiffrement par le script, est une exigence du choix du fournisseur ;
- conservation distante : `PI_CONSERVATION_SAUVEGARDES_JOURS` ne s'applique qu'aux copies du volume ; la
  durée distante relève du stockage externe (décision du propriétaire).

Restent à réaliser : choix du stockage, script d'envoi, procédure de rapatriement (copie du dossier vers le
volume d'une cible, puis `taches.sh verifier-sauvegarde`), planification (aucune tâche planifiée ne voit le
volume : déclenchement par `railway ssh`, manuel ou depuis un poste de l'exploitant).

Sauvegardes natives de Railway (volumes) : quotidienne (gardée 6 jours), hebdomadaire (27 jours), mensuelle
(89 jours) ; restauration **dans le même projet et le même environnement** seulement ; **l'effacement d'un
volume supprime ses sauvegardes**. Elles peuvent compléter le dispositif, **pas** tenir lieu de sauvegarde
externe.

### 11.6 HTTPS et sécurité

| Point | État |
|---|---|
| Terminaison TLS | par Railway (HTTPS seul, TLS 1.2 ou plus, HTTP redirigé en 301) ; PI en HTTP derrière (`PI_TLS_TERMINATION=proxy`) ; `PI_TLS_CERT`, `PI_TLS_KEY`, `PI_TRUSTED_PROXIES` refusés au lancement |
| En-têtes transférés | Railway documente `X-Forwarded-Proto` (toujours `https`), `X-Real-IP`, `X-Forwarded-Host`, sans garantie d'assainissement publiée : aucun n'est cru (`--no-proxy-headers`) ; limitation des connexions par identifiant seulement |
| Cookie de session | `Secure`, `HttpOnly`, `SameSite=Strict` ; `PI_COOKIE_SECURE=0` refusé |
| Origine | `PI_PUBLIC_ORIGIN` exacte, en https, seule acceptée pour les écritures, plus le jeton CSRF |
| En-têtes de sécurité | CSP, HSTS (`max-age=31536000`), `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy: no-referrer`, COOP, `Permissions-Policy` |
| Services internes | VIR, PGDR sur 127.0.0.1 du conteneur ; PostgreSQL privé ; aucun port exposé hors de `PORT` |
| Santé publique | `/health` ne dit que `ok` ou `unavailable` ; le mode de VIR n'y figure pas (contrôle par `railway ssh`, `docs/RECEPTION_RAILWAY.md` R1.6) |
| Secrets | variables scellées ; `verifier_service.sh` n'en affiche jamais la valeur |
| Domaine | aucun acheté ni configuré ; raccordement : CNAME et TXT fournis par Railway, certificat automatique (§8) |

Les essais locaux (HTTP derrière un proxy fictif) **ne valident pas** la terminaison TLS de Railway.

## 12. Décisions et conditions ouvertes (2026-10-28)

Décisions du propriétaire nécessaires (aucune n'est prise ici) : forfait Railway et registre privé ;
exposition pendant la réception (aucune adresse et réception par `railway ssh` seulement, ou adresse Railway
temporaire) ; stockage externe des sauvegardes (fournisseur, chiffrement, durée distante) et activation
éventuelle des sauvegardes natives ; durées `PI_CONSERVATION_*` ; garde contre le mode simulé (fixer `real`
dans l'image, ou faire refuser au lanceur un mode absent en production) ; fournisseur VIR, droits d'usage et
commit de gouvernance VIR ; domaine. Vérifications à faire sur Railway : `docs/RECEPTION_RAILWAY.md`.

## Sources (documentation Railway consultée le 2026-10-20 ; relue le 2026-10-28)

- https://docs.railway.com/networking/public-networking/specs-and-limits
- https://docs.railway.com/networking/troubleshooting/application-failed-to-respond
- https://docs.railway.com/guides/private-networking
- https://docs.railway.com/reference/volumes
- https://docs.railway.com/reference/healthchecks
- https://docs.railway.com/deployments/deployment-teardown et https://docs.railway.com/deployments/reference
- https://docs.railway.com/builds/private-registries
- https://docs.railway.com/cron-jobs
- https://docs.railway.com/cli/ssh
- relues ou ajoutées le 2026-10-28 : https://docs.railway.com/reference/config-as-code ,
  https://docs.railway.com/deployments/restart-policy , https://docs.railway.com/deployments/pre-deploy-command ,
  https://docs.railway.com/guides/postgresql , https://docs.railway.com/reference/backups ,
  https://docs.railway.com/networking/private-networking/how-it-works , https://docs.railway.com/networking/public-networking
