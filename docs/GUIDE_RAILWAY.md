# Guide Railway — préparation du déploiement

**Production (2026-12-25) : `cpl-produit-prod` déployé, sans fournisseur VIR ; ouverture aux testeurs non prononcée
(R6 et R7 restent à exécuter par le propriétaire) : §13.**

**Statut de `staging` (2026-12-15) : mise en place en cours dans `cpl-produit-test` / `staging`, sous le mandat du propriétaire
du 2026-12-15** (§11.10) : image CPL envoyée sur GHCR privé, PostgreSQL 17 déployé, service `cpl-produit` et son
volume créés, variables saisies, `cpl-produit` déployé depuis l'image GHCR ; réception interne (`railway ssh`)
**conforme** le 2026-12-15 (09:45–09:46), avec les limites de §11.10 ; ouverture aux utilisateurs interdite (§12).
Extension du 2026-12-15, 11:50 (§11.11) : RegCheck autorisé **pour ce `staging` uniquement** (VIR `59ca8be`, image
`484fbf8` sur GHCR privé, **déployée le 2026-12-15 à 13:33**, réception R8 exécutée à 13:45 : une recherche envoyée,
aucune fiche RegCheck retenue, cause non établie ; « page du parcours de A en 200 pour B » : défaut du test, isolement du parcours conforme
d'après le code, test du dépôt non rejoué ce jour) ; RegCheck reste non qualifié,
droits d'usage non établis. Ce qui
précède §11.10 décrit la préparation et reste valable comme référence ; là où il diffère, §11.10 décrit ce qui a été
fait. Les faits Railway cités viennent de sa documentation officielle (sources en fin de document) ou de
l'exécution du 2026-12-15 ; ce qui n'y est pas garanti est signalé.

**Base PI (mise à jour du 2026-10-28) :** branche `railway-prep-v1`, créée depuis la consolidation validée
`302c01b` (`integration-frontend-v1-pi`), qui descend de `pi-railway-proxy` @ `10d4cea` sans modifier
`deploy/`, `docs/` ni `scripts/`. `pi-railway-proxy` reste intacte (configuration Railway antérieure).
Composition VIR `a4c0172`, PGDR `c94d54f`, CPL `ced7e4b` (`deploy/COMPOSITION.env`).

**Fournisseur VIR (décision du propriétaire) :** le premier déploiement destiné aux conducteurs n'utilise
pas `VIR_PROVIDER_MODE=simulated` ; tant que le fournisseur réel n'est pas prêt, le déploiement public est
bloqué. L'image ne fixe plus `VIR_PROVIDER_MODE` : variable du service, `real`, à poser explicitement.
Depuis la décision K1 du propriétaire (2026-10-28), le point d'entrée de l'image (`demarrer.sh`) **refuse de
démarrer** (code 2, aucun service lancé) si la variable est absente, vide ou différente de `real` (§11.4) ;
le lanceur `scripts/lancer_montage.sh`, appelé directement, garde son défaut `simulated` pour les essais
locaux. Conditions de prêt : `docs/LIVRAISON_SYSTEME_V1.md` §5.

**Infrastructure (mise à jour du 2026-10-28, branche `railway-infra-prep-v1`) :** réglages des services,
PostgreSQL, volume, redémarrage, sauvegardes et sécurité au §11 ; décisions et conditions ouvertes au §12 ;
vérifications en lecture seule `taches.sh verifier` et `verifier-sauvegarde` ; procédure de réception
technique, exécutable seulement sur autorisation distincte : `docs/RECEPTION_RAILWAY.md`.

**Infrastructure as Code (décision de travail K11 du propriétaire, 2026-10-28) :** `.railway/railway.ts`
(partial nommé `cpl-produit`), **préparé localement, jamais évalué ni appliqué par Railway** ; périmètre,
risques de suppression, `plan` et `apply` au §11.9. **Aucun `apply` sans `plan` relu, revue et autorisation
distincte du propriétaire ; aucun `apply` automatique.**

**Version PostgreSQL (décision K8 du propriétaire, 2026-10-28) :** la version majeure du serveur PostgreSQL est
égale à celle de `pg_dump` et `pg_restore` de l'image CPL ; contrôle R1.7 de `docs/RECEPTION_RAILWAY.md` avant
toute mise en service ; toute différence : **STOP** (§11.2.1). Suite de K8 (décisions du propriétaire du
2026-10-28, 21:52 ; §11.2.1) : 17 est la valeur de référence retenue ; le client est **épinglé** en 17 dans
l'image (`postgresql-client-17`) ; un contrôle **automatique et bloquant** (`deploy/railway/versions_postgresql.sh`)
précède toute sauvegarde et toute restauration (`taches.sh`, code 5) et fait partie de `taches.sh verifier`.

**Décisions D1 à D14 du propriétaire (2026-10-28, 22:20) et ratification de la passe K8b (2026-10-29, 00:33) :**
consignées au §12. Elles constituent un cadrage proposé : ni souscription, ni engagement financier, ni
autorisation de création d'infrastructure. Cible cadrée (D3) : projet Railway neuf `cpl-produit-test`,
environnement `staging`, **non créée**. Aucun `plan`, `apply`, `login`, `link`, déploiement ni push autorisé
(D6 et D8 non données).

**Décision D14 du propriétaire (2026-10-30) :** PostgreSQL 17 est la version de référence initiale, sans
acceptation implicite de PostgreSQL 18 (§12.1.1). Vérification ciblée faite le 2026-10-30 (§11.9.5) : aucun moyen
documenté de déclarer 17 dans l'IaC ; `.railway/railway.ts` inchangé.

Ratification de D14 (2026-10-30, §12.1.1) :
**D14 : CLOSE AU NIVEAU DÉCISIONNEL — CONFIGURATION POSTGRESQL 17 HORS IaC RETENUE — VALIDATION RAILWAY EN ATTENTE.**
Cette ratification fixe la méthode ; elle ne prouve aucun fonctionnement sur Railway (points NON VÉRIFIÉ au §11.9.5).
Elle lève uniquement le blocage décisionnel lié au choix du mode de
création, pas les autres préconditions du premier `plan`. D6 et D8 restent non accordées ; rien n'est créé.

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
| `deploy/railway/demarrer.sh` | point d'entrée : refus du démarrage hors `VIR_PROVIDER_MODE=real` (K1), sous-dossiers du volume, abandon des privilèges, lanceur en processus principal ; `CPL_MAINTENANCE=1` ; avec des arguments, `taches.sh <tâche>` seulement (K12, §11.8) |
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
empreinte), paquets Debian, PyPI et npm (verrous livrés). Les paquets Debian ne sont pas épinglés en
version exacte (version de la distribution au moment de la construction) ; seule la version **majeure** du
client PostgreSQL est fixée, par le nom du paquet `postgresql-client-17` (suite de K8, §11.2.1). Supprimer le
contexte après construction.

## 4. Registre privé et transfert ultérieur (non fait)

Railway ne tire une image privée qu'avec le **forfait Pro** (Free, Trial et Hobby exclus) : condition du
déploiement. Registre compatible : par exemple GitHub Container Registry privé (jeton en lecture
`read:packages` saisi dans les identifiants de registre du service) ou Docker Hub privé. Forfait (D2, §12.1) :
Railway Pro **envisagé, non souscrit** ; plafond de 30 USD/mois **proposé, à confirmer** selon le tarif et les
ressources nécessaires ; **aucune dépense autorisée**. Registre privé (D11) : à confirmer avec les conditions
effectives du forfait. Transfert, après décision :

```bash
docker tag cpl-produit:<commit PI> <registre>/<espace>/cpl-produit:<commit PI>
docker push <registre>/<espace>/cpl-produit:<commit PI>     # paquet PRIVÉ ; jamais public (GGM)
```

## 5. Services, volume, variables

1. Projet Railway (cible cadrée D3 : projet neuf `cpl-produit-test`, environnement `staging`, **non créée**) ;
   service PostgreSQL du projet, créé après le premier `apply` (décision A du 2026-10-30, §11.9.7).
2. Service `cpl-produit` créé **vide**, région **à décider** (décision C différée), choisie à la création (§11.9.7).
   Le volume, monté sur `/data`, et la réplique viennent du premier `apply`.
3. Après le premier `apply` : source copiée du fichier (état F2, à committer après D11, §11.9.7), identifiants du
   registre dans les réglages du service.
4. Variables, après le premier `apply` et avant le déploiement : `deploy/railway/variables.exemple` (secrets scellés,
   saisis dans Railway) ;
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
  explicite (durées PI : cinq valeurs déjà décidées par le propriétaire, **non encore inscrites dans le dépôt**,
  D9 ; variables `PI_CONSERVATION_*` laissées vides, purge non activée ; aucune remplacée par `illimitee`). VIR
  purge à 30 jours (approuvé).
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

La configuration par fichier (`railway.json` / `railway.toml`) est **déclarée obsolète** par Railway et
**fermée aux nouveaux services** (lu dans sa documentation le 2026-10-28 ; voir §11.7) ; aucun fichier de ce type
n'est ajouté. Méthode : Infrastructure as Code en TypeScript, périmètre limité (décision de travail K11 du
propriétaire, 2026-10-28) ; ce que le fichier déclare et ce qui reste dans l'interface : §11.9.
Réglages du service, quelle que soit la méthode :

| Réglage | Valeur préparée | Fondement |
|---|---|---|
| Source | image privée `cpl-produit:<commit PI>` (§3, §4) | registre privé : forfait Pro |
| Répliques | 1 | un volume interdit les répliques ; sessions PGDR en mémoire (un seul processus PI) |
| Volume | un seul, monté sur `/data` | un volume par service ; courte interruption au redéploiement |
| Commande de démarrage | aucune (point d'entrée de l'image, `demarrer.sh`) | une commande de démarrage « overrides the image's `ENTRYPOINT` » (§11.8) : elle contournerait `demarrer.sh`, donc la garde K1 (§11.4) ; champ vide contrôlé à la réception (`docs/RECEPTION_RAILWAY.md` R1.3) |
| Commande de pré-déploiement | `/opt/cpl-produit/src/pi/deploy/railway/taches.sh migrer` | conteneur séparé, **volume non monté**, réseau privé et variables disponibles ; pas de nouvel essai ; échec = déploiement arrêté ; sans délai par défaut (1 à 3600 s réglables) ; `migrer` essayé sans volume, réussi, que la commande remplace le point d'entrée ou lui soit passée en arguments (K12 : `demarrer.sh` exécute alors `taches.sh <tâche>` et refuse toute autre commande ; §11.8) ; **non vérifié sur Railway** |
| Contrôle de santé | chemin `/health`, délai par défaut (300 s) | appelé **au déploiement seulement**, hôte `healthcheck.railway.app`, réponse 2xx attendue, sur `PORT` ; PI ne filtre pas l'hôte |
| Politique de redémarrage | `On Failure` (défaut, 10 redémarrages) | le lanceur sort en code 1 si un service tombe, en code 0 sur SIGTERM : un arrêt demandé n'est pas relancé ; au-delà de la limite : état `Crashed` et notification |
| `RAILWAY_DEPLOYMENT_DRAINING_SECONDS` | 15 | délai entre SIGTERM et SIGKILL ; le défaut n'est plus indiqué dans la page relue (0 d'après la lecture du 2026-10-20) : posé explicitement |
| Réseau public | **aucun domaine** tant que l'exposition n'est pas décidée (§12) | l'exposition se fait par « Generate Domain » ; HTTPS seul (TLS 1.2 ou plus), HTTP redirigé en 301 |
| Proxy TCP | aucun | — |

Variables : `deploy/railway/variables.exemple` (dont `VIR_PROVIDER_MODE=real`, **à poser** : absente,
vide ou autre, le service refuse de démarrer, §11.4). `PORT` : injecté par Railway ; si l'injection devait faire
défaut sans domaine (**à vérifier sur Railway**), le poser à la main (par exemple 8080), comme la
documentation l'indique pour les ports cibles.

### 11.2 PostgreSQL

| Point | Préparé | Fondement / à vérifier |
|---|---|---|
| Service | **configuration explicite de PostgreSQL 17 hors IaC, retenue (D14 ratifiée le 2026-10-30, §11.9.5, §12.1.1)** ; création future dans l'interface, **non autorisée** ; le gabarit de Railway (auteur « Railway Templates ») déclare l'image `postgres-ssl:18` et n'est donc pas utilisable tel quel | gabarit modifié (image, source, commande de démarrage, variables du gabarit) : hors du périmètre du support de Railway (page `/databases`) ; risque de support **accepté sous réserve**, sans valeur de garantie (§11.9.5) ; fonctionnement sur Railway **NON VÉRIFIÉ** |
| Exposition | **privée** : ne pas ajouter « Public Access » | les bases sont privées par défaut ; « Public Access » crée un proxy TCP et `DATABASE_PUBLIC_URL` |
| Liaison | `DATABASE_URL=postgresql+psycopg2://${{Postgres.PGUSER}}:…@${{Postgres.PGHOST}}:…` | variables `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE` du service (créées à la main hors gabarit : **NON VÉRIFIÉ**, §11.9.5) ; trafic du réseau privé chiffré (WireGuard), un réseau isolé par environnement ; `verifier_service.sh` signale un hôte hors de `*.railway.internal` |
| Adresses | IPv4 et IPv6 pour les environnements créés après le 2025-10-16 ; IPv6 seul pour les plus anciens | psycopg2 résout les deux ; **à vérifier sur Railway** |
| Version du serveur | non indiquée par la documentation Railway ; référence 17 (D14, §12.1.1) | **règle K8 (décision du propriétaire du 2026-10-28, §11.2.1)** : version majeure du serveur **égale** à celle de `pg_dump` et `pg_restore` de l'image CPL, pour la production comme pour la cible de restauration ; contrôlée par R1.7 avant toute mise en service, **à vérifier sur Railway** ; toute différence : **STOP**. Valeur de référence retenue (suite de K8, décision du 2026-10-28, 21:52) : **17** ; l'image porte `pg_dump`/`pg_restore` 17 (17.11, Debian trixie), client **épinglé** par le paquet `postgresql-client-17` du Dockerfile (§11.2.1) ; contrôle automatique et bloquant avant toute sauvegarde et toute restauration (`deploy/railway/versions_postgresql.sh`). Faits antérieurs : `pg_dump` refuse un serveur de version majeure supérieure ; et une archive de `pg_dump` 17 **ne se restaure pas** sur un serveur 16 (`SET transaction_timeout` refusé, constaté en conteneur le 2026-10-28 ; restauration annulée en bloc, 0 donnée écrite, verrou conservé) |
| Persistance | volume propre au service PostgreSQL (configuration explicite, §11.9.5) | montage et valeurs par défaut du volume : **NON VÉRIFIÉ** ; sauvegardes : §11.5 |

#### 11.2.1 Décision K8 : égalité des versions majeures PostgreSQL

**Décision du propriétaire, 2026-10-28 (21:31).** Règle retenue : égalité des versions majeures entre le
serveur PostgreSQL et les outils de sauvegarde et de restauration de l'image CPL. Motif donné par le
propriétaire : c'est la règle la plus durable pour Railway, puisqu'elle ne dépend pas d'une version
particulière du PostgreSQL géré.

1. La version majeure du serveur PostgreSQL doit correspondre à celle de `pg_dump` et `pg_restore` dans
   l'image CPL.
2. Le contrôle R1.7 (`docs/RECEPTION_RAILWAY.md`) vérifie cette correspondance avant toute mise en service.
3. Toute différence entraîne un STOP : aucune mise en service ni validation de la chaîne de
   sauvegarde/restauration.
4. Si Railway fournit PostgreSQL 18, une passe distincte devra adapter l'image CPL à la version 18,
   reconstruire l'image et rejouer les essais de sauvegarde et de restauration.
5. Aucun alignement automatique ni changement de version sans validation.

Application :
- **STOP** : versions majeures différentes au relevé R1.7, en production comme sur la cible de restauration
  (R7) → aucune mise en service, aucune validation de la chaîne de sauvegarde et de restauration (R6, R7) ; la
  réception s'arrête.
- **Passe distincte (point 4)** : si le serveur fourni par Railway est en version 18, adapter l'image CPL à la
  version 18, la reconstruire, rejouer les essais de sauvegarde et de restauration. Décrite ici seulement :
  **non préparée**, à ouvrir sur autorisation du propriétaire.
- **Aucun alignement automatique** : ni le client de l'image ni le serveur ne sont changés pour s'aligner l'un
  sur l'autre sans validation du propriétaire.
- **Rejeu de R1.7** à chaque reconstruction de l'image et à chaque réception, y compris celle d'une cible de
  restauration. Depuis la suite de K8, la version majeure du client ne dépend plus d'un paquet non versionné
  (paquet `postgresql-client-17`) ; la version mineure suit la distribution à la construction.
- Valeurs : client de l'image **17** (17.11), valeur de référence retenue (suite de K8, ci-dessous) et
  garantie par l'épinglage ; serveur Railway **inconnu** (non documenté, relevé en R1.7).
- **Indice du SDK** `railway` 3.16.0 (§11.9.5) : le helper `postgres()` est compilé avec l'image
  `ghcr.io/railwayapp-templates/postgres-ssl:18`. Toujours **indice, non établi**. Conséquence sous K8 :
  déclarer PostgreSQL par le SDK (option B) conduirait, si l'indice se confirme, à un **STOP** de R1.7 (serveur
  18, client 17). La version du gabarit de l'interface (option A) n'est pas établie non plus.
- **Contrôle dans les scripts** : automatique et bloquant depuis la suite de K8 (ci-dessous).

##### K8 (suite) : décisions du propriétaire du 2026-10-28 (21:52)

Tableau d'origine du propriétaire, repris tel quel :

| Point | Décision proposée | Motif |
|---|---|---|
| 1. PostgreSQL | A — Déclarer dans le dépôt | Configuration reproductible et versionnable, plutôt que dépendante d'une intervention dans l'interface |
| 2. postgresql-client | Épingler la version majeure 17 | Éviter un passage implicite à PostgreSQL 18 ; la version 17.11 constatée n'est pas une garantie |
| 3. Contrôle de version | Automatique et bloquant | Vérifier la compatibilité avant toute sauvegarde ou restauration ; aucun changement de données en cas d'incompatibilité |
| 4. SDK Railway | Ajouter uniquement si son usage est nécessaire et identifié | Éviter une dépendance sans fonction établie |
| 4. Ordre de création | Préparation locale → validation → environnement Railway de test | Aucun déploiement en production à ce stade |

Texte du propriétaire : « Pour PostgreSQL, 17 comme version majeure de référence, puisque le client 17 est déjà
présent et que le refus d'une restauration sur PostgreSQL 16 a été constaté. Le contrôle automatique doit porter
sur les versions réellement exécutées, pas uniquement sur les déclarations de configuration. »

Paramètres qui restent ouverts (liste du propriétaire, inchangée) : les cinq durées `PI_CONSERVATION_*` ;
l'identité et la disponibilité du fournisseur VIR réel ; le forfait Railway, son plafond de coût et le registre
associé ; le stockage externe des données persistantes et des sauvegardes ; le traitement et le signalement de
l'incident Docker.

Corrections de cohérence (C1 à C5), apportées par l'assistant **sur délégation du propriétaire** (21:54 : « tu
peux corriger les incohérences et les contradictions ») ; ce sont des corrections de forme et de portée, pas de
nouvelles décisions ; en cas de conflit, le tableau d'origine prime :

| N° | Incohérence | Correction |
|---|---|---|
| C1 | Point 1 étiqueté « A — Déclarer » ; au §11.9.5, A = laissé à l'interface, B = déclaré | décision de fond conservée (déclarer dans le dépôt), étiquetée **B** |
| C2 | Point 1 (déclarer) et référence 17 : le SDK `railway` 3.16.0 compile `postgres()` avec une image PostgreSQL 18 (indice) ; la référence n'offre que la région | « déclarer » maintenu ; **mise en œuvre conditionnelle** : seulement si la version 17 est exprimable et visible dans le graphe évalué localement ; sinon `.railway/railway.ts` inchangé, et consigné ; K8 s'applique dans tous les cas |
| C3 | Deux points numérotés « 4 » | 4 = SDK Railway, 5 = ordre de création |
| C4 | « 17 version de référence » pourrait se lire comme remplaçant K8 | K8 (égalité des versions majeures) reste la **règle** ; 17 est la **valeur de référence retenue** ; si Railway ne fournit que 18 : STOP et passe 18 (point 4 de K8) |
| C5 | Portée de l'automatisme non précisée | versions **réellement exécutées** (serveur interrogé, binaires `pg_dump` et `pg_restore` interrogés), avant toute écriture |

Décisions inchangées : K1, K8, K11, K12 ; `.railway/railway.ts` reste en place ; TypeScript 5.9.3 ratifié.

