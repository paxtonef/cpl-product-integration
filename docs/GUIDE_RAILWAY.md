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

- `sauvegarde` : `deploy/sauvegarder.sh` dans `/data/sauvegardes`, puis transfert par
  `SAUVEGARDE_EXTERNE_SCRIPT` (exécutable de l'exploitant, reçoit le dossier ; à écrire pour le stockage
  externe choisi). Sans lui : code 3 — **la copie sur le volume n'est pas une sauvegarde externe.**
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

Checklist de `docs/LIVRAISON_SYSTEME_V1.md` §8, avec : `COMPOSITION.installee` dans l'image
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

## Sources (documentation Railway consultée le 2026-10-20)

- https://docs.railway.com/networking/public-networking/specs-and-limits
- https://docs.railway.com/networking/troubleshooting/application-failed-to-respond
- https://docs.railway.com/guides/private-networking
- https://docs.railway.com/reference/volumes
- https://docs.railway.com/reference/healthchecks
- https://docs.railway.com/deployments/deployment-teardown et https://docs.railway.com/deployments/reference
- https://docs.railway.com/builds/private-registries
- https://docs.railway.com/cron-jobs
- https://docs.railway.com/cli/ssh