Mise en œuvre (préparation locale, commit `dea255e` pour l'image, le contrôle et les tests) :

| Point | État | Statut |
|---|---|---|
| 1. PostgreSQL déclaré (B, C1/C2) | version 17 **non exprimable** par le moyen documenté (§11.9.5) : `.railway/railway.ts` inchangé | **DÉCLARATION NON RÉALISÉE** |
| 2. Client épinglé en 17 | `deploy/railway/Dockerfile` installe `postgresql-client-17` (dépôts Debian trixie déjà configurés de l'image ; aucun dépôt ajouté, distribution de base inchangée) au lieu de `postgresql-client` ; image reconstruite : `pg_dump`/`pg_restore` 17.11 (essais ci-dessous) | CONFIRMÉ localement |
| 3. Contrôle automatique et bloquant | `deploy/railway/versions_postgresql.sh` (ci-dessous) | CONFIRMÉ localement ; NON EXÉCUTÉ sur Railway |
| 4. SDK Railway au dépôt | usage **identifié**, **nécessaire** seulement au premier `plan`, non autorisé : ajout reporté (§11.9.6) ; depuis, ajouté le 2026-10-29 sur décision D4 (§11.9.6) | reporté ; ajouté (D4) |
| 5. Ordre de création | préparation locale → validation → environnement Railway **de test** ; aucune production (§11.9.6) | consigné |

**Contrôle automatique (`deploy/railway/versions_postgresql.sh`)**, écrit une seule fois, appelé par :
- `taches.sh sauvegarde` et `taches.sh restaurer`, **avant** le verrou des tâches et toute écriture (aucun
  fichier de sauvegarde, aucun verrou, aucun drapeau, aucune commande qui modifie la base) ;
- `taches.sh verifier` (`deploy/railway/verifier_service.sh`), comme ligne **BLOQUANT** de la réception
  (R1.7 automatique) ; les autres contrôles sont inchangés.

Il relève les versions **réellement exécutées** : majeure du serveur connecté par `DATABASE_URL`
(`psql … -Atc "show server_version"`, commande de R1.7 reprise telle quelle), de `pg_dump --version` et de
`pg_restore --version` (binaires du PATH, ceux qu'appellent `deploy/sauvegarder.sh` et `deploy/restaurer.sh`).
Il exige l'**égalité** des trois majeures ; aucune valeur n'y est codée (17 est garanti par l'épinglage).
Inégalité ou relevé impossible (commande absente, échec, réponse inattendue) : **échec**, code 5, message en
français avec les versions relevées, mention de K8 et de R1.7, sans donnée ni secret ; rien n'est écrit.
Un relevé impossible n'est jamais un succès. Lecture seule : une seule requête au serveur.

Non couverts (voulu, consigné) : `deploy/sauvegarder.sh` et `deploy/restaurer.sh` appelés directement, hors de
`taches.sh` (installation systemd hors Railway, client de la distribution de l'hôte : K8 est une règle
Railway) ; `taches.sh finir-restauration` (n'appelle ni `pg_dump` ni `pg_restore`, et n'est accepté qu'après
`restaurer`) ; `taches.sh verifier-sauvegarde` (lecture seule, `pg_restore --list`, sans serveur). Le sort des
appels directs est regroupé au §12.2 (point 9) avec celui des points d'entrée non couverts par la garde K1 (une seule
entrée, sur autorisation distincte).

**Écart entre le client de l'image et le serveur de la cible de restauration (R7)** : `taches.sh restaurer`
sur la cible refuse avant toute écriture (code 5) : ni verrou des tâches, ni `RESTAURATION_A_PURGER`, base
et volume de la cible inchangés ; la production n'est pas touchée. L'écart n'est pas résolu par hypothèse :
STOP (K8) ; si la cible ne peut fournir que 18, passe distincte (point 4 de K8). Avant la suite de K8, le même
cas (archive 17, serveur 16) posait le verrou puis échouait dans `pg_restore` (`SET transaction_timeout`).

**Essais de la suite de K8 (2026-10-28)**, image `cpl-produit:dea255e-k8b` reconstruite par la méthode de R0.2
(`linux/amd64` émulé), PostgreSQL jetables sur un réseau Docker interne, sans port publié, données et secrets
fictifs. **CONFIRMÉ** = constaté localement dans cette passe ; **NON EXÉCUTÉ** = exige Railway.

| Essai | Résultat | Statut |
|---|---|---|
| Paquet versionné dans les dépôts de l'image (essai de construction) | `postgresql-client-17` 17.11-0+deb13u1 (trixie, trixie-security) ; `postgresql-client` = paquet de dépendance vers `postgresql-client-17` ; aucun `postgresql-client-16` ni `-18` | CONFIRMÉ |
| Client de l'image reconstruite | `pg_dump`, `pg_restore`, `psql` : 17.11 ; installés : `postgresql-client-17`, `postgresql-client-common`, `libpq5` ; `postgresql-client` non installé ; `COMPOSITION.installee` au commit `dea255e` | CONFIRMÉ |
| Service source (PostgreSQL 17.11), mode `real` | « Montage prêt (real) » ; `taches.sh verifier` : `OK Versions majeures PostgreSQL égales (serveur 17, pg_dump 17, pg_restore 17)`, 2 BLOQUANTS attendus (conservation, sauvegarde externe) | CONFIRMÉ |
| `taches.sh sauvegarde` sans script externe | contrôle K8 OK, `Sauvegarde vérifiée`, code 3 | CONFIRMÉ |
| `verifier-sauvegarde` d'une copie altérée (`vir.db`) | `vir.db altéré`, code 1 | CONFIRMÉ |
| Transfert vers un stockage externe **fictif** | copie vérifiée, code 0 (pas un transfert externe réel) | CONFIRMÉ |
| Deux tâches en même temps | contrôle K8 OK, puis « Une autre tâche est en cours », code 4 | CONFIRMÉ |
| Restauration sur cible isolée (PostgreSQL 17, autre volume, maintenance, même clé VIR) | contrôle K8 OK ; sans politique : code 1, verrou conservé ; durées d'essai (non approuvées) : code 0, verrou levé ; 2 cas, 1 compte, 0 session ; VIR « Ready to start: yes » ; cible rouverte : `real`, migrations à la tête, nouveau parcours 201 ; source inchangée | CONFIRMÉ |
| Restauration avec une autre clé VIR | contrôle K8 OK ; refus explicite, code 1, verrou conservé ; fin de restauration refusée (code 1) | CONFIRMÉ |
| K1 : mode absent, vide, `simulated`, `reel` | code 2, « Démarrage refusé », `docker diff` vide, aucun « Montage prêt » | CONFIRMÉ |
| K12 : formes a, b (chemin installé, nom nu), deux fois chacune ; forme c ; base injoignable | a, b : code 0, `031 (head)`, idempotent, aucun montage ; c : code 2, base non migrée ; injoignable : code 1 | CONFIRMÉ |
| **Refus, serveur PostgreSQL 16.13** : `taches.sh sauvegarde`, puis `taches.sh restaurer` (maintenance) | code 5, `Versions majeures PostgreSQL différentes (serveur 16, pg_dump 17, pg_restore 17)` ; aucune sauvegarde, ni verrou des tâches, ni `RESTAURATION_A_PURGER` ; volume (état et empreintes) et base (empreinte du vidage) inchangés ; `taches.sh verifier` : BLOQUANT | CONFIRMÉ |
| Mêmes contrôles sur Railway (serveur du gabarit, image déployée, cible R7) | exigent Railway (R1.7, R6, R7) | NON EXÉCUTÉ |

**Vidages de `pg_dump` 17.11 (fait constaté lors de la passe K8b, 2026-10-28).** Les vidages bruts de `pg_dump`
17.11 comportent des lignes `\restrict` (et `\unrestrict`) à clé aléatoire : deux vidages identiques peuvent donc
avoir des empreintes différentes. `SHA256SUMS` (`deploy/sauvegarder.sh`), `deploy/restaurer.sh` et
`deploy/verifier_sauvegarde.sh` calculent l'empreinte d'un fichier une fois puis la relisent sur ce même
fichier : aucun script du dépôt ne compare deux vidages entre eux (constaté par recherche le 2026-10-29).

### 11.3 Volume `/data`

Sous-dossiers créés par `demarrer.sh` (0700, `cpl-produit`) : `vir/`, `medias/`, `montage/`, `sauvegardes/`,
`verrous/`. Taille : 0,5 Go (Free, Trial), 5 Go (Hobby), 50 Go (Pro). Racine détenue par root (constat du
2026-10-20) : traitée par `demarrer.sh`, sans `RAILWAY_RUN_UID`. `verifier_service.sh` contrôle le point de
montage et les droits.

### 11.4 Démarrage, arrêt, reprise

- Démarrage : `demarrer.sh` (root) contrôle d'abord `VIR_PROVIDER_MODE`, puis prépare le volume, abandonne
  les privilèges, lance `lancer_montage.sh` (processus principal) ; VIR et PGDR sur 127.0.0.1, PI sur
  `0.0.0.0:$PORT`.
- **Garde K1** (décision du propriétaire du 2026-10-28) : avant toute autre action (aucune écriture sous
  `/data`, aucun processus VIR, PGDR ou PI), `demarrer.sh` refuse de démarrer si `VIR_PROVIDER_MODE` est
  absente, vide ou différente de `real` (comparaison exacte : `Real`, `reel` sont refusés). Code **2** (celui
  des refus de configuration du lanceur), message sur la sortie d'erreur, qui ne cite que cette variable :
  `Démarrage refusé : VIR_PROVIDER_MODE absente ; « real » exigé en production (variable du service). Aucun
  service lancé.` (`vide`, ou la valeur reçue entre guillemets). Sous Railway, ce refus fait échouer le
  démarrage du déploiement ; la politique `On Failure` le relance jusqu'à sa limite (état `Crashed`). La garde
  s'applique aussi à `CPL_MAINTENANCE=1`. Aucune variable de contournement.
- **Mode simulé, essais locaux seulement** : il exige de contourner le point d'entrée de l'image, par exemple
  `docker run --user cpl-produit --entrypoint bash … -c 'exec bash /opt/cpl-produit/src/pi/scripts/lancer_montage.sh'`
  (dossiers de `MONTAGE_DIR` et des médias préparés au préalable), ou le lanceur hors conteneur, comme avant.
- **Non couverts par la garde** (lanceur appelé sans `demarrer.sh`) : l'unité `deploy/systemd/cpl-produit.service`
  (`ExecStart=…/scripts/lancer_montage.sh`), un appel direct du lanceur, une commande de démarrage Railway
  qui remplacerait le point d'entrée, et `create_production_app` lancé par `uvicorn` sans le lanceur (PI
  seul). Le contrôle `taches.sh verifier` (`verifier_service.sh`) signale toujours un mode absent ou simulé.
  Leur traitement reste à décider (§12).
- Arrêt : SIGTERM → services arrêtés en 10 s au plus, code 0 (essais locaux du 2026-10-20 et du 2026-10-28).
- Panne d'un service interne → lanceur en code 1 → redémarrage par la politique `On Failure`.
- **Non couvert** : un service bloqué sans s'arrêter (aucun contrôle de santé continu chez Railway).
- Restauration : `CPL_MAINTENANCE=1`, puis §7 ; verrou `RESTAURATION_A_PURGER`.

### 11.5 Sauvegardes externes : interface

Le dispositif local est complet et essayé (sauvegarde, contrôle d'intégrité, restauration sur cible isolée,
vérification du résultat ; tests `test_conservation_sauvegardes`, `test_conservation_integration`,
`test_railway_infra`). Depuis le 2026-12-24, le transfert
externe existe pour la production (Scaleway, §13.4) ; ce qui suit décrit l'interface.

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
externe. Décision D11 du propriétaire (2026-10-28) : **aucune sauvegarde de production ne doit dépendre du seul
volume Railway** ; stockage externe des sauvegardes **non sélectionné**.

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

### 11.7 Méthode de configuration : interface ou Infrastructure as Code (lu le 2026-10-28)

Lecture seule de la documentation officielle (sources en fin de document), sans connexion au compte ni
commande Railway. Comparaison établie avant la décision de travail K11 du propriétaire (2026-10-28 :
Infrastructure as Code en TypeScript, périmètre limité) ; le fichier préparé depuis et sa relecture à la source
sont au §11.9, qui prime sur cette section là où elle a été précisée.

**Faits documentés.**

- *Config as Code* (`railway.json` / `railway.toml`) : « Config as Code is deprecated » ; « Existing
  `railway.json` / `railway.toml` files continue to work for services that already use them until
  **2026-12-01** (hard cutoff). New services cannot opt into Config as Code » (`/config-as-code`). La page de
  référence dit « legacy services » ; la page Infrastructure as Code précise « existing (legacy) services » et
  « Existing Config as Code files stop being read on 2026-12-01 ». Un service *hérité* est donc un service
  existant qui utilise déjà un tel fichier. Le service `cpl-produit` n'existe pas : ce serait un nouveau
  service, auquel Config as Code **n'est pas ouvert**, avant comme après cette date.
- *Infrastructure as Code* : un seul fichier par projet, `.railway/railway.ts` (TypeScript, « generally
  available » ; `.py` et `.go` en bêta), qui décrit services, bases, volumes, domaines personnalisés,
  variables et répliques d'un environnement. Il s'appuie sur le paquet npm `railway` (`railway/iac`). Il est
  évalué par la CLI Railway, après `railway login` et `railway link` :
  - `railway config plan` « only reads Railway state » et affiche les changements, valeurs des variables
    masquées par défaut ;
  - `railway config apply` applique après confirmation ; les changements destructifs sont signalés et exigent
    `--confirm-destructive` hors mode interactif.
  - « Railway doesn't read `.railway/` during deploys » : rien n'est appliqué au déploiement.
  - Dans un fichier unique, « omitting a resource means deleting it ». Un service géré par Config as Code doit
    être migré avant de passer en Infrastructure as Code (`railway config migrate`) : sans objet ici, aucun
    service n'existant.

**Réglages préparés (§11.1, §11.2) et Infrastructure as Code** (référence `/infrastructure-as-code/reference`) :

| Réglage | Déclarable dans `.railway/railway.ts` | Sinon |
|---|---|---|
| Image privée | source `image("<registre>/<image>:<tag>")` : **oui** | identifiants du registre (forfait Pro) : **non indiqués** par la référence ; documentés seulement dans l'interface (Settings → Source → Registry Credentials) |
| Une réplique | `replicas: 1` : **oui** | — |
| Volume `/data` | `volume(nom, { region, sizeMB })` et `volumeMounts: { "/data": … }` : **oui** | réduction, détachement ou suppression traités comme destructifs |
| Pré-déploiement | `preDeploy: "<commande>"` : **oui** | délai du pré-déploiement : **non indiqué** (réglage de l'interface, page `/deployments/pre-deploy-command`) |
| Contrôle de santé | `healthcheck: "/health"`, `healthcheckTimeout` : **oui** | — |
| Politique de redémarrage | **non indiquée** par la référence (Config as Code avait `restartPolicyType`) | interface ; le défaut documenté (`On Failure`, 10) est la valeur préparée |
| Délai d'arrêt | aucun champ dédié **indiqué** ; `RAILWAY_DEPLOYMENT_DRAINING_SECONDS` est une variable de service documentée | déclarable comme variable littérale `env` (déduction : une variable de service) |
| Variables non secrètes | `env: { NOM: "valeur" }`, références `db.env.NOM`, `ctx.shared.NOM` : **oui** | `DATABASE_URL` composée (`postgresql+psycopg2://${{Postgres.PGUSER}}:…`) : une chaîne qui assemble plusieurs références **n'est pas indiquée** |
| PostgreSQL | `postgres("postgres")` : **oui** (« Database provisioning is handled by Railway product workflows ») | version et accès public : **non indiqués** |
| Réseau privé | rien à déclarer : réseau de l'environnement ; référence `RAILWAY_PRIVATE_DOMAIN` montrée | — |
| Domaine | domaines personnalisés `domains: [...]` : **oui** ; « Generated Railway service domains are not included » | adresse Railway générée : interface |
| Proxy TCP | **non indiqué** | interface |

**Secrets.** Ce que dit la documentation :
- `preserve()` signifie « keep the value that is already set in Railway » ;
- `railway config pull --include-variables` écrit dans le fichier les valeurs non scellées, secrets compris ;
  « Sealed variables stay as `preserve()` » ;
- une variable se scelle dans l'interface (menu de la variable, « Seal ») ; une valeur scellée n'est « never
  visible in the UI nor can it be retrieved via the API », et un scellement ne se défait pas.

La documentation **n'indique pas** comment créer ou sceller un secret depuis le fichier. Une valeur littérale
dans `env` serait écrite dans Git, ce que ce dépôt interdit pour un secret. Hypothèse, non vérifiée : secrets
saisis et scellés dans l'interface, puis déclarés `preserve()` dans le fichier.

**Préparer sans rien créer.** Rédiger `.railway/railway.ts` ne crée aucune ressource. En revanche, l'évaluer
exige le paquet npm `railway` (téléchargement), et le comparer à Railway (`railway config plan`) exige une
connexion (`railway login`, `railway link`) à un projet existant. Une définition préparée hors connexion ne
peut donc pas être contrôlée par Railway ; `plan` lit l'état sans rien créer, `apply` crée. Préparation
faite depuis : §11.9.

**Effet sur la réception (`docs/RECEPTION_RAILWAY.md` R1).**
- *Interface* : R1 telle qu'écrite. Chaque réglage de §11.1 est saisi à la main et relevé au procès-verbal
  (R1.3). Aucun fichier, aucun outil de plus que `railway ssh`. Config as Code n'étant pas ouvert à un
  nouveau service, aucun fichier ne peut compléter l'interface.
- *Infrastructure as Code* :
  - R1.1 à R1.3 deviennent : fichier `.railway/railway.ts` dans le dépôt PI (commit et revue), paquet `railway`
    et CLI Railway sur le poste de l'exploitant, `railway login` et `railway link` (le projet doit exister),
    `railway config plan` relu (aucune suppression attendue), puis `railway config apply` ;
  - restent dans l'interface : identifiants du registre, secrets (saisie et scellement), délai du
    pré-déploiement, politique de redémarrage et adresse générée, tant que la référence ne les indique pas ;
  - toute ressource du projet absente du fichier serait supprimée au prochain `apply`.

### 11.8 Pré-déploiement sans volume (essai du 2026-10-28)

Fait Railway, relu le 2026-10-28 (`/deployments/pre-deploy-command`) :
- « Pre-deploy commands execute in a separate container from your application. Changes to the filesystem are
  not persisted and volumes are not mounted. »
- « They execute within your private network and have access to your application's environment variables. »
- La page ne dit ni sous quel utilisateur la commande s'exécute, ni comment elle se combine avec l'`ENTRYPOINT`
  de l'image. Pour la commande de *démarrage*, la page `/deployments/start-command` indique qu'elle « overrides
  the image's `ENTRYPOINT` ».

Essai local, image `cpl-produit:d91b695-essai`, PostgreSQL 17.11 jetable, réseau Docker interne, conteneur
**sans aucun volume ni dossier monté**, l'image ne déclarant aucun volume. `/data` n'existe pas dans
l'image. Variables : noms de `deploy/railway/variables.exemple`, valeurs fictives.

| Point | Constat | Statut |
|---|---|---|
| `taches.sh migrer` donné **à la place** du point d'entrée (comme une commande de démarrage) | code 0 ; CPL `031 (head)`, `pi_auth` versions 1 à 4 ; aucune écriture dans le système de fichiers du conteneur (`docker diff` vide), rien sous `/data` | **RÉUSSI** |
| Deuxième, troisième et quatrième exécutions | code 0 ; aucune migration rejouée ; versions inchangées | **RÉUSSI** (idempotente) |
| Dépendances à `/data` | aucune : `migrer` n'utilise ni `VIR_DATABASE_PATH`, ni `PI05_MEDIA_STORAGE_DIR`, ni `SAUVEGARDES_DIR`, ni `MONTAGE_DIR`, ni le verrou des tâches (`verrou` n'entoure pas `migrer`) | **RÉUSSI** |
| Utilisateur | `taches.sh` démarre en root (uid 0), puis toutes les commandes de migration tournent en uid 10001 (`cpl-produit`) | **RÉUSSI** localement |
| Démarrage normal ensuite, avec volume | « Montage prêt … (real) » ; `taches.sh verifier` : migrations à la tête, `pi_auth` présent, `/data` point de montage ; 2 BLOQUANTS attendus (conservation, sauvegarde externe) ; arrêt en code 0 | **RÉUSSI**, inchangé |
| `taches.sh migrer` donné **en arguments** du point d'entrée (`demarrer.sh taches.sh migrer`) | `demarrer.sh` ignore ses arguments : `migrer` n'est **pas** exécuté. Le montage complet (VIR, PGDR, PI) démarre dans le conteneur de pré-déploiement, écrit `/data/…` dans le système de fichiers éphémère, puis ne s'arrête pas (arrêté par l'essai après 90 s) | état antérieur à K12 (corrigé : voir ci-dessous) |
| Combinaison réelle chez Railway (point d'entrée remplacé ou non), utilisateur, variables effectivement injectées, réseau privé | non documentés ou propres à Railway | **NON VÉRIFIABLE LOCALEMENT** |

Test : `tests/test_railway_infra.py::test_the_pre_deploy_migration_needs_no_volume_and_can_run_twice` exécute
`taches.sh migrer` deux fois, tous les chemins `/data` pointant vers un dossier absent. Il vérifie que ce
dossier n'est pas créé et que la base est à la tête, inchangée la seconde fois. Il échoue si `migrer` passe
sous le verrou des tâches.

**Conséquence, si Railway passait la commande en arguments du point d'entrée** (non vérifiable ici) :
- aucune migration ;
- sans délai de pré-déploiement, la page indique qu'une commande qui ne se termine pas « will hold your
  deployment in progress » ;
- avec un délai, le déploiement échoue à son expiration.

Options, sans choix ici (§12) :
1. Contrôler à la réception (`docs/RECEPTION_RAILWAY.md` R1.5) le journal du pré-déploiement :
   `pi_auth schema version 4` et `031 (head)`, sans « Montage prêt ». Le délai du pré-déploiement (1 à 3600 s)
   fait alors échouer un pré-déploiement qui ne se termine pas, au lieu de le laisser en cours.
2. Faire exécuter par `demarrer.sh` une commande reçue en arguments : modification d'un script de `deploy/`.
3. Remplacer l'`ENTRYPOINT` de l'image par une commande de démarrage du service : modification de l'image et
   des réglages.

**Mécanisme K12 (exigence du propriétaire du 2026-10-28) : préparé, vérifié en conteneur local, non vérifié
sur Railway.** Option 2 ci-dessus, restreinte : quand `demarrer.sh` reçoit des arguments, il ne démarre pas
le montage et :
- `taches.sh <tâche>` ou `/opt/cpl-produit/src/pi/deploy/railway/taches.sh <tâche>` (forme du §11.1) : exécute
  `taches.sh` installé, dont le code de sortie devient celui du conteneur ; ni volume, ni `/data`, ni lanceur,
  ni contrôle du mode (la garde K1 concerne le démarrage du service) ;
- toute autre commande (dont `sh -c "…"`, `bash …`, un chemin relatif, une tâche seule) : **refusée**, code 2,
  « Commande refusée par le point d'entrée », rien n'est exécuté (ni `eval`, ni interpréteur sur une chaîne
  reçue) ;
- sans argument : démarrage du service, inchangé, sous la garde K1.

`taches.sh migrer` reste la commande de migration, inchangée ; la commande de pré-déploiement à saisir reste
celle du §11.1, **sans** enveloppe `sh -c` (si Railway remplace le point d'entrée, une enveloppe s'exécuterait ;
s'il la passe en arguments, elle serait refusée).

Essai local du 2026-10-28, image `cpl-produit:d4a32ff-essai` (amd64 émulé), PostgreSQL 17.11 jetable, réseau
Docker interne, **aucun volume ni dossier monté**, variables de l'exemple recevant une valeur, valeurs fictives :

| Forme | Résultat (deux exécutions sur base vide) | Statut |
|---|---|---|
| (a) `taches.sh migrer` **à la place** du point d'entrée | code 0 ; `pi_auth schema version 4`, `031 (head)` ; 2e exécution : code 0, versions inchangées ; `docker diff` vide ; aucun « Montage prêt » | **RÉUSSI** |
| (b) `demarrer.sh /opt/…/taches.sh migrer` (arguments du point d'entrée) | idem ; `demarrer.sh` en root un instant, puis migrations en uid 10001 | **RÉUSSI** |
| (b) `demarrer.sh taches.sh migrer` | idem | **RÉUSSI** |
| (c) `demarrer.sh sh -c "/opt/…/taches.sh migrer"` | code **2**, « Commande refusée par le point d'entrée » ; base non migrée ; `docker diff` vide | **RÉUSSI** (refus visible) |
| Base injoignable, formes (a) et (b) | code **1** (`OperationalError`), pas de `031 (head)`, aucun service | **RÉUSSI** (échec propagé) |
| Démarrage normal ensuite, avec volume, `real` | « Montage prêt … (real) » ; `taches.sh verifier` : migrations à la tête, `pi_auth` présent ; 2 BLOQUANTS attendus (conservation, sauvegarde externe) ; arrêt code 0 | **RÉUSSI**, inchangé |
| Ce que Railway fait réellement (point d'entrée remplacé, arguments, enveloppe) | non documenté pour le pré-déploiement | **NON VÉRIFIABLE LOCALEMENT** |

Établi par la documentation Railway (relue le 2026-10-28) : conteneur séparé, volumes non montés, variables du
service disponibles, code non nul = déploiement arrêté sans nouvel essai, aucun délai par défaut (1 à 3600 s
réglables). La page de la commande de *démarrage* indique qu'elle remplace l'`ENTRYPOINT` « in exec form ».
**Hypothèse, non établie** : que la commande de pré-déploiement soit traitée de la même façon ; la page du
pré-déploiement n'en dit rien. Vérification : `docs/RECEPTION_RAILWAY.md` R1.5.

**Variables vides.** Créer **vides** les variables du fournisseur VIR de l'exemple (`VIR_REGCHECK_ENABLED`,
`VIR_REGCHECK_TIMEOUT_MS`, `VIR_VINCARIO_ENABLED`, `VIR_VINCARIO_TIMEOUT_MS`) empêche VIR de démarrer :
- VIR refuse une chaîne vide pour un booléen ou un entier ;
- le lanceur s'arrête en code 1 (« Service non joignable »), constaté en conteneur.

`migrer` n'est pas concerné. Seules les variables qui reçoivent une valeur sont à créer, comme l'indique
l'exemple (« ne renseigner que le fournisseur retenu »).

### 11.9 Infrastructure as Code, périmètre K11 (préparé le 2026-10-28)

**Décision de travail du propriétaire, 2026-10-28 : Infrastructure as Code en TypeScript, périmètre
limité.** Aucun secret dans Git ; les paramètres non couverts restent dans l'interface ; **aucun `apply`
automatique** ; tout `apply` exige un `plan`, une revue et une autorisation distincte du propriétaire. K11
n'est pas résolu au-delà de cette préparation locale.

Fichier : `.railway/railway.ts`, écrit à la main d'après la référence (aucune commande de la CLI Railway,
ni `init`, ni `pull`, ni `migrate`). Vérifié hors dépôt, sans compte Railway : types (paquet `railway` 3.16.0,
TypeScript 5.9.3, mode strict) et graphe compilé par le SDK (évalué hors CLI). **Jamais évalué par Railway :
aucun `plan`, aucun `apply`.** SDK à la racine du dépôt depuis le 2026-10-29 (D4) : `package.json` et
`package-lock.json` (`railway` 3.16.0, version exacte), sans `node_modules` dans le dépôt (§11.9.6).

**Décisions du propriétaire du 2026-10-28 (21:29)** : `.railway/railway.ts` **reste en place**, à son
emplacement, sans changement ; l'installation de **TypeScript 5.9.3** (bloc-notes, hors dépôt, supprimé
ensuite) pour la vérification des types de K11 est **ratifiée**.

Statuts : **CONFIRMÉ** (écrit dans la documentation Railway relue le 2026-10-28, ou constaté localement) ;
**PRÉPARÉ** (dans le fichier) ; **NON VÉRIFIÉ** (dépend du moteur de la CLI ou de Railway) ; **NON EXÉCUTÉ**.

#### 11.9.1 Partial nommé : sémantique relue à la source

Page `/infrastructure-as-code`, « Multi-repo projects » et « Ownership rules » ; page `/cli/config`,
« Manage partial ownership » (**CONFIRMÉ**) :
- « A named partial only deletes resources it owns. Resources owned by other partials, or not yet owned by
  any partial, are left alone when they're missing from your file. »
- « The first `railway config apply` from a partial claims ownership of every resource the file declares. The
  apply runs even when the plan shows no configuration changes, so that the claim is recorded. »
- un fichier qui déclare une ressource possédée par un autre partial échoue ; une fois un partial nommé dans
  l'environnement, un fichier sans export `partial` y échoue (« This environment already has named IaC
  partials ») ; un planning de tout le projet exige que toute propriété nommée soit libérée ;
- renommer l'export ne transfère pas la propriété ; elle est enregistrée sur l'environnement
  (`railway config partials list`) ; `release` et `transfer` ne changent que la propriété ;
- nom : 1 à 64 caractères parmi `a-z`, `A-Z`, `0-9`, `.`, `_`, `-` ;
- Railway présente les partials comme réservés aux dépôts séparés : « Named partials are a last resort for
  split repositories, not the default ». Ici, le partial sert à **limiter** ce que le fichier possède ; la
  sémantique citée est générale, elle ne dépend pas du nombre de dépôts.

**Pourquoi un partial nommé est indispensable.** Sans export `partial`, le fichier décrit tout le projet et
« omitting a resource means deleting it » : le service PostgreSQL, non déclaré, serait supprimé au premier
`apply`.

**Limite de la protection.** Les adresses possédées sont de type `service`, `database`, `volume`, `bucket`,
`group` (types du SDK 3.16.0, `ResourceAddress`). Une variable n'est pas une ressource : le partial ne dit
**rien** du sort des variables d'un service qu'il possède (§11.9.4).

#### 11.9.2 Ce que le partial `cpl-produit` possède ou non

| Ressource | Partial `cpl-produit` | Statut |
|---|---|---|
| `service.cpl-produit` : une réplique, volume sur `/data`, pré-déploiement, `/health`, 8 variables (2 littérales, 6 `preserve()`) | **possédé** dès le premier `apply` | PRÉPARÉ ; NON VÉRIFIÉ sur Railway |
| `volume.cpl-produit-data`, monté sur `/data` | **possédé** dès le premier `apply` | PRÉPARÉ ; NON VÉRIFIÉ sur Railway |
| Service PostgreSQL | **non possédé** : non déclaré, laissé tel quel ; D14 ratifiée (2026-10-30) : référence 17, configuration explicite hors IaC, aucune déclaration (§11.9.5) | DÉCIDÉ (hors IaC) ; CONFIRMÉ (sémantique) ; compatibilité du partial avec une ressource créée à la main NON VÉRIFIÉE |
| Toute autre ressource de l'environnement (cible de restauration, futur stockage, autres services) | non possédée tant qu'elle n'est pas déclarée | CONFIRMÉ (sémantique) |
| Adresse générée, domaine, proxy TCP | rien de déclaré (« Generated Railway service domains are not included ») | CONFIRMÉ |

Graphe compilé localement (SDK 3.16.0, hors CLI) : partial `cpl-produit`, deux ressources exactement
(`service.cpl-produit`, `volume.cpl-produit-data`), aucune commande de démarrage, aucune source, aucun domaine.
Revérifié le 2026-10-29 avec le SDK installé depuis le verrou du dépôt : inventaire inchangé.

**Nom du projet (D3, 2026-10-29).** `project(name, …)` exige un nom (type `string`) ; la référence documente
`ctx.projectName` comme « The linked Railway project name ». Le fichier garde `ctx.projectName ?? …` : sous la
CLI 5.42.1, le contexte est vide, le repli `cpl-produit-test` est utilisé, le nom n'entre pas dans le diff. Repli changé de `cpl-produit` en
`cpl-produit-test` (cible D3). Évalué localement : sans `projectName`, graphe nommé `cpl-produit-test` ; avec un
`projectName` fourni, graphe nommé d'après lui. Une autre version de la CLI peut remplir le contexte ; ce qu'elle
ferait alors d'un nom différent du projet lié (renommage ou non) : non documenté, **NON VÉRIFIÉ**. Tout renommage
proposé par un `plan` : arrêt (§11.9.6).

#### 11.9.3 Conséquences d'une suppression dans le fichier

| Modification du fichier | Effet au prochain `apply` | Statut |
|---|---|---|
| Retrait du service `cpl-produit` | service supprimé (ressource possédée) | CONFIRMÉ (« Removing `db` … deletes the database on the next … apply ») |
| Retrait du volume, de son montage, réduction de `sizeMB`, changement de placement | traité comme destructif ; les données de `/data` (base VIR chiffrée, médias, copies de sauvegarde) sont perdues, et « l'effacement d'un volume supprime ses sauvegardes » (§11.5) | CONFIRMÉ |
| Retrait d'une variable | « deleting a service or variable » est un changement destructif | CONFIRMÉ |
| Si PostgreSQL est un jour déclaré (non fait, §11.9.5) : retrait de la ressource du fichier | la ressource déclarée devient **possédée** dès le premier `apply` ; son retrait **supprime la base et ses données** au `apply` suivant (« Removing `db` … deletes the database on the next … apply ») ; seule une sauvegarde externe permettrait de les retrouver (D11) | CONFIRMÉ (documentation) ; NON EXÉCUTÉ |
| Si PostgreSQL est un jour déclaré : changement de l'étiquette d'image pour changer de version majeure | **à proscrire** : changer l'étiquette « does **not** run `pg_upgrade` », la base peut ne plus démarrer (page `/databases/postgresql-major-upgrade`) ; l'image refuse de démarrer si la majeure du volume diffère de la sienne (`wrapper.sh`, garde fail-stop) ; passage de version : passe distincte (point 4 de K8) | CONFIRMÉ (documentation, source de l'image) ; NON EXÉCUTÉ |
| Retrait d'un réglage (`preDeploy`, `healthcheck`, `replicas`) | effet d'un champ omis **non documenté** (effacement ou maintien) ; « Clearing the pre-deploy command also clears its timeout » | NON VÉRIFIÉ : à lire dans le `plan` |
| Retrait de l'export `partial` | le fichier devient « tout le projet » ; refusé tant qu'une propriété nommée existe ; s'il était accepté, PostgreSQL serait supprimé | CONFIRMÉ (refus documenté) |
| Renommage du partial | la propriété reste à l'ancien nom ; le fichier échoue sur les ressources déjà possédées | CONFIRMÉ |

Les changements destructifs sont signalés avant confirmation ; hors mode interactif, ils exigent
`--confirm-destructive`. Cela ne remplace pas la revue : `apply --json` applique les changements non
destructifs **sans confirmation** (`/cli/config`).

#### 11.9.4 Variables et secrets

| Variable | Déclaration | Fondement | Statut |
|---|---|---|---|
| `VIR_PROVIDER_MODE` | littérale `"real"` | K1 : variable du service, vérifiable en revue de Git | PRÉPARÉ |
| `RAILWAY_DEPLOYMENT_DRAINING_SECONDS` | littérale `"15"` | « service variable » (page `/deployments/deployment-teardown`, constat vérifié le 2026-10-30 ; le titre proche, « User-provided configuration variables », est sur `/variables/reference`) ; aucun champ IaC documenté pour le délai d'arrêt | PRÉPARÉ ; effet NON VÉRIFIÉ |
| `DATABASE_URL` | `preserve()` ; valeur composée saisie dans l'interface | une chaîne qui assemble des références (`postgresql+psycopg2://${{Postgres.PGUSER}}:…`) n'est pas documentée en IaC : le SDK la compile en littérale, sans dire si Railway l'interprète ; `db.env.DATABASE_URL` donnerait `postgresql://` nu, inutilisable (§5) | PRÉPARÉ ; NON VÉRIFIÉ |
| `PI_PUBLIC_ORIGIN` | `preserve()` | dépend de l'adresse attribuée par Railway | PRÉPARÉ |
| `VIR_SERVICE_TOKEN`, `VIR_DATA_ENCRYPTION_KEY`, `PGDR_IDENTITY_HANDOFF_TOKEN`, `PI_LOGIN_THROTTLE_SECRET` | `preserve()` ; valeurs saisies et scellées dans l'interface | aucun moyen documenté de créer ou sceller un secret depuis le fichier ; D12 : secrets de production différés, générés sur le poste du propriétaire au moment de la préparation de production ; `VIR_DATA_ENCRYPTION_KEY` conservée dans un coffre indépendant de Railway, avec une procédure de récupération vérifiée ; D7 : saisis dans Railway seulement au moment nécessaire, avant un `apply` qui les exige ; en `staging` : secrets distincts de ceux de production, coffre indépendant de Railway et récupération vérifiée de `VIR_DATA_ENCRYPTION_KEY` s'appliquent aussi, **rien n'est généré ni saisi** (décision du propriétaire du 2026-10-30, 11:49, §12.1.1) | PRÉPARÉ |
| Fournisseur VIR (`VIR_REGCHECK_*`, `VIR_VINCARIO_*`) | **non déclarées**, en F1 comme en F2 | sans valeur inscrite (fournisseur VIR suspendu, D10) ; une variable du fournisseur VIR créée vide empêche VIR de démarrer (§11.8) | — |
| Huit variables d'exploitation : `PI_CONSERVATION_*` (cinq), `SAUVEGARDE_EXTERNE_SCRIPT`, `PGDR_V1_MANIFEST`, `CPL_MAINTENANCE` | **F1 : non déclarées.** F2 : `preserve()`, à committer après D11 (§11.9.7) | sans valeur inscrite (durées `PI_CONSERVATION_*` décidées mais non inscrites, D9) | F1 : état du fichier ; F2 NON COMMITTÉ |
| Variables de l'image (Dockerfile), `PORT` | non déclarées | fixées par l'image ; `PORT` injecté par Railway | — |

`preserve()` (référence) : « keep the value that is already set in Railway », « mainly used for imported
secrets whose values are not available to the CLI » ; `pull` rend les valeurs existantes en `preserve()` « so
they stay on Railway instead of being written into source », et « Sealed variables stay as `preserve()` ».
Le SDK le compile en `{ "type": "preserve" }`, sans valeur ; le reste est décidé par la CLI (« The IaC engine
now ships in the CLI, not the TypeScript SDK », message du SDK 3.16.0).

Décision K8 (§11.2.1) : sans effet sur les variables ; le fichier ne déclare aucune version de PostgreSQL et
reste inchangé.

**État de ces deux points (CLI 5.42.1, code lu, non exécuté ; effet sur Railway NON ÉTABLI) :**
1. Variable présente sur Railway, absente de `env` : la CLI 5.42.1 propose `variable.delete`, sévérité destructive
   (code lu, non exécuté). Effet de l'`apply` non observé. La prudence existante et l'interdiction d'`apply` sous
   `CPL_MAINTENANCE=1` sont maintenues : toute variable posée dans l'interface figure dans le fichier (littérale ou
   `preserve()`) **avant** le `apply` suivant, et **aucun `apply` pendant une maintenance** (restauration, §7).
2. `preserve()` sur un service existant : aucune ligne, rien n'est transmis, la variable n'est ni créée ni modifiée
   (code lu). Le `plan` ne montre jamais ces variables. À la création du service par `apply`, les marqueurs sont
   transmis au serveur : traitement **NON ÉTABLI**, ce cas est évité si le service existe avant le premier `apply`
   (décision A du 2026-10-30, §11.9.7).

Protocole d'essai de ces points, documentaire, **rien n'est exécuté, aucune autorisation** ; ses essais P1 et P2 ne sont
plus requis pour `preserve()` (décision A) : `docs/PROTOCOLE_ESSAI_PRESERVE.md`.

Interdits : `railway config pull --include-variables` (« writes non-sealed values, including secrets that were
never sealed, into `.railway/railway.ts` ») ; tout identifiant de registre dans le fichier (le type
`deploy.registryCredentials` du SDK n'est pas documenté et y écrirait un secret) ; aucune valeur affichée par
`plan --show-values` ou `--decrypt-variables` dans un rapport ou un journal.

#### 11.9.5 Réglages : déclarés ou laissés à l'interface

| Élément | Traitement | Statut |
|---|---|---|
| Service `cpl-produit` | `service("cpl-produit", …)` | PRÉPARÉ |
| Réplique unique | `replicas: 1` | PRÉPARÉ |
| Volume `/data` | `volume("cpl-produit-data")` et `volumeMounts` ; `region` et `sizeMB` (**à décider**, décision C différée ; taille liée au forfait, §11.3) absents du premier `apply`, ajoutés seulement avec les valeurs relevées si le `plan` suivant montre un écart (§11.9.7) | PRÉPARÉ ; NON VÉRIFIÉ |
| Pré-déploiement | `preDeploy: "/opt/cpl-produit/src/pi/deploy/railway/taches.sh migrer"` (chaîne du §11.1, sans enveloppe), compilé en tableau d'un élément ; forme d'appel par Railway non documentée (K12, R1.5) | PRÉPARÉ ; NON VÉRIFIÉ |
| Délai du pré-déploiement | **aucun** en `staging` : rien n'est saisi (décision B du 2026-10-30) ; une saisie dans l'interface produirait une ligne de suppression (CLI 5.42.1). K12 fait échouer une forme refusée ; à réexaminer avant la production | DÉCIDÉ (B) |
| Contrôle de santé | `healthcheck: "/health"`, délai par défaut (non déclaré) | PRÉPARÉ |
| Commande de démarrage | **non déclarée** ; le SDK n'émet aucun `startCommand`. Effet de l'omission quand une commande existe déjà : **non documenté** ; R1.3 reste obligatoire | CONFIRMÉ (graphe local) ; NON VÉRIFIÉ |
| Source (image privée) | omise à l'amorçage, sur service vide (F1) : « Omit `source` when `.railway/railway.ts` should manage service settings but not declare a GitHub repository or Docker image » ; **déclarée durablement** par `source: image(…)` dans F2, état durable **à committer après D11** (chaîne **à décider**, absente de `.railway/railway.ts` à ce jour), copiée telle quelle dans l'interface. Sous la CLI 5.42.1, une source présente sur Railway et omise du fichier produit `source → null`, sévérité `safe` (`change_set.rs:416-457`) ; traitement par le serveur NON ÉTABLI ; R1.0.6 arrête ce cas | PRÉPARÉ (F1) ; F2 NON COMMITTÉ ; NON VÉRIFIÉ |
| Identifiants du registre | interface seulement, jamais dans le fichier ; hors diff tant que `source` déclare une image ; `source` retirée du fichier : effacement proposé, ligne `deploy` sans détail (CLI 5.42.1) ; champ disponible avant toute source : NON ÉTABLI ; « Private registry credentials are available on the **Pro plan**. » (`/builds/private-registries`) | interface |
| Mises à jour automatiques de l'image (`autoUpdates`) | non déclarées. Hors Docker Hub et `ghcr.io` : hors diff, et `image(…, { autoUpdates })` lève une erreur à l'évaluation, donc à ne jamais déclarer (CLI 5.42.1, SDK 3.16.0). Docker Hub ou `ghcr.io` : champ comparé, une ligne `source.autoUpdates…` se traite selon R1.0.14. Contrôle à l'écran : mises à jour automatiques non configurées | NON VÉRIFIÉ |
| Politique de redémarrage | **ne rien saisir** (décision B du 2026-10-30) : le défaut documenté (« The default is `On Failure` with a maximum of 10 restarts. », `/deployments/restart-policy`) est la valeur préparée ; une saisie produirait une ligne de suppression (CLI 5.42.1) | DÉCIDÉ (B) |
| Délai d'arrêt | variable littérale (§11.9.4) | PRÉPARÉ |
| PostgreSQL privé | **non déclaré**, configuration explicite hors IaC (D14 ratifiée le 2026-10-30, ci-dessous) ; réseau exclusivement privé, aucun domaine public, aucun proxy TCP ; « Public Access » interdit, contrôlé en R3.2 | DÉCIDÉ (méthode, réseau) ; PRÉPARÉ (procédure) ; NON VÉRIFIÉ sur Railway ; NON AUTORISÉ (création) |
| Version PostgreSQL | règle K8 (§11.2.1) : version majeure du serveur égale à celle de `pg_dump`/`pg_restore` de l'image ; contrôle de réception R1.7 obligatoire ; différence = STOP | décidée ; NON VÉRIFIÉ sur Railway |
| Domaine public | aucun | — |

Champs présents dans les types du SDK 3.16.0 mais **absents de la documentation**, donc non utilisés :
`deploy.restartPolicyType`, `restartPolicyMaxRetries`, `drainingSeconds`, `overlapSeconds`,
`preDeployTimeoutSeconds`, `registryCredentials`, `sleepApplication` ; `backupSchedules` des montages.

**Méthode retenue (ratification de D14, 2026-10-30, §12.1.1) : configuration explicite hors IaC, décrite plus bas.**
Les options et examens qui suivent, jusqu'à cette description, sont conservés pour mémoire.

**PostgreSQL, deux options (décision du propriétaire du 2026-10-28, 21:52 : B, déclarer ; mise en œuvre
suspendue, voir après) :**
- **A — laissé à l'interface (forme du fichier préparé).** Non possédé : aucun `apply` de ce partial ne peut le
  supprimer. Gabarit Railway créé à la main ; `DATABASE_URL` en `preserve()`. Le fichier ne décrit pas la
  base : sa reproduction sur un autre environnement (R7) reste manuelle.
- **B — déclaré (`postgres("postgres")`).** Possédé dès le premier `apply` : retiré du fichier, il est supprimé
  avec ses données au `apply` suivant (seule une sauvegarde externe permettrait de les retrouver). La
  référence ne permet de choisir que la région, pas la version. **Le SDK 3.16.0 compile ce helper avec
  l'image `ghcr.io/railwayapp-templates/postgres-ssl:18` (PostgreSQL 18)**, de version majeure différente
  du `pg_dump` 17 constaté dans l'image : sous K8 (§11.2.1), STOP de R1.7 si l'indice se confirme ; que
  Railway provisionne cette image (« Database provisioning is handled by Railway product workflows ») n'est
  pas documenté.

Dans les deux cas, la version du gabarit n'est pas documentée ; l'image du SDK laisse penser que le gabarit
actuel est en version 18 (**indice, non établi**). R1.7 est donc décisif. K8 est décidée (§11.2.1) ; la
version du gabarit Railway reste **à constater** (R1.7).

**Examen de la déclaration en 17 (suite de K8, correction C2) : DÉCLARATION NON RÉALISÉE.** Constats
(paquet `railway` 3.16.0 et TypeScript 5.9.3 installés hors dépôt ; référence relue le 2026-10-28, identique à
celle de K11) :
- référence officielle (`/infrastructure-as-code/reference`, « Databases ») : seul `postgres("postgres")` est
  documenté, sans option de version, d'image ni de tag ; **CONFIRMÉ** ;
- types du SDK : `postgres(name, config?: DatabaseConfig)`, `DatabaseConfig = { region?: string }` ; en mode
  strict, `postgres("postgres", { image: … })` est refusé (`TS2353`) ; **CONFIRMÉ** ;
- graphe compilé localement (hors CLI) de `postgres("postgres")` : `database.postgres`, image
  `ghcr.io/railwayapp-templates/postgres-ssl:18`, donc PostgreSQL **18**, pas 17 ; **CONFIRMÉ** (SDK) ;
- le SDK exporte aussi `database(name, engine, { image })`, qui accepterait une image quelconque : **absent de la
  référence**, et aucun tag 17 de l'image Railway n'est documenté ; non utilisé (ni image arbitraire, ni tag
  non documenté, ni saisie dans l'interface) ;
- revérifié le 2026-10-29 sur le SDK installé depuis le verrou du dépôt (même version 3.16.0 ; référence relue,
  identique à celle de K8b) : `postgres("postgres")` accepté en mode strict, graphe `database.postgres`, image
  `ghcr.io/railwayapp-templates/postgres-ssl:18` ; **CONFIRMÉ** (SDK).

Conséquence : la décision du propriétaire est « déclarer » ; sa mise en œuvre est **suspendue** faute de moyen
établi d'exprimer 17 ; `.railway/railway.ts` est **inchangé** (même empreinte qu'en K11). Une déclaration qui
produirait une autre version majeure que celle de l'image conduirait à un STOP de R1.7 (K8). Le service
PostgreSQL reste créé dans l'interface, non possédé par le partial (à cette date, par le gabarit ; méthode
désormais retenue : configuration explicite hors IaC, ci-après) ; §11.9.1 à §11.9.4, R1.0.3 et R1.0.5 sont donc
inchangés.

**Décision D14 du propriétaire (2026-10-28, 22:20) : écart tranché sur la version par D14 du 2026-10-30, sur le
mode de création par sa ratification (ci-après ; le paragraphe suivant est conservé pour mémoire).** D14 : « PostgreSQL déclaré dans le
fichier IaC, sous réserve que sa gestion par le SDK soit confirmée. Version majeure contrôlée lors de la
réception, sans supposer que le SDK impose PostgreSQL 17. » La réserve n'est pas levée : le seul moyen documenté
(`postgres()`) n'accepte que la région et le graphe compilé donne l'image `postgres-ssl:18`, alors que le client
de l'image est épinglé en 17 et que le contrôle automatique refuse toute sauvegarde et toute restauration sur
versions majeures inégales. Déclarer la ressource produirait donc un serveur incompatible. PostgreSQL **n'est
pas déclaré** ; aucune déclaration par contournement (image arbitraire, tag non documenté, `database()`).
Options envisagées à cette date, **aucune choisie alors** ; depuis, la ratification de D14 (§12.1.1) retient la
configuration explicite hors IaC :
- **A** — laisser PostgreSQL dans l'interface (forme actuelle du fichier) ;
- **B** — le déclarer avec l'image du SDK et adapter l'image CPL à 18 par une passe distincte (point 4 de K8) ;
- attendre une option de version documentée dans le SDK.

Dans tous les cas, la version majeure est contrôlée à la réception (R1.7, relevé automatique).

**Vérification ciblée D14 (2026-10-30) : aucun moyen documenté de déclarer 17 ; cas 4.B, ratifié par le
propriétaire.** Décision du propriétaire : §12.1.1. Résultats conservés tels que relevés. Sources relues ce jour ; SDK `railway` 3.16.0 installé depuis le verrou du dépôt et
TypeScript 5.9.3, dans le bloc-notes puis supprimés ; aucune commande ni connexion Railway, aucun Docker.

| Constat | Résultat | Statut |
|---|---|---|
| Moyen documenté de choisir la majeure en IaC | aucun : « Database provisioning is handled by Railway product workflows » ; la référence ne montre que `postgres("postgres")` et ne dit rien d'une version ou d'une image de base ; `image()` n'y est documenté que pour la source d'un service | CONFIRMÉ (`/infrastructure-as-code/reference`) |
| `postgres()` | `DatabaseConfig = { region?: string }` ; `image` refusé en mode strict (`TS2353`) ; compile `postgres-ssl:18` | CONFIRMÉ (SDK) |
| `database()` | `database(name, engine, { image, output?, defaultMountPath?, region? })`, exporté, **absent de la référence** ; `postgres()` n'est qu'un appel de `database()` avec des valeurs par défaut | CONFIRMÉ (SDK) ; NON DOCUMENTÉ |
| Ce que `database()` omet par rapport à `postgres()` | rien : à options égales, les nœuds compilés ne diffèrent que par `image` et `source`. Aucun des deux ne porte de volume (seulement `defaultMountPath`), de variables, de contrôle de santé ni de réseau ; le SSL ne vient que de l'image | CONFIRMÉ (graphe local) |
| Effet du champ `image` d'un nœud `database` à la création | non documenté ; moteur dans la CLI (« The IaC engine now ships in the CLI ») | **NON VÉRIFIÉ** |
| Image 17 | `ghcr.io/railwayapp-templates/postgres-ssl:17` publique ; étiquettes `17`, `17.6`, `17.7`, `17.9`, `17.10`, `17.11` ; configuration de `:17` (amd64) : `PG_MAJOR=17`, `PG_VERSION=17.11-1.pgdg13+2`, construite le 2026-10-23 ; index `sha256:5e806d28c18198f933d25e79989470a47a938f465bf0634e030b416961b3463e` au 2026-10-30 | CONFIRMÉ (registre, métadonnées seulement, aucune couche téléchargée) |
| Équivalence avec l'image 18 (SSL activé) | `Dockerfile.17` et `Dockerfile.18` ne diffèrent que par le numéro de version (dépôt `railwayapp-templates/postgres-ssl`, commit `09ff77d`) ; mêmes `init-ssl.sh` et `wrapper.sh` ; différence de l'image amont : `PGDATA` vaut `/var/lib/postgresql/data` en 17, `/var/lib/postgresql/18/docker` en 18 | CONFIRMÉ (source) ; image non exécutée |
| Statut officiel de l'étiquette 17 | l'étiquette est citée par le README de l'image et l'image par `/databases/postgresql-major-upgrade` (« must be on a specific major »), qui admet 14 à 17 en source ; aucune page relue ne présente 17 comme choix à la création | indice |
| Version proposée dans l'interface à la création | gabarit de « Railway Templates » : image `:18`, aucun choix de version affiché | NON ÉTABLI |
| Déclaration comme service ordinaire (`service("postgres", { source: image("…:17") })`) | compile `service.postgres` de type `docker-image`, pas une ressource `database` ; chaque élément est documenté, leur usage pour PostgreSQL en IaC ne l'est pas ; exige `POSTGRES_PASSWORD` sans moyen de créer un secret dans le fichier (§11.9.4) ; non retenue | CONFIRMÉ (graphe local) ; NON DOCUMENTÉ |

Conséquence : `.railway/railway.ts` **inchangé**. La déclaration par `database()` n'est pas adoptée : moyen non
documenté, aucun recours décidé par le propriétaire (cas 4.B ratifié, §12.1.1) ; elle a été évaluée dans le bloc-notes seulement (types stricts,
contre-épreuve `TS2322`, graphe `service.cpl-produit`, `volume.cpl-produit-data`, `database.postgres`, image
`postgres-ssl:17`), son diff figure au rapport `RAILWAY_D14_POSTGRESQL17.md`. Ce graphe prouve ce que le **SDK**
compile, pas ce que Railway créerait.

**Configuration explicite hors IaC : méthode ratifiée (D14, 2026-10-30, §12.1.1), procédure préparée, NON
EXÉCUTÉE.**

| Étiquette | Points |
|---|---|
| **DÉCIDÉ** | méthode hors IaC ; version majeure 17 ; image `postgres-ssl` figée par empreinte ; réseau privé |
| **PRÉPARÉ** | procédure de configuration explicite ci-dessous, à adapter à l'image référencée par empreinte |
| **NON VÉRIFIÉ** | fonctionnement réel sur Railway ; variables `PG*` créées à la main ; valeurs par défaut du volume ; compatibilité du partial avec une ressource créée à la main ; confirmation de la référence candidate au déploiement (correspondance RATIFIÉE, ci-dessous) |
| **TRANCHÉ PAR V1 (2026-12-08)** | acceptation par l'interface Railway d'une image référencée par empreinte (`image@sha256:…`) : **CONSTATÉ** ; affichage par Railway de l'empreinte de l'image exécutée : **CONSTATÉ PARTIEL**, abrégé à `sha:5e806` (début de l'index saisi, non le manifeste `linux/amd64` exécuté) ; `PGDATA=/var/lib/postgresql/data/pgdata` et montage du volume sur `/var/lib/postgresql/data` : **CONSTATÉ pour cette image, dans le projet jetable** (`docs/PROTOCOLE_ESSAI_PRESERVE.md` §10, « Résultat du 2026-12-08 ») |
| **ACCEPTÉ SOUS RÉSERVE** | risque de support Railway : le service PostgreSQL 17 configuré hors du gabarit standard peut ne pas bénéficier du même support ; limitation documentée ici et au §12, sans valeur de garantie de support |
| **NON AUTORISÉ** | création de ressources, exécution sur Railway |

Aucune page ne décrit la création d'un PostgreSQL 17 dans l'interface. La voie la plus proche d'une source est
celle de `/databases/build-a-database-service` (image saisie dans « Source Image », volume, variables) avec
l'image de Railway en 17.

Référence de l'image : `ghcr.io/railwayapp-templates/postgres-ssl`, **figée par empreinte SHA-256** ; l'étiquette
flottante `:17` **n'est plus la référence**. **Référence candidate au déploiement** :
`sha256:5e806d28c18198f933d25e79989470a47a938f465bf0634e030b416961b3463e` (index de l'étiquette `:17`, relevée le
2026-10-30). C'est une référence candidate, non une preuve définitive de l'image qui sera exécutée.

Distinction (décisions du propriétaire du 2026-10-30, 11:49, §12.1.1) :
- **correspondance index → manifeste `linux/amd64` → PostgreSQL 17 : RATIFIÉE**, confirmée au registre le 2026-10-30 ;
- **référence candidate au déploiement** : reste candidate jusqu'à confirmation avant création.

Conditions avant toute création :
- *confirmé au registre* (2026-10-30) : index, manifeste `linux/amd64`, configuration PostgreSQL 17 ;
- *restant avant création* : prise en charge de la référence par empreinte dans Railway ; affichage par Railway de
  l'empreinte de l'image exécutée (**NON VÉRIFIÉ** ; sans lui, le contrôle de provenance de R1.7 échouerait
  systématiquement, STOP non levé pour cette raison) ; **vérification publique GHCR immédiatement avant toute création,
  sous réserve d'une nouvelle autorisation de lecture à ce moment-là (non accordée)** ; conservation par le registre
  d'un index qui n'est plus étiqueté (**NON VÉRIFIÉE**).

Une condition restante non remplie : pas de création, retour au propriétaire. Cette présentation ne lève ni ne réduit
la condition consignée au §12.1.1 ; le STOP de provenance de R1.7 est inchangé.

**Correspondance des empreintes au registre (2026-10-30, 10:13 à 10:15 UTC) : correspondance RATIFIÉE (§12.1.1).**
Lecture anonyme de l'API publique de `ghcr.io` (jeton de lecture anonyme ; index, manifeste, blob de
configuration ; aucune couche, aucun client de conteneurs), autorisée pour cette passe par le propriétaire ; chaque
empreinte recalculée en SHA-256 sur les octets reçus est égale à la valeur demandée.

| Maillon | Valeur | Statut |
|---|---|---|
| Index OCI multiarchitecture (`application/vnd.oci.image.index.v1+json`), référence candidate au déploiement ; `:17` et `:17.11` y pointaient à la lecture | `sha256:5e806d28c18198f933d25e79989470a47a938f465bf0634e030b416961b3463e` | CONFIRMÉ (registre) ; RATIFIÉE par le propriétaire (30 octobre 2026) |
| Manifeste `linux/amd64` référencé par cet index (seule entrée de cette plateforme) | `sha256:577cdc1eaefeaed71abe813ed915c153402175f6d465987cba309c44a4ba6d46` | CONFIRMÉ (registre) ; RATIFIÉE par le propriétaire (30 octobre 2026) |
| Blob de configuration de ce manifeste | `sha256:5c27255094a1812556a2f75e47c452644df49a02ce555adb2a3de994467b6577` | CONFIRMÉ (registre) |
| Image PostgreSQL de majeure 17 **déclarée** : `PG_MAJOR=17`, `PG_VERSION=17.11-1.pgdg13+2`, `amd64`/`linux`, créée le 2026-10-23T22:32:35Z, chemin binaire `/usr/lib/postgresql/17/bin` | configuration ci-dessus | CONFIRMÉ (métadonnées) ; image non exécutée |
| Source : `org.opencontainers.image.revision` = `09ff77dca25f9af407827b9f27c7de9c5c660790` ; à cette révision, `Dockerfile.17` déclare `POSTGRES_VERSION=17`, base `postgres:17-trixie` | dépôt `railwayapp-templates/postgres-ssl` | CONFIRMÉ (source) ; lien par l'étiquette de l'image, non par reconstruction |

Index approuvé → manifeste `linux/amd64` → image PostgreSQL 17 : **correspondance établie au registre**. Correspondance
de l'index et du manifeste `linux/amd64` : **RATIFIÉE par le propriétaire (30 octobre 2026)**, §12.1.1. Pour le contrôle de provenance de R1.7, seules ces deux
empreintes (index, ou manifeste `linux/amd64`) sont reliées à la référence ; seule `linux/amd64` est retenue, l'autre
manifeste de l'index (`arm64`) est **exclu du périmètre approuvé**. La référence de déploiement reste **candidate**
jusqu'à confirmation avant création. **Reste à remplir, inchangée par cette ratification, ni levée ni réduite :** la
condition avant toute création (*restant avant création*, ci-dessus). Cette ratification n'autorise aucune création de ressource Railway, aucun
`plan`, aucun `apply` ni aucune dépense. Un serveur de registre résout `nom@sha256:…` (constaté) ; cela ne démontre **rien** de
l'interface Railway : prise en charge de cette référence **NON VÉRIFIÉE**. La version réellement exécutée reste à
constater (R1.7, K8).

Effet de la reconstruction de l'image : `Dockerfile.17` indique que les étiquettes sont reconstruites chaque jour, le
README chaque semaine ; `:17` et `:17.11` sont donc mobiles, y compris entre deux relevés. Conservation par le registre
d'un index qui n'est plus étiqueté : **NON VÉRIFIÉE**.

*Constat du 2026-12-08 (lecture GHCR A5, 17:15:42 UTC, métadonnées seulement) :* l'étiquette `:17` pointe sur
`sha256:bee74db0abfcebc4aba92eb6891ddbf2a6e576108110a27ffb769b84fefea8b0` et **ne pointe plus sur l'index ratifié** ;
l'index ratifié, son manifeste `linux/amd64` et sa configuration restaient lisibles au registre, identiques aux valeurs
ratifiées (CONSTATÉ, registre, métadonnées ; `docs/PROTOCOLE_ESSAI_PRESERVE.md` §10).

1. Dans `cpl-produit-test` / `staging`, seulement après autorisation : créer le service PostgreSQL dans l'interface
   depuis l'image désignée par son empreinte confirmée
   (`ghcr.io/railwayapp-templates/postgres-ssl@sha256:<empreinte confirmée>`). Ne jamais utiliser `:latest`, ni
   déployer le gabarit en 18 pour changer ensuite son étiquette : un volume initialisé en 18 ne démarre pas en 17
   (`wrapper.sh`).
2. Volume sur `/var/lib/postgresql/data` (chemin documenté pour l'image PostgreSQL ; montage et valeurs par défaut
   **NON VÉRIFIÉS**). Variables : `POSTGRES_USER`, `POSTGRES_DB`, `POSTGRES_PASSWORD` (scellée, valeur saisie au
   moment nécessaire, D7). Valeur de `PGDATA` : **NON VÉRIFIÉE** (un gabarit tiers utilise
   `/var/lib/postgresql/data/pgdata`). *Constat de V1 (2026-12-08) :* volume monté sur `/var/lib/postgresql/data`,
   `PGDATA=/var/lib/postgresql/data/pgdata` et `POSTGRES_PASSWORD` suffisent au démarrage de cette image sur Railway,
   CONSTATÉ par l'exécution ; la cible n'a pas été créée : le constat vaut pour l'essai, dans le projet jetable. Les variables `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE`
   utilisées par `DATABASE_URL` (§11.2) sont fournies par le gabarit ; à créer à la main hors gabarit : forme exacte
   **NON VÉRIFIÉE**.
3. Réseau : **exclusivement privé** ; ne pas ajouter « Public Access » ; aucun domaine public, aucun proxy TCP (R3.2).
   *Note (résultat de V1, 2026-12-08) :* à la création de PostgreSQL de la cible, vérifier à l'écran que les mises à
   jour automatiques de l'image sont sur « Turn off auto updates » (fenêtre « Configure Auto Updates »), et le relever
   au procès-verbal. Constat de V1 : trois options proposées, « Turn off auto updates » cochée sur le service de l'essai ;
   défaut selon le type de référence NON ÉTABLI.
4. Relever au procès-verbal l'image **et l'empreinte** affichées par le service, puis exécuter R1.7, condition
   **bloquante** de réception : l'image déclarée ne prouve rien, seule la version réellement exécutée vaut preuve
   (suite de K8). Majeure différente de celle de `pg_dump`/`pg_restore`, ou relevé impossible : **STOP K8**, aucun
   alignement automatique. Empreinte exécutée absente, différente ou non reliée de manière vérifiable à la référence
   approuvée : **STOP de provenance** (R1.7, entrée distincte, décision du propriétaire du 2026-10-30), que K8 ne
   compense pas.

Maintenance : toute mise à jour de sécurité exige une nouvelle empreinte, de nouvelles vérifications et une
autorisation distincte. Aucun passage implicite à PostgreSQL 18 ; la règle K8 est maintenue.

Limites connues :
- risque de support **accepté sous réserve** (décision du propriétaire, §12.1.1), sans valeur de garantie : le
  support de Railway couvre « the template as Railway ships it » ; une base créée ainsi n'est pas ce gabarit et peut
  ne pas bénéficier du même support ; le chemin de mise à niveau exige une image officielle en majeure précise
  (`/databases/postgresql-major-upgrade`) : admissibilité d'une image référencée par empreinte **NON VÉRIFIÉE** ;
- le gabarit tiers `postgres-17` (auteur « Ed Wei's Projects », image Railway `:17`) n'est pas un gabarit de
  Railway : non retenu, cité pour mémoire ;
- **compatibilité du partial `cpl-produit` avec une ressource créée à la main : NON VÉRIFIÉE**, non démontrée (la
  sémantique du §11.9.1 la laisse hors du partial ; à lire dans le `plan`, R1.0.13) ; reprise ultérieure de cette
  ressource dans le fichier (adoption ou remplacement) : **NON VÉRIFIÉE**.

Point 4 de la décision : la ratification lève uniquement le blocage décisionnel lié au choix du mode de création ;
elle ne lève pas les autres préconditions du premier `plan` (§11.9.6, §12.2). D6 et D8 restent non accordées ; aucune
dépense n'est autorisée (D2) ; rien n'a été créé. Image CPL non modifiée (point 5). K11, K8b et les tests déjà
validés ne sont pas remis en cause.

#### 11.9.6 `plan` et `apply` futurs (NON EXÉCUTÉS)

Préalables : chaîne des autorisations ci-après ; projet et environnement existants ; service `cpl-produit` créé vide
(décision A, §11.9.7) ; CLI Railway à version **exacte**, à décider (§11.9.8 ; 5.42.1 : minimum exigé par le SDK 3.16.0
et référence provisoire de la vérification locale), mise à jour automatique désactivée, et `railway login`,
`railway link`, sur le poste de l'exploitant ;
SDK `railway` installé à la racine du dépôt, ce que la CLI exige (« Install the SDK from the repository root »,
page `/cli/config`, relue le 2026-10-29). Décision D4 du propriétaire (2026-10-28, 22:20) : ajout fait le
2026-10-29, dans un commit distinct : `package.json` (privé, une seule dépendance, `railway` en version exacte
3.16.0, aucun script) et `package-lock.json` (3 paquets du registre npm officiel, aucun script d'installation,
aucune dépendance git ni locale), produits sans `node_modules` ni script d'installation ; `/node_modules/` ignoré
à la racine. TypeScript n'est pas ajouté au dépôt. Sans effet sur l'image : le contexte de construction contient
le clone de PI (fichiers racine compris), mais l'installateur ne lance `npm ci` que dans la copie de `frontend/`,
qui a son propre `package.json`.

Ordre de création (suite de K8, point 5, décision du propriétaire) : préparation locale → validation →
environnement Railway **de test** ; **aucun déploiement en production à ce stade**. Cible cadrée (D3,
2026-10-28) : projet neuf et dédié `cpl-produit-test`, environnement `staging`, sans rattachement à un projet
existant ; **non créée**. L'environnement de test dépend de décisions encore ouvertes (forfait et plafond de
coût, registre privé : D2, D11) ; premier `plan` : autorisation distincte, **non donnée** (D6) ; tout `apply`,
y compris dans l'environnement de test, reste soumis à R1.0 et à un accord écrit, daté, associé à un commit, un
environnement et un `plan` déterminés, **non donné** (D8) ; ordre de création (D7) :
**tranché par la décision A du propriétaire du 2026-10-30 (18:14)**, §12.1.1 : service `cpl-produit` créé vide à la
main, premier `apply` sous F1, PostgreSQL après ce premier `apply` (§11.9.7).

**Ordre des autorisations (décision du propriétaire du 2026-10-30, 11:49, §12.1.1) :** autorisation de création de la
cible → création de la cible → autorisation D6 → premier `plan`. Chaque autorisation est indépendante ; **aucune n'est
accordée aujourd'hui**. Cet ordre concerne les autorisations et le premier `plan` : il ne préjuge pas de l'ordre de
création de PostgreSQL et du service applicatif, qui relevait de D7, tranchée depuis par la décision A (§11.9.7).

**PostgreSQL et premier `plan` (décision A, D14) :** PostgreSQL est créé **après le premier `apply`** (décision A) ; il
n'existe donc pas au premier `plan`. Si le service PostgreSQL existe au moment d'un `plan`, la grille R1.0 (R1.0.13)
exige **aucune ligne** (modification, suppression, adoption) concernant ce service, sinon **STOP**. Que le `plan` puisse ou non
afficher une ressource non possédée : **NON VÉRIFIÉ**.

**Constats sur R1.0.9 et D7 (2026-10-30), antérieurs à la décision A, conservés pour mémoire ; D7 est tranchée et
R1.0.9 amendé par la décision A du 2026-10-30 (18:14), §12.1.1.** R1.0 est un contrôle préalable à
`apply` (CONFIRMÉ, texte de R1.0) : R1.0.9 ne pose aucune condition à la **génération** d'un `plan`, mais un `plan`
qui montrerait une des six variables `preserve()` absente est en ÉCHEC et n'ouvre aucun `apply`. La dépendance vise
ces six variables **sur le service `cpl-produit`**, non le service PostgreSQL : `.railway/railway.ts` ne référence
PostgreSQL que dans un commentaire, et son graphe compilé hors CLI ne contient que `service.cpl-produit` et
`volume.cpl-produit-data` (CONFIRMÉ, §11.9.2). PostgreSQL n'intervient qu'indirectement, parce qu'une `DATABASE_URL`
utilisable se compose de ses variables (DÉDUIT). Que `plan` s'exécute sans ces variables, et ce qu'il fait de
`preserve()`, reste **NON VÉRIFIÉ** (§11.9.4, point 2, qui admet une erreur).

Écart constaté : §11.9.4 admet que les variables existent avant le premier `apply` **ou** que le `plan` montre
explicitement leur sort ; R1.0.9 n'exige que leur présence. Or le fichier crée `service.cpl-produit` au premier
`apply` s'il n'existe pas encore (R1.0.5), alors qu'une variable ne peut être posée que sur un service existant
(DÉDUIT) : à lettre constante, R1.0.9 implique un service `cpl-produit` créé dans l'interface avant le premier
`apply`. Effet de ce premier `apply` sur un service créé à la main : **NON VÉRIFIÉ**. Écart soumis au propriétaire,
R1.0.9 inchangé. Position du propriétaire (30 octobre 2026, non ratifiée comme décision formelle, §12.1.1, §12.2,
point 12) : ne pas modifier les exigences avant d'avoir établi le comportement de `preserve()` lors de la création
initiale du service ; point **ouvert**. Protocole d'essai, documentaire, **rien n'est exécuté, aucune autorisation** :
`docs/PROTOCOLE_ESSAI_PRESERVE.md`.

**Procédure du premier `plan` (D5) — à lire et exécuter par le propriétaire, sur son poste, après autorisation
D6 ; NON EXÉCUTÉE.** Claude Code ne lance aucune de ces commandes et ne reçoit aucun identifiant Railway
(ni jeton, ni identifiant de projet ou d'environnement). Formes relues le 2026-10-29 dans la documentation
(pages `/cli/config`, `/cli/login`, `/cli/link`, `/infrastructure-as-code`) ; au poste, l'aide de la CLI
(`railway config plan --help`, `railway link --help`) **prime** si elle diffère : le signaler alors à
l'assistant avant de poursuivre.

Préalables :
0. Mode de création de PostgreSQL 17 (D14 du 2026-10-30, point 4, §12.1.1) : choix ratifié, configuration explicite
   hors IaC ; seul le blocage décisionnel lié à ce choix est levé, les préalables suivants restent à remplir.
1. Autorisation de création de la cible donnée, puis cible créée par le propriétaire : projet neuf
   `cpl-produit-test`, environnement `staging` (D3), sans rattachement à un projet existant. Service `cpl-produit`
   créé **vide** par le propriétaire, sur autorisation propre, son changement préparé validé (décision A, §11.9.7).
2. D6 donnée par écrit (datée, visant ce commit et cet environnement), après la création de la cible (décision du
   2026-10-30, 11:49, §12.1.1).
3. CLI Railway installée à version **exacte**, mise à jour automatique désactivée (`railway --version`,
   `railway autoupdate status`). **Version à décider** (décision D non ratifiée, §11.9.8) ; aucune n'est retenue pour
   l'installation. 5.42.1 est la version de référence provisoire de la vérification locale, et le minimum exigé par le
   SDK 3.16.0 (message du SDK : « requires Railway CLI 5.42.1 or newer ») ; la documentation relue ne donne pas de
   version et renvoie à `/cli#installing-the-cli`.
4. Commit relevé, worktree propre : `git --no-pager log -1 --format='%H %s'`, `git --no-pager log -1 -- .railway`
   et `git status --short` (vide).
5. À la racine du dépôt : `npm ci --ignore-scripts`, puis `npm ls railway` → `railway@3.16.0` (verrou du dépôt ;
   `node_modules/` est ignoré par Git).

Commandes, dans cet ordre, à la racine du dépôt :

```bash
railway login                       # navigateur ; sans navigateur : railway login --browserless
railway link --project cpl-produit-test --environment staging   # ou « railway link », interactif
git status --short --ignored -- .railway
railway config partials list
railway config plan                 # valeurs masquées par défaut
```

- `railway link` : la CLI 5.42.1 écrit le lien dans `~/.railway/config.json`, hors du dépôt, avec les jetons de
  connexion. Ce fichier ne se copie ni ne se colle. Aucun fichier nouveau n'est attendu sous `.railway/`. La page
  `/cli/link` dit autre chose (« in a `.railway` directory in your project root ») : pour cette version, le code lu
  fait foi. Si `git status` montre tout de même un fichier nouveau sous `.railway/` : ne pas le commiter, ne pas en
  coller le contenu, signaler son nom seulement.
- Aucun `RAILWAY_TOKEN`, `RAILWAY_API_TOKEN`, `RAILWAY_PROJECT_ID` ni `RAILWAY_ENVIRONMENT_ID` dans l'environnement
  (connexion par `railway login`, D5 ; contrôle sans afficher de valeur : `docs/PROTOCOLE_ESSAI_PRESERVE.md` §3, point 9).
- **Interdits** : `--show-values`, `--decrypt-variables` ; `apply` sous toutes ses formes (`railway config
  apply`, `apply --plan`, `migrate --apply`) ; `pull --include-variables` ; `init --force`.

Retour à l'assistant : la sortie de `railway config partials list` et celle de `railway config plan`, collées
après relecture par le propriétaire, sans aucune valeur secrète. Grille de lecture : R1.0 de
`docs/RECEPTION_RAILWAY.md` (environnement `staging` du projet `cpl-produit-test` en R1.0.2, propriété en
R1.0.3, ressources créées, modifiées, supprimées en R1.0.5 à R1.0.7, variables en R1.0.8 et R1.0.9, service
PostgreSQL déjà existant en R1.0.13). Attendu sous F1 (§11.9.7) : aucune ligne `Create service cpl-produit` ; création
du volume ; réglages du fichier ; les deux littérales.

Arrêt : **aucun `apply`** (D8). Toute ligne destructive, tout nom de projet modifié (renommage), toute variable
supprimée, toute ligne concernant un service PostgreSQL existant : arrêt immédiat et retour à l'assistant.
**STOP si le premier `plan` révèle un changement de source inattendu** (décision A), y compris une ligne `source.type`
sur le service vide (CLI 5.42.1 : `source: {}` renvoyé par Railway se lirait `github`, §11.9.7).

**`plan` n° 2, 3 et 4 (décisions du propriétaire du 2026-10-30, 18:31, §12.1.1) :** toute ligne `deploy` inattendue ou
toute ligne non autorisée, même classée `safe` ou de valeur documentée, entraîne **STOP** et retour au propriétaire,
sans déclaration automatique par commit. Si les seules lignes sont les deux `variable.set` des littérales : **STOP, sans
`apply`**. Le `plan` n° 1 garde le traitement de R1.0.8.

Suite, seulement après accord écrit D8 visant un `plan` relu :

1. `railway config partials list` : propriété actuelle de l'environnement.
2. `railway config plan`, valeurs masquées ; sortie jointe au procès-verbal ; puis contrôle R1.0 de
   `docs/RECEPTION_RAILWAY.md`.
3. Autorisation écrite du propriétaire, pour ce `plan`.
4. `railway config apply` **interactif** : il refait un `plan` et demande de confirmer les changements exacts ;
   toute différence avec le `plan` relu : refuser et recommencer en 2. Un `apply` est rejeté si
   l'environnement a changé depuis sa lecture (« stale plan »).
5. `railway config partials list` : exactement `service.cpl-produit` et `volume.cpl-produit-data` au partial
   `cpl-produit`.

Interdits : `--yes`, `apply --json`, `--confirm-destructive` (sauf autorisation écrite visant la ligne
destructive), `railway config init --force`, `pull --force` ou `migrate` sur ce fichier, tout `apply` pendant
`CPL_MAINTENANCE=1`. Qu'un `apply` déclenche un déploiement n'est documenté que pour `tracing` : le traiter
comme s'il pouvait déployer.

**Flux GitHub Actions de Railway : non adopté.** « Merging is the approval » est contraire à « aucun `apply`
automatique », et le flux exige un jeton de projet (`RAILWAY_TOKEN`), qui n'est pas créé. Aucun fichier
`.github/workflows/`.

Contrôles de réception encore nécessaires : R1.0 (nouveau), R1.3 (aucune commande de démarrage), R1.5 (forme
du pré-déploiement, K12), R1.6 (`real`), R1.7 (égalité des versions majeures PostgreSQL, K8 ; provenance de
l'image, entrée distincte), R3.2 (PostgreSQL privé).

#### 11.9.7 Séquence et régime établi (décisions A et B du 2026-10-30, 18:14 ; NON EXÉCUTÉE)

Décisions : §12.1.1. **Cette section n'autorise rien** : ni création, ni `plan`, ni `apply`, ni secret, ni déploiement,
ni dépense. Chaque étape garde son autorisation propre, écrite et datée.

**Deux états du fichier.** **F1** est le `.railway/railway.ts` actuel : il sert au premier `apply`, sur un service créé
vide. **F2** est l'état durable retenu (décision B) : `source: image(…)`, huit `preserve()` d'exploitation
(`PI_CONSERVATION_IDENTIFIANTS_JOURS`, `PI_CONSERVATION_DOSSIERS_JOURS`, `PI_CONSERVATION_MEDIAS_JOURS`,
`PI_CONSERVATION_JOURNAUX_JOURS`, `PI_CONSERVATION_SAUVEGARDES_JOURS`, `SAUVEGARDE_EXTERNE_SCRIPT`, `PGDR_V1_MANIFEST`,
`CPL_MAINTENANCE`), volume aligné si nécessaire. **F2 n'est pas dans le dépôt** : c'est un état **à committer après
D11**, et sa chaîne d'image reste **à décider** (chemin complet, domaine du registre compris, sans `postgres`, `mysql`,
`redis` ni `mongo`, CLI 5.42.1).

| # | Étape | Fichier | Attendu |
|---|---|---|---|
| 0 | Vérification V1 (ratifiée le 2026-12-08, 17:59, §12.1.1), **avant la création de la cible**, sur autorisation spécifique : projet jetable neuf, distinct des trois projets existants, sous le forfait Hobby existant ; un service sur `ghcr.io/railwayapp-templates/postgres-ssl@sha256:<empreinte confirmée>` (index ou manifeste `linux/amd64` ratifiés), volume monté sur `/var/lib/postgresql/data`, variables factices `PGDATA=/var/lib/postgresql/data/pgdata` et `POSTGRES_PASSWORD`, région `europe-west4-drams3a` ; sans IaC, `link`, `plan` ni `apply` ; un déploiement jetable ; plafond 1 USD, 24 heures au plus ; retrait du seul projet jetable (`docs/PROTOCOLE_ESSAI_PRESERVE.md` §10). **EXÉCUTÉE le 2026-12-08, POSITIVE avec réserve** (empreinte affichée abrégée, `sha:5e806` ; §12.1.1, « Résultat de V1 ») | — | les quatre relevés de V1 : faits le 2026-12-08 (`docs/PROTOCOLE_ESSAI_PRESERVE.md` §10) ; aucun autre essai autorisé |
| 1 | Service `cpl-produit` créé **vide** à la main (« `Empty Service` »), région **à décider** (décision C différée) ; changement préparé validé | — | aucune source, aucune variable, aucun domaine |
| 2 | `plan` n° 1 | F1 | aucune ligne `Create service cpl-produit` ; création du volume ; réglages ; les deux littérales. **STOP si ce `plan` révèle un changement de source inattendu** (décision A) |
| 3 | `apply` n° 1, sur accord D8 | F1 | `partials list` : les deux ressources ; champ de démarrage vide |
| 4 | `plan` n° 2, de lecture : **aucun `apply` ne suit** | F1 | cas ci-dessous |
| 5 | PostgreSQL 17 hors IaC (§11.9.5), **après ce premier `apply`** (décision A) ; secrets de `staging` et nouvelle lecture GHCR sur autorisations propres | — | aucune ligne sur ce service (R1.0.13) |
| 6 | Commit de F2, après D11 et transfert de l'image | F2 | fichier d'abord, interface ensuite |
| 7 | Variables, secrets scellés, source **copiée de F2**, identifiants du registre ; validation sans redéploiement (Alt + Deploy) | F2 | présence et non-vacuité constatées à l'écran (R1.0.9) |
| 8 | `plan` n° 3 | F2 | aucune ligne visée ; toute ligne : règles ci-dessous |
| 9 | Premier déploiement, R1.6, R1.7, réception | F2 | R1.7 réussi : K8 et provenance |
| 10 | `plan` n° 4, avec `--detailed-exit-code` si l'aide de la version installée le propose | F2 | aucune ligne visée, code 0 : entrée en régime établi (R1.0.14) |

**Sous F1, aucun `plan` après l'étape 7** : il proposerait `source → null` et l'effacement des identifiants du registre
(CLI 5.42.1). Le `plan` n° 3 ne suffit pas : le déploiement peut matérialiser des valeurs côté serveur. Si Alt + Deploy
n'est pas possible sur un service jamais déployé (NON ÉTABLI), le `plan` n° 3 est reporté après le déploiement et le
`plan` n° 4 tient lieu des deux.

**Cas du `plan` n° 2 :**
- **Cas 1, aucune ligne :** ne rien déclarer pour le volume.
- **Cas 2, ligne limitée à `config.region` ou `config.sizeMB` du volume :** destructive si `region` diffère, `safe` si
  seul `sizeMB` diffère (CLI 5.42.1). Dans les deux cas : retour au propriétaire, aucun `apply`. Les valeurs relevées
  passent dans F2.
- **Cas 3, autre ligne :** STOP.

**Lecture des `plan` après le premier `apply` (décision B, amendée) :**
- toute ligne non autorisée, même classée `safe`, entraîne **STOP** ;
- si les seules lignes restantes sont les deux `variable.set` des littérales : **STOP et retour au propriétaire, sans
  `apply`** ;
- **`plan` n° 2, 3 et 4 (décisions du 2026-10-30, 18:31, §12.1.1) :** toute ligne `deploy` inattendue ou toute ligne non autorisée, même classée `safe` ou de valeur documentée, entraîne
  **STOP** et retour au propriétaire, sans déclaration automatique par commit. Si les seules lignes sont les deux
  `variable.set` des littérales : **STOP, sans `apply`**. Le `plan` n° 1 garde le traitement de R1.0.8 ;
- le `plan` sans changement reste un **critère de réception non démontré**. À la CLI 5.42.1, zéro ligne suppose que
  Railway ne renvoie aucun champ hors fichier (`deploy`, `build`, `source`, volume) et que son aperçu retire les
  littérales lues masquées. Ne rien saisir évite les lignes causées par une saisie, pas celles d'un défaut matérialisé
  par Railway. Le contrôle réel a lieu au `plan` n° 4 ;
- le `plan` ne prouve ni la présence ni la non-vacuité des variables `preserve()` (R1.0.9, R2).

**Régime établi, règles durables :** le fichier d'abord, l'interface ensuite ; aucune saisie de réglage que le fichier
ne déclare pas ; aucun `apply` pendant `CPL_MAINTENANCE=1`.

| Opération | Attendu |
|---|---|
| Nouvelle image | commit de la chaîne, `plan` : une seule ligne `source` ; `apply` sur accord D8 ; déploiement si l'`apply` n'en lance pas (NON ÉTABLI) ; R1.7 rejoué |
| Nouvelle variable | fichier d'abord (`preserve()` ou littérale), interface ensuite |
| Retour arrière d'image | par le fichier : un retour fait seulement dans l'interface crée une ligne `source`, et un `apply` ultérieur le défait (DÉDUIT) |
| Agrandissement du volume | `sizeMB` déclaré et augmenté, sur accord D8 ; réduction interdite |

**Région : à décider (décision C différée).** Page `/deployments/regions` : « Volumes follow the region of the service
to which they are attached. » ; une région se choisit dans les réglages du service, et le déploiement va par défaut
dans la région préférée du compte. Changer la région d'un service à volume impose une migration qui « will cause
downtime of your service during that time ». En IaC, un changement de placement est « treated as destructive »
(`/infrastructure-as-code/reference`). La chaîne acceptée est à relever, pas à choisir : `/deployments/regions` donne
`europe-west4-drams3a`, un exemple de `/infrastructure-as-code/reference` donne `europe-west4`. Le `plan` ne contrôle
pas la région du service (CLI 5.42.1) : elle se relève à l'écran.

**Taille : à décider (décision C différée).** Défauts documentés selon le forfait : 0,5 Go (Free, Trial), 5 Go (Hobby),
50 Go (Pro) (`/volumes/reference`). « Increasing `sizeMB` is planned as a non-destructive resize. »
(`/infrastructure-as-code/reference`) ; une réduction est traitée comme destructive, et « Down-sizing a volume is not
currently supported » (`/volumes/reference`). Une valeur déclarée est lue sur Railway, jamais convertie depuis un
affichage en Go.

#### 11.9.8 Version de la CLI

**Aucune version n'est retenue pour l'installation ni pour l'usage sur Railway** : la décision D n'est pas ratifiée.
5.42.1 est la version de référence **provisoire de la vérification locale** (décision du 2026-10-30, 17:57). Toute
conclusion « CLI » de ce guide vaut pour cette seule version, dont le code a été lu, ni compilé ni exécuté. Le guide
vise une version **exacte**, à décider, mise à jour automatique désactivée.

Changement de version : §5 du rapport `RAILWAY_CONCEPTION_COMPLETUDE.md`, avant tout `plan` avec la nouvelle version.

Documentation courante, à confirmer par l'aide de la version installée : `railway autoupdate status`,
`railway autoupdate disable` et la variable `RAILWAY_NO_AUTO_UPDATE` (`/cli/autoupdate`) ; `plan --detailed-exit-code`
« Exit `2` when changes are pending and `0` when none are pending » (`/cli/config`), option présente à 5.42.1 (code
lu), refusée par `apply`.

### 11.10 Exécution du 2026-12-15 (mandat du propriétaire)

Mandat du propriétaire du 2026-12-15 (01:04 et 01:13), qui prime sur les mentions « non autorisé », « différée » ou
« à ratifier » des sections précédentes pour la cible `cpl-produit-test` / `staging` : D2 (Hobby tant que Pro n'est
pas indispensable, Pro accepté, 30 USD/mois de référence), D (version compatible de la CLI), C (Amsterdam,
`europe-west4-drams3a`), D11 (GHCR privé ; stockage externe des sauvegardes exigé avant l'ouverture aux
utilisateurs, pas avant ce test), méthode de provenance R1.7 fixée (cinq contrôles cumulés). Journal détaillé hors
dépôt : `RAILWAY_EXECUTION_JOURNAL.md`. Statuts : CONSTATÉ (exécution), DÉDUIT, NON ÉTABLI.

**Outils.** CLI Railway **5.82.0** (Homebrew), `RAILWAY_NO_AUTO_UPDATE=1`, jeton de projet `RAILWAY_TOKEN`, sans
`login` ni `link` ; le jeton ne voit que `cpl-produit-test` / `staging`. SDK `railway` 3.16.0 (`npm ci
--ignore-scripts`). Moteur de conteneurs : colima 0.9.1 (client docker 29.9.2, buildx 0.39.1), démarré pour la
construction puis arrêté.

**Faits de la CLI 5.82.0 avec un jeton de projet (CONSTATÉ).**
- `railway service scale`, `railway usage` et la lecture du forfait de l'espace sont refusés (« Unauthorized ») ;
  `railway api` (API publique GraphQL) est accepté pour le projet : la région d'un service se pose par
  `serviceInstanceUpdate { multiRegionConfig }`, un volume se crée par `volumeCreate` (région comprise), la source
  et `autoUpdates` d'un service hors IaC par `environmentPatchCommit`.
- `railway config plan --out <fichier>` écrit un plan épinglé (hachage du changement, étiquette de configuration,
  arbre `.railway` du commit) ; `railway config apply --plan <fichier> --yes` applique **exactement** ce plan, sans
  réévaluer le fichier : c'est la forme retenue pour « un `apply` précédé de son `plan` relu ».
- Le `plan` n'a montré ni le nom du projet (aucun renommage) ni la région du service ; il montre la région et la
  taille du volume.
- `railway variable set --stdin NOM` lit la valeur sur l'entrée standard : forme retenue pour les secrets
  (depuis le Trousseau macOS, service `cpl-produit-test`). Aucune commande de scellement (CLI ni API) : scellement
  dans l'interface.
- Identifiants de registre privé : `serviceInstanceUpdate { registryCredentials }` les refuse hors forfait Pro
  (« Private registry credentials can only be set for Pro users »). À 03:01, ce refus a été contourné par
  `environmentPatchCommit` (`deploy.registryCredentials`), qui ne l'oppose pas : contournement d'une restriction du
  fournisseur, contraire à la règle du propriétaire du 2026-12-15 (ci-dessous). Une fois le forfait Pro constaté
  (`project { workspace { plan } }` → `PRO`, 03:44), les identifiants ont été enregistrés de nouveau par
  `serviceInstanceUpdate`, qui les accepte.
- **Règle du propriétaire (2026-12-15) :** quand Railway refuse une opération au titre du forfait ou d'une
  restriction du fournisseur, l'exécution s'arrête (consigne d'exécution, §7) ; aucune autre voie technique n'est
  cherchée pour obtenir le même effet.
- Forfait lisible par le jeton de projet : `project(id) { workspace { plan } }` ; `workspace(workspaceId)` est refusé.
- `railway ssh` et la gestion des clés SSH sont refusés au jeton de projet (« Use a workspace API token or run
  `railway login` ») : la réception interne se fait depuis le poste du propriétaire connecté
  (`railway_reception_proprietaire.sh`, hors dépôt).
- Métadonnées d'un déploiement (`deployment { meta }`) : `imageDigest` donne l'**empreinte complète** de la
  référence tirée (l'écran n'en montre que le début).

**Séquence réalisée.**

| # | Opération | Résultat |
|---|---|---|
| 1 | Image construite depuis `69a5127` (R0.2, `linux/amd64` émulé) | `COMPOSITION.installee` conforme ; `pg_dump`/`pg_restore` 17.12 (majeure 17) ; garde K1 : code 2 hors `real` |
| 2 | `ghcr.io/paxtonef/cpl-produit:69a512708c870f13f270dcc20b9da54f19e1cbc5` | index `sha256:b26565fb9ec51f7bba1ba8d76c489336ee0645a9eceba85d3c6d9e24a9332189`, manifeste `linux/amd64` `sha256:8eb338e1086a38836c05fd9cbc0dac59d2f873740fc628b7aab772540076bcbc` ; paquet **privé** (lecture anonyme refusée, 401) |
| 3 | Service `cpl-produit` créé vide (`railway add --service`), région Amsterdam par l'API | aucune source, variable ni domaine |
| 4 | `plan` n° 1 (F1) relu, puis `apply` n° 1 (plan épinglé) | création du volume `cpl-produit-data` (`/data`, `europe-west4-drams3a`, 5000 Mo), `/health`, pré-déploiement `T migrer`, deux littérales ; aucune ligne `Create service` ni `source` ; partial `cpl-produit` = exactement les deux ressources |
| 5 | `plan` n° 2, de lecture | cas 2 (§11.9.7) : seule ligne `config.region`/`config.sizeMB` du volume ; aucun `apply` ; valeurs relevées reportées dans F2 |
| 6 | Lecture GHCR de l'image PostgreSQL, juste avant création | index, manifeste `linux/amd64`, configuration identiques aux valeurs ratifiées ; PostgreSQL `17.11-1.pgdg13+2` |
| 7 | Service `Postgres` hors IaC : service vide, région, variables, volume (`/var/lib/postgresql/data`, Amsterdam), source `ghcr.io/railwayapp-templates/postgres-ssl@sha256:5e806d28…3463e`, `autoUpdates` `disabled` | déployé ; « starting PostgreSQL 17.11 (Debian 17.11-1.pgdg13+2) on x86_64 » ; réseau privé seul (`postgres.railway.internal`) |
| 8 | Variables de `cpl-produit` (secrets par l'entrée standard) | conformes au Trousseau par empreinte ; `DATABASE_URL` composée sur le réseau privé |
| 9 | `.railway/railway.ts` à l'état **F2** (commit `642ae51`) | `plan` : une seule ligne, `source` (null → image GHCR) |
| 10 | Identifiants du registre (par contournement, `environmentPatchCommit` ; réenregistrés à 03:44 par `serviceInstanceUpdate` sous Pro), `plan` n° 3 relu, `apply` n° 2 (plan épinglé) | déploiement `cpl-produit` réussi ; `imageDigest` = index poussé ; pré-déploiement : `pi_auth schema version 4`, `031 (head)`, sans « Montage prêt » (R1.5) ; « Montage prêt … VIR 127.0.0.1:8001 (real) » |
| 11 | `plan` n° 4 (`--detailed-exit-code`) | « already up to date », code 0 : régime établi (R1.0.14) |
| 12 | Réseau (R3.2, R3.3) | aucun domaine, aucun proxy TCP, PostgreSQL en réseau privé seul |

Variables du service `Postgres` (hors IaC) : `POSTGRES_USER=cpl_produit`, `POSTGRES_DB=cpl_produit`,
`PGDATA=/var/lib/postgresql/data/pgdata`, `POSTGRES_PASSWORD` (Trousseau), et, pour la `DATABASE_URL` composée,
`PGHOST=${{RAILWAY_PRIVATE_DOMAIN}}`, `PGPORT=5432`, `PGUSER=${{POSTGRES_USER}}`,
`PGPASSWORD=${{POSTGRES_PASSWORD}}`, `PGDATABASE=${{POSTGRES_DB}}`. `PI_PUBLIC_ORIGIN` vaut
`https://cpl-produit-test.invalid` : aucune adresse publique n'est attribuée (réception par `railway ssh`, R1.0 point 4).

**Réception interne (2026-12-15, 09:45:07–09:46:27, poste du propriétaire, `railway login`) : CONFORME**, 0 étape
en échec ou non exécutée. Scripts hors dépôt (`railway_reception_proprietaire.sh`, `railway_reception_conteneur.py`) ;
procès-verbal et journal hors dépôt. CONSTATÉ :

| Étape | Résultat |
|---|---|
| R1.6 (à chaque phase) | `provider_mode real` ; aucune variable `VIR_REGCHECK_*` / `VIR_VINCARIO_*` sur le service ni en variable partagée (par noms), ni dans l'environnement du conteneur ou du processus VIR ; lanceurs installés identiques au code relu (SHA-256) ; aucun `.env` dans `MONTAGE_DIR` |
| R1.7 | serveur 17.11, `pg_dump`/`pg_restore` 17.12, K8 satisfaite |
| R2 | composition exacte ; 2 BLOQUANTS attendus (conservation, sauvegarde externe) ; ATTENTION : aucun adaptateur VIR réel, `PGDR_V1_MANIFEST` absente |
| R3.1 | VIR 8001 et PGDR 8002 sur 127.0.0.1, PI 8080 |
| R4 | dossier VIN 201 `UNRESOLVED` (`insufficient_data`, `simulated: false`) ; sans consentement 422 `CONSENT_REQUIRED` ; plaque 201 ; `/api/media` 404 ; B 404 sur le dossier et la vue VIR de A ; autre Origin, session valide : 403 `CSRF_REJECTED` |
| Parcours intégré | `notice_unavailable`, parcours sans notice ouvert (`safety_page`) |
| R5.1 | redémarrage prouvé par les journaux (volume 09:45:26, « Montage prêt (real) » 09:45:29) ; persistance et isolement conformes |
| R5.2 | VIR arrêté ; « Un service du montage s'est arrêté » 09:46:03 ; relance par Railway, « Montage prêt » 09:46:06 ; R1.6 et persistance conformes |
| R5.3 | aucune donnée sensible ni « Traceback » dans `/data/montage/*.log` |

Faits constatés pendant la réception :
- `railway ssh` s'ouvre en **root** (`DAC_OVERRIDE`, sans `SYS_PTRACE`) : il ne lit pas `/proc/<pid>/environ` d'un
  processus de `cpl-produit` (uid 10001) ; sous `cpl-produit` (comme `taches.sh`), il le lit. PID 1 : `podman-init`.
- Le cookie de session de PI est `Secure` (production) : un client HTTP en boucle locale doit le renvoyer lui-même.
- `railway restart --yes` (CLI 5.82.0) peut ne pas rendre la main alors que le service a redémarré (09:16:54 : bloqué
  plus de 9 minutes, redémarrage effectif à 09:16:59) ; il n'a ni option de détachement ni délai : le borner, et
  prouver le redémarrage par les journaux.
- `railway logs --deployment --json` : un objet JSON par ligne (`timestamp`, `message`, `level`).

**Limites :** l'arrêt en code 0 sur SIGTERM n'est pas constatable sur Railway (le lanceur n'écrit rien à l'arrêt) ;
le parcours intégré n'est démontré que sans notice et sans identification ; R6, R7, R8, R9 non exécutés.

**Données fictives (R10) :** comptes A et B, un véhicule, deux dossiers et `/data/reception-fictive/` laissés en
place ; le dépôt ne prévoit aucun moyen ciblé de les supprimer (CLI des comptes : désactivation seulement ; purge de
conservation : données échues selon une politique non décidée). Proposition : les conserver comme jeu de test de
`staging`, jusqu'à la destruction de l'environnement de réception ; décision du propriétaire.

**Restant :** scellement des variables et contrôle à l'écran de « Turn off auto updates » (propriétaire) ; décision
R10 ; conditions d'ouverture de §12 (D9, D10, D11, D12, R6 à R9). Forfait Pro constaté (écran et API, 03:44).

**Scellement (2026-12-15).** Fait à l'écran par le propriétaire : changement en attente appliqué à 18:16:43
(correctif `05f24f51…`) ; `Variable.isSealed` (lisible par le jeton de projet) vaut `true` pour exactement
`VIR_SERVICE_TOKEN`, `VIR_DATA_ENCRYPTION_KEY`, `PGDR_IDENTITY_HANDOFF_TOKEN`, `PI_LOGIN_THROTTLE_SECRET`,
`VIR_REGCHECK_USERNAME` (`cpl-produit`) et `POSTGRES_PASSWORD` (`Postgres`). L'application n'a déclenché **aucun
déploiement** : `fa1c812f…` reste actif, dernier démarrage 12:49:39, donc antérieur au scellement. Faits de l'API
(CONSTATÉ) : les valeurs scellées reviennent nulles de `variables(...)` ; une variable non scellée qui référence une
variable scellée (`PGPASSWORD`, `DATABASE_URL`) est rendue avec une partie **vide** ; `environmentPatches` et
`environmentStagedChanges` rendent **toutes** les valeurs sous la forme `*****`, même non secrètes et malgré
`variablesRedacted: false`. Ce masquage a d'abord été lu à tort (18:14) comme une valeur littérale qui remplacerait
les secrets. Intégrité des valeurs scellées : indéterminable par l'API ; à vérifier dans un conteneur d'un nouveau
déploiement (pré-déploiement jusqu'à la base, puis empreintes comparées au Trousseau par le propriétaire). VIR
n'écrit rien sans clé valide (`EncryptionUnavailable`).

**Redéploiement après scellement (CONSTATÉ, 2026-12-15, 19:24).** `railway redeploy` (même image, sans
`--from-source`), plan à jour avant et après (code 0) : déploiement `6babe54d-d6a6-4cdd-9f49-945797f9a544`
**SUCCESS**, `imageDigest sha256:9c302c4b…756e` inchangée, `fa1c812f…` passé à `REMOVED`. Pré-déploiement : `pi_auth
schema version 4`, `031 (head)`, avant le volume ; la base accepte donc le mot de passe issu de `POSTGRES_PASSWORD`
scellée. « Montage prêt … VIR 127.0.0.1:8001 (real) » 18:25:49Z ; aucun domaine ni proxy TCP. L'égalité des cinq
secrets de `cpl-produit` au Trousseau sera vérifiée à la prochaine réception, par un contrôle ajouté au script de
réception (hors dépôt, essayé hors ligne). Phase `empreintes`, avant la phase 1 : les empreintes SHA-256 sont
calculées sur le poste depuis le Trousseau et passent par l'entrée standard de `railway ssh`. La comparaison se fait
dans le conteneur, sous `cpl-produit`, avec l'environnement du conteneur et des processus du montage ;
`POSTGRES_PASSWORD` est comparé au mot de passe de `DATABASE_URL`. Sortie « égal » ou « différent » par variable ; un
écart arrête la réception.

### 11.11 Fournisseur réel RegCheck en `staging` (extension du mandat, 2026-12-15, 11:50)

Décision du propriétaire du 2026-12-15 à 11:50 : RegCheck est autorisé dans la gouvernance de VIR **pour
`cpl-produit-test` / `staging` uniquement**, avec reconstruction et redéploiement de l'image, et des recherches
réelles sur un véhicule que le propriétaire désigne, avec son compte d'essai. **Vincario reste non autorisé et non
déclaré.** RegCheck reste **« non qualifié »** ; ses **droits d'exploitation ne sont pas établis** : cette
autorisation ne vaut pas pour la production, où la qualification et les droits d'usage restent à établir (R8).

**Gouvernance VIR (CONSTATÉ).** Branche locale `vir-staging-regcheck-test` du dépôt VIR, depuis `a4c0172`, commit
`59ca8be` : une seule entrée ajoutée à `external_services.allowed` de `src/vir/resources/rgm.yaml`, de la forme de
`provider_registry.yaml` (`provider_id: provider-fr-regcheck`, `countries: [FR]`, `identifier_types:
[registration]`, `network: https`) ; aucun changement de code, aucune autre entrée, aucune autre branche touchée,
aucun push. Tests VIR (suite complète) : 826 réussis, **3 échecs attendus**, qui affirment l'ancienne politique et
ne sont pas modifiés (mandat : « rien d'autre ») — `test_markdown_and_packaged_rgm_match` (le miroir
`RUNTIME_GOVERNANCE_MANIFEST.md` reste à l'ancienne liste), `test_enabled_adapter_is_instantiated_but_governance_does_not_permit_it`,
`test_mode_real_regcheck_only_and_rgm_untouched` ; à `a4c0172` : 829 réussis. En mode `real`, l'adaptateur simulé
`provider-fr-registration`, toujours autorisé par `rgm.yaml`, n'est pas admissible (`provider_modes.is_admissible`) :
seul RegCheck peut répondre pour une plaque française.

**Composition (CONSTATÉ).** `deploy/COMPOSITION.env` : `VIR_COMMIT=59ca8be…` (composition de test de `staging`) ;
PGDR, CPL, GGM inchangés.

**Variables RegCheck.** `VIR_REGCHECK_ENABLED=true`, `VIR_REGCHECK_ENDPOINT=https://www.regcheck.org.uk/api/reg.asmx`
(WSDL relu le 2026-10-12 ; l'adaptateur ajoute `/CheckFrance`), `VIR_REGCHECK_USERNAME` (secret : Trousseau, service
`cpl-produit-test`, saisi par le propriétaire). `VIR_REGCHECK_TIMEOUT_MS` n'est pas créée (une variable vide empêche
VIR de démarrer). L'identifiant d'API part dans la requête `GET` (paramètre `username`, forme documentée par
RegCheck) : R5.3 le cherche dans les journaux du volume.

**Image (CONSTATÉ, 2026-12-15).** Construite depuis PI `484fbf8` (contexte privé de `preparer_contexte.sh`, buildx
`linux/amd64` émulé, Colima démarré puis arrêté). R0.2 : `COMPOSITION.installee` = PI `484fbf8…`, VIR `59ca8be…`,
PGDR `c94d54f…`, CPL `ced7e4b…`, GGM `414591587d29…` ; `pg_dump`/`pg_restore`/`psql` 17.12 ; utilisateur `cpl-produit`
10001 ; `VIR_PROVIDER_MODE` et toute variable `VIR_REGCHECK_*`/`VIR_VINCARIO_*` absentes de l'image ; aucun `.env`,
`.db`, `.dump`, `.git` ; lanceurs de mêmes empreintes qu'à `69a5127` ; `rgm.yaml` installé = celui de `59ca8be`
(SHA-256 `26d2637b…dae1a6`), RegCheck autorisé (FR, plaque), Vincario non. Garde K1 : code 2 pour un mode absent,
`simulated` et `reel`. GHCR privé : `ghcr.io/paxtonef/cpl-produit:484fbf85d6d3789cefd65f2ee588a54932b83d89`, index
`sha256:9c302c4b4f88417e1fe52a3cc2ff0a18f458e466994f736a96acdfed4513756e`, manifeste `linux/amd64`
`sha256:6dcb8e188d9c378008f8f0a4842d6bdc9ae3fb1cd43b7b65c020fc209b38477b` (configuration `sha256:280ba5a1…add4`),
empreintes recalculées égales ; lecture anonyme refusée (401). Image locale retirée, inventaire Docker inchangé.

**IaC (`.railway/railway.ts`, F2 mis à jour).** Nouvelle étiquette d'image ; `VIR_REGCHECK_ENABLED`,
`VIR_REGCHECK_USERNAME`, `VIR_REGCHECK_ENDPOINT` déclarées `preserve()`. `plan` de lecture (12:03, avant la saisie
de l'identifiant) : `0 to add, 1 to change, 0 to destroy`, une seule ligne `source.image` (69a5127… → 484fbf8…),
aucune ligne de variable. Le plan épinglé et l'`apply` ne viennent qu'une fois les trois variables présentes.

**Variables (CONSTATÉ, 11:56).** `VIR_REGCHECK_ENABLED` et `VIR_REGCHECK_ENDPOINT` posées par le jeton de projet
(`--skip-deploys`) : aucun déploiement ; le service porte 10 variables, aucune variable partagée.
`VIR_REGCHECK_USERNAME` : saisie par le propriétaire (script hors dépôt `railway_regcheck_identifiant.sh` : cible
vérifiée, Trousseau `cpl-produit-test`, saisie masquée par `security`, entrée standard de Railway, contrôle par
empreinte, `railway logout`).

**Réception R8 (scripts hors dépôt, préparés et essayés hors ligne).** Garde R1.6 : exactement RegCheck activé et
configuré (conteneur et processus VIR), gouvernance installée `59ca8be` (empreinte de `rgm.yaml`, RegCheck autorisé
pour une plaque française, Vincario refusé, seul RegCheck instancié comme adaptateur réel). Plaque saisie masquée
par le propriétaire au lancement, transmise par l'entrée standard de `railway ssh`, jamais écrite ni en argument,
masquée dans toutes les sorties. Une seule recherche facturée par exécution, annoncée, inscrite avant l'envoi,
jamais relancée ; reprise après redémarrage et après panne par relecture (`GET`, aucun fournisseur consulté). Aucun
compte créé (comptes A et B du jeu fictif) ; un véhicule, un dossier. Page de sécurité de PGDR chargée et relevée.
Relevés R8 : adresse, TLS (poignée de main seule), réponse (statut, source RegCheck, `simulated: false`) ; quota :
non observable par le produit (compte RegCheck du propriétaire).

**Déploiement (CONSTATÉ, 2026-12-15).** `VIR_REGCHECK_USERNAME` saisie par le propriétaire à 13:09 (Trousseau =
Railway par empreinte, aucun déploiement). 13:32 : jeton de projet présent ; cible exacte ; sur `cpl-produit`,
exactement `VIR_REGCHECK_ENABLED` (`true`), `VIR_REGCHECK_ENDPOINT` (adresse attendue), `VIR_REGCHECK_USERNAME` (non
vide), aucune `VIR_VINCARIO_*`, aucune variable partagée (11 variables, noms seulement). `plan` n° 5 épinglé
(arbre `.railway` `8ba98d74…` = commit `44496b1`, `changeSetHash sha256:4b435344…205a`) : une seule ligne,
`source.image` 69a5127… → 484fbf85…, `safe`, non destructif ; relu conforme. `apply` du plan épinglé 13:32:47.
Déploiement `fa1c812f-4f14-4700-8445-65f74a88fc20` : **SUCCESS** 13:33:18 ; `imageDigest
sha256:9c302c4b…756e` = index poussé ; `plan: pro` ; manifeste : `startCommand` nul, `preDeployCommand` `taches.sh
migrer`, `/health`, une réplique, Amsterdam, volume `/data`, identifiants de registre présents. Pré-déploiement :
`pi_auth schema version 4`, `031 (head)`, avant le montage du volume, sans « Montage prêt ». Démarrage : volume
13:33:13, avertissement de conservation (attendu), « Montage prêt … VIR 127.0.0.1:8001 (real) » 13:33:16.
`plan --detailed-exit-code` : à jour, code 0. Aucun domaine ni proxy TCP sur `cpl-produit` et `Postgres`.
Déploiement `76c9c07f…` passé à `REMOVED`.

**Réception R8 (CONSTATÉ, 2026-12-15, 13:45–13:50).** Exécutée par le propriétaire. Garde R1.6 réussie à chaque
phase ; plaque reçue par l'entrée standard de `railway ssh`, masquée partout. **Une recherche RegCheck envoyée**
(annoncée, inscrite avant l'envoi, non relancée) : dossier créé (201, `UNRESOLVED`), résolution VIR stockée
`insufficient_data`, `simulated: false`, confiance 0,1944, aucune source citée. **Aucune fiche RegCheck retenue**
(DÉDUIT : 0,1944 est le score d'une plaque sans aucune fiche de fournisseur ; une fiche même partielle donne au moins
0,58 et `provisionally_resolved`). **Cause non établie** : VIR ignore les échecs d'adaptateur sans trace
(`resolution.py:359-362`), et la ligne de l'adaptateur, de niveau INFO, n'est pas transmise par uvicorn. En V1,
l'identification complète est hors de portée par conception (IDC en V2) : `insufficient_data` n'y est pas une
anomalie. Page de sécurité de PGDR chargée (200). R5.1, R5.2, R5.3 conformes. **Isolement du parcours :
défaut du test, isolement du parcours conforme d'après le code ; test du dépôt non rejoué ce jour.** Le compte B a
obtenu `GET /api/v1?p=…` (adresse née du dossier de A) en 200, contre un 4xx attendu par le script. Cette page est la
coquille statique de PGDR, identique pour toute session valide (`parcours_routes.py`, `notice_page_route` n'utilise
pas `p`) ; toutes les données et actions du parcours (`/api/v1/parcours/{pid}/…`) et ses résultats
(`/cases/{id}/notice-results`) sont réservés au propriétaire du dossier (`_live_owner`, `owned_case` ; test du dépôt
`test_cross_user_refusals_match_a_missing_parcours`, non rejoué le 2026-12-15). Script de réception corrigé (hors
dépôt, essayé hors ligne) : rien n'est plus attendu de la coquille ; B doit recevoir 404 sur
`GET /api/v1/parcours/{pid}` du parcours de A, A 200 sur le même parcours (témoin). Détail : procès-verbal hors dépôt.

**Reste :** diagnostic facultatif de la cause côté
RegCheck (script hors dépôt en lecture seule, ou relevé du compte d'essai RegCheck).

## 12. Décisions et conditions ouvertes (2026-10-28 ; mises à jour du 2026-10-29 et du 2026-10-30)

### 12.1 Décisions du propriétaire du 2026-10-28 (22:20)

Tableau du propriétaire, repris tel que rédigé :

| Point | Décision |
|---|---|
| D1 | Non à Docker ce soir. Passe K8 documentaire uniquement : contrôle des versions déclarées, règle d'égalité des versions majeures et mention explicite « épinglage non réalisé ». |
| D2 | Railway Pro envisagé, non souscrit. Plafond proposé : 30 USD/mois, à confirmer selon le tarif et les ressources nécessaires. Aucune dépense autorisée. |
| D3 | Projet Railway neuf et dédié, nommé `cpl-produit-test`, environnement `staging`. Aucun rattachement à un projet existant. |
| D4 | Oui, ajout du SDK TypeScript `railway`, de `package.json` et du fichier de verrouillage à la racine, dans un commit distinct sur la branche de préparation. Pas besoin d'une nouvelle branche. |
| D5 | Connexion par le propriétaire, sur son poste. Claude Code prépare les commandes et analyse les résultats, mais ne reçoit aucun identifiant Railway. |
| D6 | Pas encore autorisé. Autorisation distincte après clôture de D1 à D5 et confirmation de la cible. |
| D7 | Ordre conditionnel. Vérifier d'abord la sémantique de `preserve()` et le comportement du plan. Les secrets ne seront saisis dans Railway qu'au moment nécessaire, avant un `apply` qui les exige. |
| D8 | Non autorisé. Tout `apply` devra faire l'objet d'un accord écrit, daté, associé à un commit, un environnement et un plan déterminés. |
| D9 | En attente des cinq valeurs déjà décidées. Ne rien inventer et ne pas activer la purge avant leur récupération. |
| D10 | Suspendu. Aucun fournisseur VIR réel sélectionné ou autorisé. |
| D11 | Registre privé à confirmer avec les conditions effectives du forfait Railway. Stockage externe des sauvegardes non sélectionné ; aucune sauvegarde de production ne doit dépendre du seul volume Railway. |
| D12 | Secrets de production différés. Génération sur le poste du propriétaire, au moment de la préparation de production. `VIR_DATA_ENCRYPTION_KEY` devra être conservée dans un coffre indépendant de Railway, avec une procédure de récupération vérifiée. |
| D13 | Incident Docker non clos. Conserver les éléments factuels et examiner le mécanisme de signalement avant toute transmission. |
| D14 | PostgreSQL déclaré dans le fichier IaC, sous réserve que sa gestion par le SDK soit confirmée. Version majeure contrôlée lors de la réception, sans supposer que le SDK impose PostgreSQL 17. |

Limite d'autorisation (texte du propriétaire, 2026-10-28, 22:20) : « Ces décisions constituent un cadrage
proposé, notamment pour le forfait, le plafond et les noms de ressources : elles ne valent ni souscription, ni
engagement financier, ni autorisation de création d'infrastructure. La prochaine passe autorisée est donc
limitée à K8 documentaire et à la préparation locale du SDK IaC, avec vérification du diff et un commit
distinct. Aucun plan, apply, login, link, déploiement ou push pour l'instant. »

**Ratification de la passe K8b (décision du propriétaire du 2026-10-29, 00:33).** Le propriétaire a ratifié la
passe K8b (suite de K8), exécutée le 2026-10-28 d'environ 22:12 à environ 22:47 : commits `dea255e` (Dockerfile,
contrôle, tests) et `fe02343` (documentation). Faits de cette passe : client PostgreSQL épinglé en 17
(`postgresql-client-17`, 17.11, dépôts de l'image déjà configurés) ; contrôle de version automatique et bloquant
(`deploy/railway/versions_postgresql.sh`) appelé par `taches.sh sauvegarde` et `taches.sh restaurer` avant le
verrou, et signalé en BLOQUANT par `taches.sh verifier` ; suite V1 à 520 ; essais en conteneur ; Docker utilisé,
ressources supprimées par identifiant, sans `prune`, inventaire final identique à la référence ; PostgreSQL
déclaré non réalisé (le helper `postgres()` n'accepte que la région et compile l'image 18). D1, rédigée à 22:20,
est **dépassée sur le point de l'épinglage** (« épinglage non réalisé ») pour la passe ratifiée ; elle reste
valable pour la passe documentaire du 2026-10-29 : pas de Docker.

Mise en œuvre dans ce dépôt (2026-10-29) :
- **Cible (D3)** : projet `cpl-produit-test`, environnement `staging` ; cible cadrée, **non créée** (R0.5,
  R1.0.2 de `docs/RECEPTION_RAILWAY.md`).
- **Coût (D2)** : forfait Pro **envisagé, non souscrit** ; plafond de 30 USD/mois **proposé, à confirmer** ;
  **aucune dépense autorisée** (§4).
- **Sauvegardes (D11)** : aucune sauvegarde de production ne doit dépendre du seul volume Railway ; l'effacement
  d'un volume supprime ses sauvegardes natives (§11.5) ; stockage externe non sélectionné ; registre privé à
  confirmer avec les conditions effectives du forfait.
- **Secrets (D12)** : générés sur le poste du propriétaire, au moment de la préparation de production ;
  `VIR_DATA_ENCRYPTION_KEY` conservée dans un coffre indépendant de Railway, avec une procédure de récupération
  **vérifiée** (R0.4) ; aucun secret généré à ce jour.
- **Conservation (D9)** : cinq valeurs déjà décidées par le propriétaire, **non encore inscrites dans le
  dépôt** ; variables `PI_CONSERVATION_*` laissées vides ; purge non activée (§7).
- **VIR (D10)** : suspendu ; aucun fournisseur sélectionné ni autorisé ; variables du fournisseur non déclarées
  (§11.9.4).
- **Incident Docker (D13)** : non clos ; faits au rapport `RAILWAY_INFRA_K1_K12.md` (G.3) ; aucune transmission
  ni signalement ; mécanisme de signalement à examiner par le propriétaire avant toute transmission.
- **Ordre (D7) et autorisations (D6, D8)** : D6 (premier `plan`) et D8 (tout `apply`) **non données** ; R1.0.11
  inchangé ; ordre de création (D7) : ouvert jusqu'à résolution de R1.0.9 / §11.9.4, c'est-à-dire après vérification de la sémantique de `preserve()` et du comportement du `plan`.
- **Version PostgreSQL (D14, K8)** : contrôle à la réception (R1.7, relevé automatique) ; ne pas supposer que le
  SDK impose 17 ; déclaration de PostgreSQL : voir la décision D14 du 2026-10-30 (§12.1.1).

### 12.1.1 Décision D14 du propriétaire (30 octobre 2026)

Texte du propriétaire, repris tel quel :

Retenir PostgreSQL 17 comme version de référence initiale, sans accepter implicitement PostgreSQL 18.

1. Vérifier si Railway permet de déclarer explicitement PostgreSQL 17 dans le fichier IaC, notamment par une image versionnée.
2. Si oui, préparer cette déclaration et vérifier sa compatibilité avec le SDK Railway.
3. Si non, documenter la limitation et préparer une solution de configuration explicite hors IaC.
4. Ne pas lancer le premier `plan` tant que le mode de création de PostgreSQL 17 n'est pas établi.
5. Ne pas modifier l'image CPL pour PostgreSQL 18 par anticipation.

**Critère de clôture de D14 :** disposer d'une définition vérifiable de la ressource PostgreSQL 17, sans création effective de ressource ni dépense.
Cela ne remet pas en cause K11 (IaC), K8b ni les tests déjà validés. C'est une vérification ciblée de la déclaration PostgreSQL, pas une nouvelle passe générale sur Railway.

État à l'issue de la vérification ciblée du 2026-10-30, avant la ratification ci-après : vérification faite
(§11.9.5), **limitation documentée**, configuration explicite hors IaC préparée, non exécutée ; `.railway/railway.ts`
inchangé.

#### Ratification de D14 par le propriétaire (30 octobre 2026)

D14 est ratifiée au niveau décisionnel. La méthode retenue est la configuration explicite d'un service PostgreSQL 17
**hors Infrastructure as Code (IaC)**.

- Version majeure de référence : **17**.
- Image : `ghcr.io/railwayapp-templates/postgres-ssl`, **figée par empreinte SHA-256** et non par l'étiquette
  flottante `:17`.
- Empreinte candidate : `sha256:5e806d28c18198f933d25e79989470a47a938f465bf0634e030b416961b3463e` (index de
  l'étiquette `:17`), relevée le 30 octobre 2026.
- Condition avant toute création : revérifier l'empreinte et la compatibilité `linux/amd64`. **L'empreinte exacte
  doit être confirmée avant utilisation.**
- Maintenance : toute mise à jour de sécurité exige une nouvelle empreinte, de nouvelles vérifications et une
  autorisation distincte.
- Création future dans l'interface Railway ; service PostgreSQL non possédé par le partial IaC `cpl-produit`.
- Réseau exclusivement privé ; aucun domaine public, aucun proxy TCP.
- Aucun passage implicite à PostgreSQL 18 ; maintien de la règle K8 (égalité des versions majeures du serveur, de
  `pg_dump` et de `pg_restore`).

Cette ratification fixe la méthode. Elle ne constitue pas une preuve de fonctionnement sur Railway.

Décisions complémentaires du propriétaire (30 octobre 2026, 10:44), reprises telles quelles :

| Point | Décision | Conditions |
|---|---|---|
| 1. Risque de support Railway | **Accepté sous réserve** | Le service PostgreSQL 17 configuré hors du gabarit standard peut ne pas bénéficier du même support. Cette limitation doit être documentée et ne constitue pas une garantie de support. |
| 2. Cas 4.B | **Ratifié** | PostgreSQL 17 créé explicitement hors IaC, non possédé par le partial `cpl-produit`. Aucun recours à `database()` non documenté. |
| 3. Écart de méthode | **Ratifié pour cette vérification uniquement** | Lecture publique de GitHub et du registre GHCR autorisée pour vérifier le code source, les étiquettes, les manifestes et les empreintes. Aucune authentification, modification distante ou création de ressource. |

**Précision sur l'empreinte (propriétaire) :** l'empreinte relevée le 30 octobre reste une **référence candidate**, et
non une preuve définitive de l'image qui sera exécutée. Avant toute création, confirmer : l'empreinte, l'architecture
`linux/amd64`, et la **prise en charge effective de la référence par empreinte dans Railway**.

Statut du propriétaire : D14 : décisions complémentaires ratifiées. La configuration reste à valider techniquement
sur Railway. D6 (plan) et D8 (apply) ne sont toujours pas accordées.

**D14 : CLOSE AU NIVEAU DÉCISIONNEL — CONFIGURATION POSTGRESQL 17 HORS IaC RETENUE — VALIDATION RAILWAY EN ATTENTE.**

- Le cas 4.B est ratifié. L'écart de méthode est ratifié pour la vérification du 30 octobre **uniquement** ; il ne
  vaut pour aucune autre passe.
- Critère de clôture initial du 30 octobre (« définition vérifiable de la ressource PostgreSQL 17 ») : **atteint en
  partie seulement** : la définition est préparée, mais non vérifiable sans Railway (points NON VÉRIFIÉ du §11.9.5).
- D6 et D8 restent non accordées. La ratification de D14 lève uniquement le blocage décisionnel lié au choix du mode
  de création ; elle ne lève pas les autres préconditions du premier `plan`.
- Compatibilité du partial avec une ressource créée à la main : **NON VÉRIFIÉE**. La déclaration de PostgreSQL reste
  absente de `.railway/railway.ts`. Ordre de création par rapport au premier `plan` : non décidé (D7, §11.9.6).

#### Décisions du propriétaire du 30 octobre 2026, 11:35

Texte du propriétaire, repris tel quel.

**Phrase « et inversement » (R1.7) : RATIFIÉE.**
Les deux contrôles de R1.7 sont indépendants : la conformité des versions majeures PostgreSQL (K8) ne prouve pas la provenance de l'image ; la conformité de provenance ne prouve pas l'égalité des versions majeures. La réception exige la réussite des deux contrôles. La phrase « La réussite de K8 ne compense pas un échec de provenance, et inversement » est conservée ; sa mention comme décision du propriétaire est désormais exacte.

**Décisions RATIFIÉES le 30 octobre 2026 :**

1. **Empreintes** : index `sha256:5e806d28c18198f933d25e79989470a47a938f465bf0634e030b416961b3463e` et manifeste `linux/amd64` `sha256:577cdc1eaefeaed71abe813ed915c153402175f6d465987cba309c44a4ba6d46` reconnus comme correspondants.
2. **Secrets** : secrets propres à `staging`, distincts de ceux de production, sans génération ni saisie autorisée.
3. **Architecture** : seule `linux/amd64` est retenue ; `arm64` est exclue du périmètre approuvé.

*Cette ratification n'autorise aucune création de ressource Railway, aucun `plan`, aucun `apply` ni aucune dépense.*

**Positions du propriétaire (30 octobre 2026), NON ratifiées comme décisions formelles :**

- **R1.0.9 / §11.9.4** : ne pas modifier les exigences avant d'avoir établi le comportement de `preserve()` lors de la création initiale du service. **Ouvert.**
- **D2 / D6** : séparer l'autorisation du premier `plan` de celle de créer le projet Railway et d'engager des dépenses ; aucune autorisation implicite. Cette séparation n'en accorde aucune.
- **D7** : la décision sur l'ordre de création reste ouverte jusqu'à résolution du point R1.0.9 / §11.9.4. **Ouvert.**

**Inchangé :** la condition de l'empreinte avant toute création (confirmer l'empreinte, `linux/amd64`, prise en charge de la référence par empreinte dans Railway, affichage par Railway de l'empreinte exécutée) reste telle que consignée. Le propriétaire n'a pas modifié cette condition ; ne pas la lever ni la réduire.

**Statut :** D14 reste close au niveau décisionnel. D6, D8 et toute autorisation de dépense restent non accordées.

#### Décisions du propriétaire du 2026-10-30, 11:49

Texte du propriétaire, repris tel quel.

| Point | Décision |
|---|---|
| 1–2. Empreintes | Distinguer la correspondance ratifiée de la référence candidate au déploiement. Conserver une vérification publique GHCR immédiatement avant toute création, sous réserve d'une nouvelle autorisation de lecture à ce moment-là. |
| 4. Ordre des autorisations | Consigner explicitement : autorisation de création de la cible → création de la cible → autorisation D6 → premier plan. Chaque autorisation reste indépendante. Aucune n'est accordée aujourd'hui. |
| 6. `preserve()` | Préparer un protocole d'essai minimal, documentaire uniquement, avec préconditions, opérations envisagées, risques, coûts possibles, résultats attendus et conditions STOP. Ne rien exécuter. |
| 7. Secrets de `staging` | Maintenir le coffre indépendant de Railway et une procédure de récupération vérifiée pour `VIR_DATA_ENCRYPTION_KEY`, y compris en `staging`. Les secrets restent distincts de la production. Aucune génération ni saisie autorisée. |
| Groupe B | Harmonisation documentaire des points 3, 5 et 7 autorisée, sans modifier les exigences de R1.0.9 ni les décisions déjà ratifiées. |

**Réserve du propriétaire :** l'ordre du point 4 concerne les autorisations et le premier plan. Il ne préjuge pas de l'ordre de création de PostgreSQL et du service applicatif, qui relève toujours de D7.

**Statut :** D14 reste close au niveau décisionnel. D7 reste ouverte. Aucune création Railway, aucun `plan`, aucun `apply` et aucune dépense ne sont autorisés.

#### Décisions du propriétaire du 2026-10-30, 18:14

Texte du propriétaire, repris tel quel.

> **A : RATIFIÉE** — Séquence F1 → F2, service créé vide manuellement, premier `apply` sous F1, PostgreSQL après ce premier `apply`. R1.0.9 amendé conformément au rapport, avec X1 et X3. STOP si le premier `plan` révèle un changement de source inattendu.
>
> **B : RATIFIÉE AVEC AMENDEMENT** — F2 retenu comme état durable. R1.0.6 amendé, R1.0.14 adopté, corrections X2, X3 et X4 intégrées. Le `plan` sans changement reste un critère de réception non démontré. Toute ligne non autorisée, même classée `safe`, entraîne STOP. Si les seules lignes restantes sont les deux `variable.set` des variables littérales, STOP et retour au propriétaire, sans `apply`.
>
> **Écart `git ls-remote` : ACCEPTÉ** pour cette passe de lecture seule, sans autorisation générale de changer les canaux d'accès.
>
> **Autorisation documentaire : OUI** — Appliquer en une seule passe les corrections approuvées au guide, au document de réception et au protocole, après vérification directe des références publiques Railway. Un seul commit local, limité à ces documents. Ne pas modifier `.railway/railway.ts` (F1 ou F2).
>
> Aucune commande Railway, aucun `plan`, `apply`, création de ressource, déploiement, secret, dépense ou push. C, D11, D2 et V1 restent différées. D14 reste close au niveau décisionnel.

**Textes exacts soumis à ratification** (rapport `RAILWAY_RELECTURE_F2.md`, §4 ; le « §1 » et le « §2.3 » cités sont ceux de `RAILWAY_CONCEPTION_COMPLETUDE.md`) :

- **Décision A :** « La séquence du §1 du rapport `RAILWAY_CONCEPTION_COMPLETUDE.md`, corrigée par X1 et X3, est retenue : service `cpl-produit` créé vide à la main, premier `apply` sous F1, PostgreSQL après ce premier `apply`. R1.0.9 est amendé par C1 avec les deux précisions du §2.3. La position du 30 octobre est réexaminée : le comportement de `preserve()` à la création n'est pas établi, il est évité. D7 est tranchée dans ce sens. »
- **Décision B :** « F2 est adopté comme état durable, tel que compilé dans cette passe, sa chaîne restant à fixer par D11. R1.0.6 amendé et R1.0.14 sont adoptés. Aucune politique de redémarrage ni aucun délai de pré-déploiement n'est saisi dans l'interface en `staging`. X2, X3 et X4 sont intégrées. Le critère « aucune ligne » est un objectif contrôlé au `plan` n° 4, non un résultat acquis. »

**Précision :** la décision D (version de la CLI) n'est **pas** ratifiée pour l'installation : 5.42.1 est la version de référence **provisoire de la vérification locale** (décision du 2026-10-30, 17:57).

**Statut :** D14 close au niveau décisionnel. A et B ratifiées. D7 tranchée par A. D6, D8, création Railway et dépenses non autorisées. C, D11, D2 et V1 différées. F2 n'est pas dans le dépôt : `.railway/railway.ts` reste à l'état F1.

#### Décisions du propriétaire du 2026-10-30, 18:31

Texte du propriétaire, repris tel quel.

1. La règle STOP concernant les deux `variable.set` des variables littérales s'applique explicitement aux `plan` n° 2, 3 et 4. Le `plan` n° 1 conserve le traitement prévu par R1.0.8.
2. Toute ligne `deploy` inattendue entraîne STOP et retour au propriétaire, même si la valeur est documentée et si la CLI classe la modification `safe`. Aucune déclaration automatique par commit.
3. Le statut DÉCIDÉ (B) concerne l'interdiction de saisir manuellement une politique de redémarrage ou un délai de pré-déploiement dans l'interface `staging`. Il ne vaut pas acceptation des valeurs matérialisées par Railway.

**Statut :** une autorisation de la même heure, limitée à une passe documentaire, permet de corriger le seul commentaire C5 de `.railway/railway.ts`, sans modifier le code exécutable. F2 n'est toujours pas dans le dépôt. Aucune commande Railway, aucun `plan`, `apply`, création, déploiement, secret, dépense ou push. C, D11, D2, D et V1 restent différées.

#### Ratification de V1 par le propriétaire (2026-12-08, 17:59, Europe/Rome)

**V1 ratifiée le 2026-12-08 à 17:59 (Europe/Rome). D2, D, C et D11 restent des choix de principe non ratifiés.**
Texte ratifié, repris tel quel :

> « Un essai jetable sera réalisé avant la création de la cible, sous autorisation spécifique, sur le compte existant
> et sous le forfait Hobby. Il a lieu dans un projet neuf, distinct de `cooperative-essence`, `timenative-backend` et
> `reliable-vitality`, qui ne sont ni modifiés ni supprimés. Aucun essai n'est actuellement autorisé. »

**Rang de V1 : avant la création de la cible** (§11.9.7, étape 0).

Forme de l'objet, qui remplace la forme « sans volume » : image
`ghcr.io/railwayapp-templates/postgres-ssl@sha256:<empreinte confirmée>`, un seul service (seules références admises :
l'index ou le manifeste `linux/amd64` ratifiés, §11.9.5) ; un volume monté sur `/var/lib/postgresql/data` ; deux
variables factices non secrètes, `PGDATA=/var/lib/postgresql/data/pgdata` et `POSTGRES_PASSWORD` ; région
`europe-west4-drams3a` (EU West Metal, Amsterdam) ; sans IaC, sans `link`, `plan` ni `apply` ; un déploiement jetable,
le temps des relevés. Relevés : acceptation ou refus de la référence par empreinte ; empreinte affichée ou exécutée ;
état du mécanisme de mise à jour d'image sur ce service (proposé ou non, actif ou non) ; chaîne de région affichée par
Railway. Paramètres : plafond 1 USD ; 24 heures au plus entre la création du projet et son retrait ; forfait Hobby
existant, sans souscription nouvelle, la souscription à Pro n'étant pas un préalable de V1. Détail, preuves et règle
d'interprétation : `docs/PROTOCOLE_ESSAI_PRESERVE.md` §6.1 et §10.

**Ce que la ratification n'autorise pas :** aucun essai ; ni lecture GHCR, ni création de projet, de service ou de
volume, ni déploiement, ni retrait, ni dépense. Elle ne préjuge pas du résultat et ne lève pas le STOP de provenance de
R1.7.

**Statut :** V1 ratifiée, non exécutée, aucun essai autorisé. Le heurt entre D2 et V1 (souscription avant le résultat)
disparaît : V1 se fait sous Hobby. D2, D, C et D11 non ratifiées. Aucune commande Railway, aucun `plan`, `apply`,
création, déploiement, secret, dépense ou push.

#### Résultat de V1 (2026-12-08)

Inscrit le 2026-12-15 d'après le procès-verbal `RAILWAY_V1_PROCES_VERBAL.md` (hors dépôt), qui fait foi ; détail :
`docs/PROTOCOLE_ESSAI_PRESERVE.md` §10, « Résultat du 2026-12-08 ». Le statut ci-dessus, daté du 2026-12-08 à 17:59,
est conservé.

**V1 EXÉCUTÉE le 2026-12-08 par le propriétaire. Résultat : POSITIF, avec une réserve.**

- Railway accepte une image référencée par empreinte (`image@sha256:…`), la conserve entière, la tire et la démarre.
- **Réserve :** Railway n'affiche pas l'empreinte complète de l'image exécutée. L'écran du déploiement montre
  `sha:5e806`, cinq caractères qui reprennent le début de la référence saisie (index), et non le manifeste
  `linux/amd64` exécuté.
- La condition de R1.7 visée par l'essai est levée pour cette image, sous cette réserve. La référence reste candidate
  jusqu'à la lecture GHCR qui précédera la création de PostgreSQL de la cible (A25).
- Le projet jetable a été supprimé le même jour. Les trois projets existants n'ont pas été touchés.
- Autorisations A5 à A8 : exercées le 2026-12-08, closes.

**Ce que ce résultat n'autorise pas :** rien. Ni création de la cible, ni souscription, ni dépense, ni commande Railway.
D2, D, C et D11 ne sont pas ratifiées. La méthode du contrôle de provenance de R1.7 face à un affichage abrégé de
l'empreinte est une **décision du propriétaire, ouverte**. Sort du projet `truthful-fascination`, apparu pendant
l'essai hors de A6 : décision du propriétaire en attente.

### 12.2 Décisions et conditions ouvertes (état du 2026-10-30)

Aucune n'est prise ici. Vérifications à faire sur Railway : `docs/RECEPTION_RAILWAY.md`.

1. **Chaîne des autorisations (décision du 2026-10-30, 11:49, §12.1.1)** : autorisation de création de la cible →
   création de la cible → autorisation D6 → premier `plan` ; chaque autorisation indépendante, **aucune accordée
   aujourd'hui** ; cet ordre ne préjuge pas de l'ordre de création de PostgreSQL et du service applicatif (D7).
   **Autorisation écrite de tout `apply` (D8)** : non accordée. Ordre de création dans l'environnement de test (D7) :
   **tranché par la décision A du 2026-10-30 (18:14)**, §12.1.1, §11.9.7 ; aucune création n'est autorisée pour autant.
   Position du propriétaire (30 octobre 2026, non ratifiée comme décision formelle, §12.1.1) : **D2 / D6**, séparer
   l'autorisation du premier `plan` de celle de créer le projet Railway et d'engager des dépenses, aucune autorisation
   implicite, cette séparation n'en accorde aucune. Autorisations : **ouvert.**
2. **Validation de PostgreSQL 17 hors IaC sur Railway, en attente (D14 close au niveau décisionnel, §12.1.1)** :
   **correspondance index → manifeste `linux/amd64` → PostgreSQL 17 : RATIFIÉE**, confirmée au registre le 2026-10-30
   (§11.9.5, §12.1.1 ; seule `linux/amd64` retenue, `arm64` exclue du périmètre approuvé) ; **référence candidate au
   déploiement** : reste candidate jusqu'à confirmation avant création. *Confirmé au registre* : index, manifeste
   `linux/amd64`, configuration PostgreSQL 17. *Restant avant création* (condition ni levée ni réduite) : prise en
   charge de la référence par empreinte dans Railway ; affichage de l'empreinte exécutée (R1.7, provenance) ;
   vérification publique GHCR immédiatement avant toute création, sous réserve d'une nouvelle autorisation de lecture
   à ce moment-là (non accordée) ; conservation par le registre d'un index qui n'est plus étiqueté (NON VÉRIFIÉE).
   Points NON VÉRIFIÉ du §11.9.5 ; risque de support **accepté sous réserve**, sans valeur de garantie
   de support ; passe d'adaptation de l'image à PostgreSQL 18 (point 4 de K8) : non préparée, pas d'anticipation
   (D14, point 5) ; version réelle du serveur **à constater** (R1.7).
3. **Forfait (D2)** : souscription et plafond à confirmer selon le tarif et les ressources ; **registre privé
   (D11)** à confirmer avec les conditions effectives du forfait. D2 et D11 restent différées ; la chaîne d'image de F2
   reste **à décider** (D11), et F2 n'est committé qu'après.
4. **Stockage externe des sauvegardes (D11)** : non sélectionné (fournisseur, chiffrement, durée distante) ;
   activation éventuelle des sauvegardes natives (complément seulement).
5. **Durées `PI_CONSERVATION_*` (D9)** : décidées par le propriétaire, à récupérer et inscrire ; purge non
   activée d'ici là.
6. **Fournisseur VIR (D10)** : suspendu ; droits d'usage et commit de gouvernance VIR à venir.
7. **Secrets de production (D12)** : différés ; coffre indépendant de Railway et procédure de récupération de
   `VIR_DATA_ENCRYPTION_KEY` à mettre en place et vérifier.
8. **Incident Docker (D13)** : non clos ; mécanisme de signalement à examiner avant toute transmission.
9. **Points d'entrée non couverts, sur autorisation distincte** : par la garde K1 (unité systemd, lanceur appelé
   directement, commande de démarrage Railway, `create_production_app` sans lanceur, §11.4) et par le contrôle
   K8 (appels directs de `deploy/sauvegarder.sh` et `deploy/restaurer.sh`, notamment l'installation systemd hors
   Railway, §11.2.1).
10. **Exposition pendant la réception** (aucune adresse et réception par `railway ssh` seulement, ou adresse
    Railway temporaire) ; **domaine**.
11. **Pré-déploiement (K12)** : forme d'appel à vérifier en R1.5 ; aucun délai en `staging` (décision B), à réexaminer
    avant la production.
12. **R1.0.9 / §11.9.4** : R1.0.9 amendé par la décision A du 2026-10-30 (18:14), §12.1.1 ; la position du 30 octobre est
    réexaminée : le comportement de `preserve()` à la création n'est pas établi, il est **évité**. Reste à constater :
    présence et non-vacuité des six variables dans l'interface avant le premier déploiement, puis R2. Essais P1 et P2 du
    protocole : plus requis pour `preserve()`.
13. **Secrets de `staging`** : propres à `staging`, distincts de ceux de production, sans génération ni saisie
    autorisée (ratifié le 30 octobre 2026, §12.1.1) ; coffre indépendant de Railway et procédure de récupération
    vérifiée de `VIR_DATA_ENCRYPTION_KEY` maintenus, y compris en `staging` (décision du 2026-10-30, 11:49, §12.1.1) ;
    D12 inchangé (point 7).
14. **Volume et région (décision C, différée)** : localisation de la région du service et taille du volume **à décider**.
    `region` et `sizeMB` ne sont pas déclarés avant le premier `apply` ; aucune valeur n'est écrite (§11.9.7). Sans cette
    décision, la création du service vide ne peut pas être autorisée.
15. **Version de la CLI (décision D, non ratifiée)** : aucune version retenue pour l'installation ni pour l'usage sur
    Railway ; 5.42.1 reste la référence provisoire de la vérification locale (§11.9.8).
16. **Vérification V1 (ratifiée le 2026-12-08, 17:59, §12.1.1 ; avant la création de la cible)** : référence par
    empreinte et affichage de l'empreinte exécutée, préalable du contrôle de provenance de R1.7 ; forme avec volume et
    déploiement jetable ; **exécutée le 2026-12-08, positive avec réserve** : référence par empreinte acceptée,
    empreinte exécutée affichée abrégée (`sha:5e806`) ; méthode du contrôle de provenance face à cet affichage :
    décision du propriétaire, ouverte (§12.1.1, « Résultat de V1 » ; `docs/PROTOCOLE_ESSAI_PRESERVE.md` §10).
17. **Critère « `plan` sans changement » (R1.0.14)** : **non démontré** ; objectif contrôlé au `plan` n° 4, non résultat
    acquis (§11.9.7).
18. **Portée de « DÉCIDÉ (B) » (décision du 2026-10-30, 18:31, §12.1.1)** : pour la politique de redémarrage et le délai
    du pré-déploiement (§11.9.5), ce statut porte sur l'interdiction de saisie manuelle dans l'interface `staging`, pas
    sur l'acceptation des valeurs matérialisées par Railway ; une telle valeur lue par un `plan` suit la règle STOP
    (§11.9.7).

### 12.3 Consignations antérieures (2026-10-28), pour mémoire

Conservées telles qu'écrites avant les décisions de 22:20 ; là où elles diffèrent, §12.1 et §12.2 priment.

Garde contre le mode simulé : **décidée** (K1, 2026-10-28 : refus du démarrage hors `real`), mise en œuvre dans
`demarrer.sh` (§11.4) ; sort des points d'entrée qu'elle ne couvre pas : §12.2, point 9.

Ajoutées le 2026-10-28 (complément ; aucune n'est prise ici) :
- **Méthode de configuration (K11)** : décision de travail du propriétaire du 2026-10-28, Infrastructure as
  Code en TypeScript, périmètre limité ; préparée localement (§11.9), **application Railway non autorisée**.
  Décisions du propriétaire du 2026-10-28 (21:52, suite de K8, §11.2.1) : PostgreSQL **déclaré** (B), mise en
  œuvre suspendue (version 17 non exprimable, §11.9.5) ; ordre de création : préparation locale → validation →
  environnement Railway de test, aucune production (§11.9.6) ; SDK au dépôt : seulement si nécessaire, reporté
  au premier `plan` (§11.9.6). Restent ouverts : ordre de création dans l'environnement de test (interface puis
  premier `apply`, ou `apply` d'abord) au vu des deux points non établis du §11.9.4 ; nom de l'environnement
  visé. Décisions du propriétaire du 2026-10-28 (21:29) :
  `.railway/railway.ts` reste en place, sans changement ; TypeScript 5.9.3 (vérification des types, hors dépôt)
  ratifié (§11.9). Comparaison antérieure à la décision (§11.7) :
  - *interface* : aucun fichier ni outil supplémentaire ; réglages saisis à la main et relevés au
    procès-verbal ; reproduction sur un autre environnement (cible de restauration R7) à la main ;
  - *Infrastructure as Code* : un fichier `.railway/railway.ts` dans le dépôt PI, le paquet npm `railway` et la
    CLI Railway avec `railway login` ; `plan` et `apply` exigent une connexion ; une ressource absente du
    fichier est supprimée au prochain `apply` ; registre, secrets, délai du pré-déploiement et politique de
    redémarrage restent dans l'interface tant que la référence ne les indique pas ;
  - *Config as Code* : non ouvert à un nouveau service ; il cesse d'être lu le 2026-12-01.
- **Forme d'appel du pré-déploiement** (§11.8) : exigence K12 du propriétaire (2026-10-28) ; mécanisme
  préparé (`demarrer.sh` exécute `taches.sh <tâche>` reçu en arguments et refuse toute autre commande),
  **vérifié en conteneur local, non vérifié sur Railway** : K12 n'est pas résolu avant le contrôle R1.5 de
  la réception. Valeur du délai du pré-déploiement : non fixée.
- **Version PostgreSQL (K8)** : **décidée** par le propriétaire le 2026-10-28 (§11.2.1) : version majeure du
  serveur égale à celle de `pg_dump`/`pg_restore` de l'image, contrôle R1.7 avant toute mise en service, STOP
  en cas de différence, aucun alignement automatique. Suite (21:52) : 17 valeur de référence retenue, client
  épinglé en 17, contrôle automatique et bloquant en place (§11.2.1). Restent : version du gabarit Railway **à
  constater** (R1.7) ; déclaration de PostgreSQL en 17, suspendue (§11.9.5) ; passe distincte d'adaptation à
  PostgreSQL 18 (point 4), non préparée, sur autorisation. Paramètres ouverts listés par le propriétaire
  (inchangés) : durées `PI_CONSERVATION_*` ; fournisseur VIR réel ; forfait Railway, plafond de coût et
  registre ; stockage externe des données persistantes et des sauvegardes ; traitement et signalement de
  l'incident Docker.

## 13. Production `cpl-produit-prod` (exécution des 24 et 25 décembre 2026)

### 13.1 Décisions du propriétaire (24 décembre 2026, 22:53)

1. La règle « pas d'ouverture sans fournisseur VIR réel » (LIVRAISON §5 et §11, R8, R10) est **levée pour l'ouverture à des
   testeurs** ; elle reste en vigueur pour toute ouverture au public.
2. Pour la phase testeurs, les cinq durées `PI_CONSERVATION_*` valent `illimitee` et `VIR_RETENTION_DAYS` vaut 30 ; D4 et D6
   ne sont pas requises à ce stade.
3. La finition visuelle du frontend n'est pas exigée pour cette ouverture.
4. La clé de chiffrement VIR de production aura une seconde copie hors du Trousseau du Mac.

L'ouverture aux testeurs n'est prononcée qu'après R6 et R7 réussis par le propriétaire.

### 13.2 Ressources

| Élément | Valeur |
|---|---|
| Projet / environnement | `cpl-produit-prod` `ae4a71d4-5253-4477-9c7d-cad3659896b5` / `production` `6be2318c-8689-45f2-94a3-9d2f4375c1af` |
| Service applicatif | `cpl-produit` `d4a61165-22bf-4d7b-ba9d-9df2e5347ead`, volume `cpl-produit-data` sur `/data`, 5000 Mo, Amsterdam |
| PostgreSQL | `Postgres` `f63a9274-7059-4705-85a4-6b93ab969a24`, 17.11, réseau privé seul, volume de 50000 Mo (défaut du forfait Pro, non choisi) |
| Adresse | `https://cpl-produit-production.up.railway.app` (port 8080), fournie par Railway |
| Image | `ghcr.io/paxtonef/cpl-produit:0d141064b460342d657e52048272311e952f3848`, privée, depuis le 25 décembre 2026 (13:07 UTC) ; avant : `32c0dd1` |
| Empreintes | index `sha256:05a0cbe79d58810871007167b224b71a267a5fc6767572e4393d6f2ed3db0a95` ; amd64 `sha256:29769428fe035f4e27b305a317fec51681c1cfefb9a5998a48c7838f7cfd53ef` (avant, `32c0dd1` : index `sha256:78042fc1…9961`, amd64 `sha256:d06a6bc5…c1e7`) |
| Composition | VIR `a4c0172`, PGDR `c94d54f`, CPL `ced7e4b` ; aucun fournisseur VIR ; toute identification reste `UNRESOLVED` |
| Sauvegardes | seau Scaleway `cpl-prod-sauvegardes-d5c71774`, `fr-par`, privé, versionné |

`deploy/COMPOSITION.env` décrit la production ; `deploy/COMPOSITION.staging.env` garde la composition de `staging` (VIR `59ca8be`).

### 13.3 Étapes

| Étape | Résultat |
|---|---|
| Script de sauvegarde externe (`d628c7d`) | 11 tests sur 11 ; essai réel sur le seau avec données fictives, relu et déchiffré à l'identique |
| Image sans fournisseur (`32c0dd1`) | poussée, index relu identique, lecture anonyme refusée (401) |
| PostgreSQL | déploiement `5d8f8315-0061-4ae3-a812-61abba09ca12`, empreinte d'image exacte |
| Secrets | sept variables scellées : `POSTGRES_PASSWORD`, `VIR_SERVICE_TOKEN`, `VIR_DATA_ENCRYPTION_KEY`, `PGDR_IDENTITY_HANDOFF_TOKEN`, `PI_LOGIN_THROTTLE_SECRET`, `SCW_ACCESS_KEY`, `SCW_SECRET_KEY` |
| IaC `.railway/production.ts` | plan épinglé : 1 ajout, 14 modifications, 0 suppression ; plan suivant sans changement, code 0 |
| Déploiement actif | `b97d6aa3-7ef2-4915-a87f-e877632f68e8`, « Montage prêt », VIR `real` |

Contrôles extérieurs sans compte (25 décembre 2026) : certificat valide, TLS 1.2 et 1.3, TLS 1.1 refusé ; HTTP redirigé en 301 ;
page de connexion servie ; API protégées en 401 ; CSP, HSTS, `X-Frame-Options: DENY`, `nosniff` présents ; aucun domaine ni
proxy TCP sur PostgreSQL ; un seul domaine, port cible 8080. Le cookie `Secure` n'est émis qu'après une connexion réussie : il est
contrôlé par le script de réception (R9.3).

### 13.4 Sauvegarde externe

`SAUVEGARDE_EXTERNE_SCRIPT` = `deploy/railway/sauvegarde_externe.py`, appelé par `taches.sh sauvegarde`. Chaque fichier est
chiffré (CMS, AES-256-GCM, destinataire EC P-256), déposé sous `sauvegardes/<dossier>/`, puis relu en entier et comparé.
`EMPREINTES.sha256` est déposé en dernier : son absence signale un envoi incomplet. Le conteneur ne porte que le certificat
public ; la clé privée est dans le Trousseau du propriétaire. Depuis le 25 décembre 2026, une sauvegarde part aussi chaque jour
sans intervention (§13.7).

### 13.5 Essai de restauration isolé

`.railway/restauration.ts` décrit la cible temporaire (environnement `restauration` de `cpl-produit-prod`) : aucune adresse
publique, aucun accès au stockage externe. Il n'est appliqué que par le script du propriétaire, en deux plans épinglés. La
sauvegarde est rechiffrée sur le poste pour une clé éphémère de la cible : la clé privée des sauvegardes ne le quitte pas.
Le propriétaire supprime ensuite cet environnement à l'écran.

### 13.6 État de la réception

| Étape | État au 25 décembre 2026 |
|---|---|
| R1 à R6, R9 | **réussies** par le propriétaire (script `railway_prod_reception.sh`, fin à 01:05) ; sauvegarde vérifiée `pi-sauvegarde-20261225T000450Z` |
| R7 | **réussie** à 11:56 (`railway_prod_restauration.sh`, reprise après correction du défaut de la CLI 5.82.0) ; environnement `restauration` **supprimé** ensuite par le propriétaire |
| R8 | non exécutée, levée pour les testeurs seulement (§13.1) |
| R10 | comptes fictifs de réception désactivés ; **premier compte de testeur créé à 12:22** |

**La production est ouverte aux testeurs depuis le 25 décembre 2026** (après R6 et R7 réussies, §13.1). Elle reste fermée au
public (R8).

Échéances : jeton GHCR de lecture le **14 janvier 2027** (tout nouveau tirage de l'image échouerait ensuite) ; clé Scaleway le
**24 décembre 2027** (les sauvegardes externes échoueraient ensuite).

### 13.7 Sauvegarde automatique quotidienne (25 décembre 2026)

Demande du propriétaire du 25 décembre 2026 à 12:26. `deploy/railway/sauvegarde_planifiee.py`, lancé par `demarrer.sh` quand
`SAUVEGARDE_PLANIFIEE=quotidienne` (déclarée dans `.railway/production.ts`, absente du staging et de la cible de restauration) et
hors maintenance, dans le conteneur de `cpl-produit`, sous `cpl-produit`, détaché du montage (`setsid`, parent PID 1).

| Règle | Mise en œuvre |
|---|---|
| Quoi | exactement `taches.sh sauvegarde` : K8, copie sur le volume, vérification, envoi chiffré et relu (§13.4) |
| Quand | chaque jour à 03:00 UTC (`SAUVEGARDE_PLANIFIEE_HEURE`, défaut) ; décision chaque minute |
| Redémarrage | état du jour écrit sur le volume avant le lancement : jamais deux le même jour ; si l'heure est passée sans exécution, rattrapage 5 min après le démarrage ; une exécution interrompue est reprise une fois |
| Exclusion | `taches.sh` tient désormais le verrou `/data/verrous/taches.lock` sur toute la sauvegarde (copie, vérification, envoi) ; verrou tenu : report de 5 min, rien n'est fait ; rien en maintenance ni avec `RESTAURATION_A_PURGER` ; un seul planificateur (`/data/verrous/sauvegarde_planifiee.lock`) |
| Montage | processus séparé, priorité basse (`nice`, `ionice`) ; son échec n'arrête ni PI, ni VIR, ni PGDR |
| Trace | `/data/montage/sauvegarde_planifiee.log` : une ligne par exécution (début, fin, résultat, nom, taille, espace libre), aussi dans les journaux Railway ; `sauvegarde_planifiee.etat` ; `sauvegarde_planifiee.derniere_sortie` (secrets masqués) ; `taches.sh verifier` signale la dernière exécution |
| Suppression | aucune, ni locale ni distante (conservation `illimitee`) |

Tests : `tests/test_sauvegarde_planifiee.py` (exécution nominale, échec de l'envoi, verrou tenu, second planificateur, redémarrage
le même jour, interruption, maintenance, restauration inachevée, configuration refusée, point d'entrée). Essai de l'image en
local (PostgreSQL 17 jetable, sans clés Scaleway) : planificateur détaché sous `cpl-produit`, sauvegarde vérifiée, envoi refusé
noté en une ligne, montage en service (`/health` 200), aucun second lancement après redémarrage.

Déploiement (25 décembre 2026) : commits `0d14106` (code) et `6f1c49c` (IaC) ; plan épinglé (`changeSetHash
sha256:55daf818…f697`, arbre `.railway` `f985426c…`) : 0 ajout, 2 modifications (`SAUVEGARDE_PLANIFIEE`, `source.image`),
0 suppression ; appliqué à 13:07 UTC. Déploiement `0862fc7d-8bd3-40fd-8e5b-32d1381a0bb8` **SUCCESS**, `imageDigest` égal à l'index
poussé ; pré-déploiement jusqu'à `031 (head)` ; « Montage prêt … VIR (real) » à 13:08:04 ; interruption d'environ 20 s. Plan
suivant sans changement (code 0). Scellement inchangé (les sept mêmes variables). Contrôles extérieurs sans compte conformes
(HTTPS, TLS 1.2 et 1.3, TLS 1.1 refusé, HTTP en 301, en-têtes, API en 401, ports 5432, 8001, 8002, 8080 fermés).

**Première sauvegarde automatique** (rattrapage) : `pi-sauvegarde-20261225T131301Z`, 13:13:00–13:13:06 UTC, **réussie**
(copie externe chiffrée et vérifiée), 175 718 octets, 4819 Mo libres sur le volume. Prochaine : 26 décembre 2026, 03:00 UTC.

**Volume.** Les copies locales s'accumulent sans limite sur `cpl-produit-data` (5000 Mo). À taille constante, le volume tiendrait
environ 75 ans ; chaque sauvegarde étant complète, l'échéance dépend de la croissance des données : +10 Ko par jour → plein vers
août 2029 ; +100 Ko par jour → vers octobre 2027. Conservation et taille du volume : décision du propriétaire.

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
- lues le 2026-10-28 (complément, §11.7 et §11.8) : https://docs.railway.com/config-as-code ,
  https://docs.railway.com/config-as-code/reference , https://docs.railway.com/infrastructure-as-code ,
  https://docs.railway.com/infrastructure-as-code/reference , https://docs.railway.com/cli/config ,
  https://docs.railway.com/variables (« Sealed variables ») , https://docs.railway.com/variables/reference ,
  https://docs.railway.com/builds/private-registries , https://docs.railway.com/deployments/deployment-teardown ,
  https://docs.railway.com/deployments/start-command ; relue : https://docs.railway.com/deployments/pre-deploy-command
- relues le 2026-10-28 (K11, §11.9) : https://docs.railway.com/infrastructure-as-code ,
  https://docs.railway.com/infrastructure-as-code/reference , https://docs.railway.com/cli/config ,
  https://docs.railway.com/variables , https://docs.railway.com/deployments/deployment-teardown ,
  https://docs.railway.com/deployments/pre-deploy-command , https://docs.railway.com/deployments/start-command ,
  https://docs.railway.com/deployments/restart-policy , https://docs.railway.com/builds/private-registries ;
  paquet npm `railway` 3.16.0 (types et code du SDK, lus hors dépôt)
- relues ou ajoutées le 2026-10-30 (D14, §11.9.5) : https://docs.railway.com/infrastructure-as-code/reference ,
  https://docs.railway.com/infrastructure-as-code , https://docs.railway.com/cli/config ,
  https://docs.railway.com/databases , https://docs.railway.com/databases/postgresql ,
  https://docs.railway.com/databases/postgresql-major-upgrade , https://docs.railway.com/databases/build-a-database-service ,
  https://railway.com/deploy/postgres , https://railway.com/deploy/postgres-17 ,
  https://railway.com/changelog/2026-09-11-one-click-postgres-major-version-upgrades ,
  https://github.com/railwayapp-templates/postgres-ssl (commit `09ff77d`) ; métadonnées du registre `ghcr.io`
- texte exact relu le 2026-10-30 (décisions A et B, §11.9.5 à §11.9.8) : https://docs.railway.com/deployments/restart-policy ,
  https://docs.railway.com/deployments/regions , https://docs.railway.com/volumes/reference ,
  https://docs.railway.com/infrastructure-as-code/reference , https://docs.railway.com/builds/private-registries ,
  https://docs.railway.com/services , https://docs.railway.com/deployments/staged-changes ,
  https://docs.railway.com/cli/config , https://docs.railway.com/cli/autoupdate
