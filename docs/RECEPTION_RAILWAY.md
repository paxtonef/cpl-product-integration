# Réception technique sur Railway — procédure

**Statut : exécutée sur `cpl-produit-test` / `staging` le 2026-12-15 (R1 à R5, conforme ; R6 à R9 non exécutés ;
R10 : données fictives conservées en attente de décision), voir `docs/GUIDE_RAILWAY.md` §11.10.** Elle n'est exécutable que sur **autorisation distincte du
propriétaire** (création du projet, des services, du volume, des variables, transfert de l'image). Elle ne vaut
ni autorisation de déployer, ni ouverture aux conducteurs, ni validation du fournisseur VIR réel. Préparée le
2026-10-28 (branche `railway-infra-prep-v1`) ; architecture, variables et faits Railway : `docs/GUIDE_RAILWAY.md`.

Règles de la réception :
- `VIR_PROVIDER_MODE=real`, posée explicitement dans le service. **Aucune réception en mode simulé** : le
  point d'entrée de l'image refuse de démarrer si la variable est absente, vide ou différente de `real`
  (code 2, décision K1 ; `docs/GUIDE_RAILWAY.md` §11.4) ; l'étape R1.6 contrôle en plus le mode effectif de
  VIR avant toute autre étape.
- Aucun appel au fournisseur VIR réel sans autorisation distincte (étape R8, facultative).
- Comptes et données fictifs seulement (VIN `VF3XXXXXXXXXXXXXX`, plaque `ZZ-999-ZZ`) ; aucune photo réelle.
- Aucun secret affiché, collé dans un ticket ou passé en argument de commande ; secrets saisis dans Railway
  (variables scellées).
- Chaque étape est notée **RÉUSSI**, **ÉCHEC** ou **NON EXÉCUTÉ**, avec l'heure et la sortie conservée.
  Un ÉCHEC arrête la réception, sauf mention contraire.

Notations : `ssh` = `railway ssh -- <commande>` dans le service applicatif `cpl-produit` (une clé SSH
enregistrée chez Railway est requise) ; `T` = `/opt/cpl-produit/src/pi/deploy/railway/taches.sh`.

## R0. Préalables (hors Railway)

| # | Contrôle | Attendu |
|---|---|---|
| R0.1 | Décisions du propriétaire de `docs/GUIDE_RAILWAY.md` §12 nécessaires à la réception prises (forfait, registre, exposition, stockage externe) | écrites, datées |
| R0.2 | Image reconstruite depuis le commit PI retenu (`deploy/railway/preparer_contexte.sh`, `docker build --platform linux/amd64`) | `COMPOSITION.installee` = commits de `deploy/COMPOSITION.env` et commit PI retenu ; `pg_dump --version` et `pg_restore --version` de l'image : version majeure **17** (client épinglé, paquet `postgresql-client-17`, `docs/GUIDE_RAILWAY.md` §11.2.1) |
| R0.3 | Image transférée dans un registre **privé** | paquet privé, jamais public (GGM) |
| R0.4 | Secrets générés sur le poste du propriétaire, au moment de la préparation de production (D12 : secrets de production différés ; aucun généré à ce jour) : `VIR_SERVICE_TOKEN`, `VIR_DATA_ENCRYPTION_KEY`, `PGDR_IDENTITY_HANDOFF_TOKEN`, `PI_LOGIN_THROTTLE_SECRET` (32 caractères au moins) ; saisis dans Railway seulement au moment nécessaire, avant un `apply` qui les exige (D7). Secrets de `staging` : propres à `staging`, distincts de ceux de production, aucune génération ni saisie autorisée (ratifié le 2026-10-30, `docs/GUIDE_RAILWAY.md` §12.1.1, §12.2) | jamais écrits dans Git ni un journal ; `VIR_DATA_ENCRYPTION_KEY` conservée dans un coffre indépendant de Railway, avec une procédure de récupération **vérifiée** (D12) ; en `staging` aussi, avec des secrets distincts de la production, et **rien n'est généré ni saisi** (décision du propriétaire du 2026-10-30, 11:49, `docs/GUIDE_RAILWAY.md` §12.1.1) |
| R0.5 | Décisions de K11 et de la suite de K8 (`docs/GUIDE_RAILWAY.md` §11.2.1, §12) : PostgreSQL déclaré (B, décidé le 2026-10-28 à 21:52 ; mise en œuvre suspendue, version 17 non exprimable par un moyen documenté, §11.9.5 ; une déclaration en 18 conduirait à un STOP de R1.7) ; ordre de création décidé (préparation locale → validation → environnement Railway de test, aucune production) ; SDK au dépôt : ajouté le 2026-10-29 (D4, `package.json` et `package-lock.json`, `railway` 3.16.0 ; `docs/GUIDE_RAILWAY.md` §11.9.6). Décisions D1 à D14 du 2026-10-28 (22:20, `docs/GUIDE_RAILWAY.md` §12.1) : cible cadrée (D3) projet neuf `cpl-produit-test`, environnement `staging`, **non créée** ; D14 (décision du 2026-10-30, `docs/GUIDE_RAILWAY.md` §12.1.1 : PostgreSQL 17 version de référence initiale, sans accepter implicitement 18) : **D14 : CLOSE AU NIVEAU DÉCISIONNEL — CONFIGURATION POSTGRESQL 17 HORS IaC RETENUE — VALIDATION RAILWAY EN ATTENTE.** (ratification du 2026-10-30, §11.9.5, §12.1.1 : image `postgres-ssl` figée par empreinte, empreinte candidate à confirmer avant toute création, correspondance de l'index et du manifeste `linux/amd64` ratifiée le 2026-10-30, seule `linux/amd64` retenue, `arm64` exclue du périmètre approuvé ; risque de support accepté sous réserve, sans garantie) ; la ratification lève uniquement le blocage décisionnel lié au choix du mode de création, pas les autres préconditions du premier `plan` ; premier `plan` (D6) et tout `apply` (D8) non autorisés ; aucune dépense autorisée (D2). K8 : décidée le 2026-10-28 ; 17 valeur de référence, client épinglé, contrôle automatique (R1.7) ; image, empreinte et version exécutée relevées en R1.7, sans supposer que le SDK impose 17 (D14) | écrites, datées |

## R1. Mise en place et mode du fournisseur (avant toute autre étape)

Méthode de mise en place : Infrastructure as Code en TypeScript, périmètre limité (**décision de travail K11
du propriétaire, 2026-10-28** ; `docs/GUIDE_RAILWAY.md` §11.9). Config as Code (`railway.json` /
`railway.toml`) n'est pas ouvert à un nouveau service.
- *Infrastructure as Code* : ce que `.railway/railway.ts` déclare (partial `cpl-produit` : service
  `cpl-produit`, volume `/data`, réplique, pré-déploiement, `/health`, variables non secrètes et `preserve()`)
  passe par le contrôle R1.0 puis `railway config apply`. Source : déclarée dans le fichier dès que le registre est
  décidé (état F2, à committer après D11, absent du fichier à ce jour ; `docs/GUIDE_RAILWAY.md` §11.9.7), copiée telle
  quelle dans l'interface. Restent dans l'interface : identifiants du registre, saisie et scellement des secrets,
  `DATABASE_URL` composée, `PI_PUBLIC_ORIGIN`, PostgreSQL (configuration explicite hors IaC, D14), adresse générée.
  Rien n'est saisi pour le délai du pré-déploiement ni la politique de redémarrage en `staging` (décision B du
  2026-10-30). Le procès-verbal joint la sortie de chaque `plan`.
- *Interface* (réglages non couverts, ou si le propriétaire renonce à K11) : saisis à la main, chaque réglage
  de §11.1 relevé au procès-verbal.

Les points 4 à 7 sont les mêmes avec les deux méthodes.

### R1.0 Contrôle préalable à toute application (`railway config apply`)

Avant **chaque** `apply`, y compris le premier. Les commandes de lecture (`partials list`, `plan`) exigent
`railway login` et `railway link` : elles ne sont exécutées que dans le cadre d'une réception autorisée.
Un seul point en ÉCHEC : **aucun `apply`**.

| # | Contrôle | Attendu |
|---|---|---|
| R1.0.1 | Fichier appliqué | `.railway/railway.ts` au commit relevé (`git --no-pager log -1 -- .railway`), revu ; export `partial = "cpl-produit"` présent ; aucun autre fichier dans `.railway/` |
| R1.0.2 | Environnement visé | nom de l'environnement affiché par le `plan` (« Environment … ») = environnement autorisé par le propriétaire ; cible cadrée (D3, 2026-10-28) : projet `cpl-produit-test`, environnement `staging` (cible **non créée** ; le cadrage ne vaut pas autorisation, D6 et D8) ; projet lié = `cpl-produit-test` ; jamais un environnement de restauration en cours (`CPL_MAINTENANCE=1`) |
| R1.0.3 | Propriété (`railway config partials list`) | avant le premier `apply` : aucune propriété nommée, ou seulement `cpl-produit` ; après : exactement `service.cpl-produit` et `volume.cpl-produit-data` |
| R1.0.4 | Lecture du `plan` (`railway config plan`, valeurs masquées, sortie jointe au procès-verbal) | chaque ligne lue et expliquée |
| R1.0.5 | Ressources créées | seulement `service.cpl-produit` et `volume.cpl-produit-data`, et seulement s'ils n'existent pas encore ; aucun service PostgreSQL créé (non déclaré) |
| R1.0.6 | Ressources modifiées | seulement les réglages du fichier (réplique 1, `/data`, pré-déploiement `T migrer`, `/health`) ; aucune **commande de démarrage** posée ni changée ; **source** : aucune ligne, sauf nouvelle image voulue au commit relevé, alors une seule ligne, de l'image relevée vers celle du commit ; `source → null` : **ÉCHEC** ; **STOP si le premier `plan` révèle un changement de source inattendu** (décision A du 2026-10-30) ; aucun identifiant de registre modifié ; aucun domaine |
| R1.0.7 | Ressources supprimées ou remplacées | **aucune** : `0 to destroy` ; aucun volume détaché, réduit ou déplacé ; aucune ligne marquée destructive |
| R1.0.8 | Variables littérales | `VIR_PROVIDER_MODE` = `real`, `RAILWAY_DEPLOYMENT_DRAINING_SECONDS` = `15` (valeurs lisibles dans Git ; `--show-values` inutile) |
| R1.0.9 | Variables et secrets préservés | `DATABASE_URL`, `PI_PUBLIC_ORIGIN`, `VIR_SERVICE_TOKEN`, `VIR_DATA_ENCRYPTION_KEY`, `PGDR_IDENTITY_HANDOFF_TOKEN`, `PI_LOGIN_THROTTLE_SECRET` : **aucune ligne** de variable les concernant dans le `plan` ; une ligne `Create service cpl-produit` est un **ÉCHEC** : le service doit exister, son changement préparé validé ; le `plan` n'établit ni leur présence ni leur valeur : présence et non-vacuité constatées dans l'interface **avant le premier déploiement**, puis par R2 (`T verifier`), valeurs non relevées ; aucune variable supprimée ; toute variable posée dans l'interface absente du fichier : **ÉCHEC** (ajouter `preserve()`, nouveau commit, nouveau `plan`) |
| R1.0.10 | Aucune valeur exposée | aucune sortie de `--show-values` ou `--decrypt-variables` jointe ; aucun secret dans le procès-verbal |
| R1.0.11 | Autorisation | **autorisation explicite et écrite du propriétaire**, datée, visant ce `plan` (commit et environnement) ; un `plan` revu ne vaut pas autorisation |
| R1.0.12 | Mode d'application | `railway config apply` interactif ; les changements confirmés sont identiques au `plan` relu (sinon refus, retour en R1.0.4) ; ni `--yes`, ni `--json`, ni `--confirm-destructive` ; aucune CI |
| R1.0.13 | Service PostgreSQL, s'il existe au moment du `plan`, y compris du premier (hors IaC, non possédé, D14 ; décision A du 2026-10-30 : service `cpl-produit` créé vide à la main, premier `apply` sous F1, PostgreSQL après ce premier `apply`) | **aucune ligne** (modification, suppression, adoption) concernant ce service, sinon **STOP** ; que le `plan` puisse ou non afficher une ressource non possédée : **NON VÉRIFIÉ** ; compatibilité du partial non démontrée (`docs/GUIDE_RAILWAY.md` §11.9.5, §11.9.6) |
| R1.0.14 | Régime établi (après le premier déploiement, R1.7 réussi) | `plan` sans changement voulu : **aucune ligne**, aucune création, modification ni suppression ; code 0 si `--detailed-exit-code` existe à la version utilisée. Toute ligne est lue. **Toute ligne non autorisée, même classée `safe`, entraîne STOP.** **Si les seules lignes restantes sont les deux `variable.set` des littérales : STOP et retour au propriétaire, sans `apply`.** Déclarer une valeur documentée par commit ne se fait qu'après ce retour, sur décision du propriétaire. Le `plan` sans changement reste un critère de réception **non démontré** : objectif contrôlé, non résultat acquis (`docs/GUIDE_RAILWAY.md` §11.9.7). Ce contrôle ne prouve pas la présence des variables `preserve()` |

**`plan` n° 2, 3 et 4, application de la règle de R1.0.14 (décisions du propriétaire du 2026-10-30, 18:31,
`docs/GUIDE_RAILWAY.md` §11.9.7, §12.1.1) :** toute ligne `deploy` inattendue ou toute ligne non autorisée, même classée
`safe` ou de valeur documentée, entraîne **STOP** et retour au propriétaire, sans déclaration automatique par commit. Si
les seules lignes sont les deux `variable.set` des littérales : **STOP, sans `apply`**. Le `plan` n° 1 garde le traitement
de R1.0.8.

Après l'`apply` : R1.0.3, puis le point 3 (aucune commande de démarrage) avant tout déploiement.

1. Projet Railway ; service PostgreSQL du projet, créé dans l'interface selon le mode ratifié par le propriétaire
   (D14, `docs/GUIDE_RAILWAY.md` §11.9.5 : configuration explicite hors IaC, non possédée par le partial ; image
   `postgres-ssl` désignée par son empreinte, confirmée avant création avec `linux/amd64`, sa prise en charge par
   Railway et l'affichage par Railway de l'empreinte exécutée, préalable du contrôle de provenance de R1.7 ; gabarit de
   Railway en `:18` exclu sans décision). Création **non autorisée** à ce jour. **Ne pas ajouter
   « Public Access »** (proxy TCP public) à PostgreSQL : réseau exclusivement privé. La numérotation de cette liste
   ne fixe pas l'ordre de création : PostgreSQL est créé **après le premier `apply`** (décision A du 2026-10-30, 18:14,
   `docs/GUIDE_RAILWAY.md` §11.9.7).
2. Service `cpl-produit` créé vide, région **à décider** (décision C différée, `docs/GUIDE_RAILWAY.md` §11.9.7) ; volume
   monté sur `/data` et réplique par le premier `apply`. Après celui-ci, et après commit de l'état F2 (à committer après
   D11) : source copiée du fichier, identifiants du registre.
3. Réglages et variables : `docs/GUIDE_RAILWAY.md` §11 et `deploy/railway/variables.exemple`, dont
   `VIR_PROVIDER_MODE=real`, `RAILWAY_DEPLOYMENT_DRAINING_SECONDS=15`, `DATABASE_URL` composée en
   `postgresql+psycopg2://` depuis les variables de référence du service PostgreSQL, et
   `SAUVEGARDE_EXTERNE_SCRIPT` si le stockage externe est prêt. Ne créer que les variables qui reçoivent une
   valeur. Une variable du fournisseur VIR créée vide (`VIR_*_ENABLED`, `VIR_*_TIMEOUT_MS`) empêche VIR de
   démarrer (constaté en conteneur, `docs/GUIDE_RAILWAY.md` §11.8).
   **Contrôle avant le déploiement (avant le point 5) : aucune commande de démarrage** sur le service
   `cpl-produit`, quelle que soit la méthode de mise en place. Fait documenté (page `/deployments/start-command`) :
   une commande de démarrage « overrides the image's `ENTRYPOINT` ». Conséquence, établie par le dépôt : elle
   contournerait `deploy/railway/demarrer.sh`, donc la garde K1 (refus du démarrage hors `real`,
   `docs/GUIDE_RAILWAY.md` §11.4, points d'entrée non couverts). Au procès-verbal : le champ de la commande de
   démarrage (« Start Command ») **vide**, constaté dans les réglages du service (intitulé et emplacement du
   champ dans l'interface : **à vérifier sur Railway**). Champ renseigné : **ÉCHEC**, arrêt de la réception
   avant le déploiement. R1.6 (`provider_mode` vaut `real`, premier contrôle après le déploiement) reste le
   contrôle de dernier recours.
4. Exposition : selon la décision du propriétaire (§12 du guide). Sans adresse publique, la réception se fait
   par `ssh` seulement (R2 à R7) ; l'étape R9 (bord HTTPS) attend l'adresse.
5. Déploiement : commande de pré-déploiement `T migrer` (CPL `031 (head)`, `pi_auth` v4), saisie **telle
   quelle**, sans `sh -c` ni autre enveloppe ; contrôle de santé `/health` au déploiement. Mécanisme K12
   (`docs/GUIDE_RAILWAY.md` §11.8) : que Railway remplace le point d'entrée ou lui passe la commande en
   arguments, `migrer` est exécuté ; toute autre forme reçue en arguments est refusée (code 2, « Commande
   refusée par le point d'entrée ») et le pré-déploiement échoue. **Préparé et vérifié en conteneur local,
   non vérifié sur Railway** : ce contrôle en est la vérification. Journal du pré-déploiement, à joindre au
   procès-verbal ; critère de réussite, **toutes** les conditions :
   - il se termine par `pi_auth schema version 4` puis `031 (head)` ;
   - il ne contient **aucune** ligne « Montage prêt », ni « Avertissement : politique de conservation », ni
     « Démarrage refusé », ni « Commande refusée par le point d'entrée » ;
   - le pré-déploiement est marqué réussi par Railway, et le déploiement se poursuit.
   Sinon → **ÉCHEC, arrêt de la réception**. Une ligne « Montage prêt » signifierait que le point d'entrée a
   démarré le service au lieu de `migrer` (image antérieure à K12) ; « Commande refusée » que Railway a
   transmis la commande sous une autre forme (par exemple enveloppée dans un interpréteur) : la forme exacte
   reçue est alors à relever au procès-verbal. Un échec de `migrer` (base injoignable, migration en échec)
   donne un code non nul : le déploiement ne se poursuit pas (documentation Railway). Délai du
   pré-déploiement : selon la décision du propriétaire (§12 du guide).
6. **Contrôle du mode, premier contrôle après le déploiement :**
   `ssh curl -s http://127.0.0.1:8001/health` → `provider_mode` **`real`**. Toute autre valeur (dont
   `simulated`) : **ÉCHEC, arrêt de la réception**, redéploiement après correction de la variable. Une variable
   absente, vide ou autre que `real` doit déjà avoir empêché le démarrage (journal du déploiement :
   « Démarrage refusé : VIR_PROVIDER_MODE … », code 2, garde K1) : un service démarré dans ce cas est un
   **ÉCHEC** de la garde, à relever au procès-verbal.
7. **Versions PostgreSQL, règle K8** (décision du propriétaire du 2026-10-28, `docs/GUIDE_RAILWAY.md`
   §11.2.1), **et provenance de l'image PostgreSQL** (entrée distincte, ci-après), avant toute mise en service :
   - **relevé automatique, contrôle de référence** (suite de K8, `docs/GUIDE_RAILWAY.md` §11.2.1) :
     `ssh bash /opt/cpl-produit/src/pi/deploy/railway/versions_postgresql.sh` → code 0 et la ligne
     `Versions majeures PostgreSQL égales (serveur N, pg_dump N, pg_restore N) : règle K8 … satisfaite.` ; le même
     contrôle est la ligne `Versions majeures PostgreSQL …` de `ssh T verifier` (R2, OK ou BLOQUANT) et précède
     toute sauvegarde et toute restauration (`T sauvegarde`, `T restaurer` : code 5, rien n'est fait, si les
     versions diffèrent ou ne sont pas relevées). Il interroge le serveur réellement connecté (`show
     server_version`) et les binaires `pg_dump` et `pg_restore` réellement exécutés ; le script n'est lisible
     que par root et le groupe `cpl-produit` (utilisateur de la session `railway ssh` non documenté, R2) : à
     défaut, `ssh T verifier` ; **NON EXÉCUTÉ sur Railway** (essayé en conteneur local) ;
   - **relevé manuel, recours** (si le script ne peut être lancé, ou pour confirmer) : version du serveur
     **sur Railway** : `ssh bash -c 'psql "${DATABASE_URL/+psycopg2/}" -Atc "show server_version"'` ; version
     de `pg_dump` et de `pg_restore` **de l'image déployée** : `ssh pg_dump --version` et
     `ssh pg_restore --version` ; version majeure = premier nombre ;
   - **relevé de la configuration (D14)** : image **et empreinte** affichées par le service PostgreSQL, et mode de
     création, au procès-verbal (l'étiquette `:17` n'est plus la référence). Une image déclarée en 17 ne remplace pas
     le contrôle K8 : R1.7 reste une condition **bloquante** de réception, seule la version réellement exécutée vaut
     preuve. Aucune valeur n'est codée dans le contrôle automatique (égalité des majeures, K8) ;
   - **contrôle de provenance de l'image (entrée distincte du contrôle K8 ; décision du propriétaire du 2026-10-30 :
     STOP, sans dérogation automatique)** : l'empreinte de l'image PostgreSQL exécutée, relevée ci-dessus, est comparée
     à la référence approuvée. Valeurs : `docs/GUIDE_RAILWAY.md` §11.9.5. **Correspondance index → manifeste `linux/amd64`
     → PostgreSQL 17 : RATIFIÉE**, confirmée au registre le 2026-10-30 ; **référence candidate au déploiement** : reste
     candidate jusqu'à confirmation avant création. Seule `linux/amd64` est dans le périmètre approuvé ; le manifeste
     `arm64` de l'index en est exclu (ratifié le 2026-10-30, `docs/GUIDE_RAILWAY.md` §12.1.1). Une empreinte de manifeste
     `linux/amd64` différente de l'empreinte d'index n'est pas, à elle seule, un échec si leur correspondance est
     démontrée.

     Empreinte **non disponible**, **ne correspondant pas** à la référence approuvée, ou **ne pouvant être reliée de
     manière vérifiable** à cette référence → **ÉCHEC DE PROVENANCE avec STOP** : aucune mise en service ; aucune
     substitution automatique d'image ; aucun passage à une autre version ; aucun contournement du contrôle K8 ; retour
     au propriétaire avec les éléments observés. **La réussite de K8 ne compense pas un échec de provenance**, et
     inversement.

     Que Railway affiche l'empreinte de l'image exécutée : **NON VÉRIFIÉ**, précondition à confirmer avant création. Si
     Railway ne l'affiche pas, ce contrôle échoue systématiquement (STOP) ; ce STOP n'est pas levé pour cette raison.

   Contrôle K8 : les trois versions majeures sont égales → **RÉUSSI** (R1.7 exige en outre le contrôle de provenance
   réussi). Toute différence, ou un relevé impossible (code 5 du
   relevé automatique) → **ÉCHEC avec STOP**, quel que soit le relevé qui la constate : aucune mise en service,
   aucune validation de R6, de R7 ni des sauvegardes ; aucun alignement automatique ni changement de version
   sans validation du propriétaire. Valeur de référence retenue (décision du 2026-10-28, 21:52) : **17** ; la
   règle reste l'égalité (K8) ; si Railway ne fournit que 18 : STOP et passe distincte (point 4 de K8). Faits
   antérieurs : `pg_dump` refuse un serveur de version majeure supérieure ; une archive de `pg_dump` 17 ne se
   restaure pas sur un serveur 16 (§11.2). Contrôle à rejouer après chaque reconstruction de l'image et à
   chaque réception, y compris sur la cible de R7. Sorties jointes au procès-verbal.

   *Note du 2026-12-15 (résultat de V1, sans modification des critères ci-dessus) :* V1 exécutée le 2026-12-08 par
   le propriétaire, **positive avec une réserve** (`docs/PROTOCOLE_ESSAI_PRESERVE.md` §10, « Résultat du 2026-12-08 » ;
   `docs/GUIDE_RAILWAY.md` §12.1.1). Railway accepte l'image référencée par empreinte, la conserve entière, la tire et
   la démarre. **Réserve :** Railway n'affiche pas l'empreinte complète de l'image exécutée ; l'écran du déploiement
   montre `sha:5e806`, cinq caractères qui reprennent le début de la référence saisie (index), et non le manifeste
   `linux/amd64` exécuté. La méthode du contrôle de provenance face à un affichage abrégé est une **décision du
   propriétaire, ouverte** ; cette note ne lève ni ne réduit le contrôle de provenance, ni le STOP qui l'accompagne.

## R2. Vérification du service en marche

`ssh T verifier` (`deploy/railway/verifier_service.sh`, lecture seule ; aucune valeur secrète affichée).

| Ligne attendue | Attendu à ce jour |
|---|---|
| `VIR_PROVIDER_MODE=real`, `VIR /health : provider_mode real` | OK |
| `PI_TLS_TERMINATION=proxy`, `PI_PUBLIC_ORIGIN`, `PORT`, secrets présents, `VIR_RETENTION_DAYS=30`, `RAILWAY_DEPLOYMENT_DRAINING_SECONDS` ≥ 15 | OK |
| `DATABASE_URL : … hôte du réseau privé (*.railway.internal)` | OK (sinon : base hors du réseau privé, à expliquer) |
| `/data est un point de montage`, sous-dossiers 0700 du service | OK |
| `COMPOSITION.installee`, migrations CPL à la tête, schéma `pi_auth` | OK |
| `Versions majeures PostgreSQL égales (serveur 17, pg_dump 17, pg_restore 17)` (K8, R1.7 automatique) | OK ; BLOQUANT (différentes ou non relevées) : STOP de R1.7 |
| PI, VIR, PGDR `/health` sur la boucle locale | OK |
| politique de conservation | **BLOQUANT tant que les durées `PI_CONSERVATION_*` ne sont pas inscrites** (cinq valeurs déjà décidées par le propriétaire, non encore inscrites dans le dépôt, D9) |
| `SAUVEGARDE_EXTERNE_SCRIPT` | **BLOQUANT tant que le stockage externe n'est pas choisi et raccordé** (non sélectionné ; aucune sauvegarde de production ne doit dépendre du seul volume Railway, D11) |
| aucun adaptateur VIR réel activé | ATTENTION tant que la gouvernance VIR n'autorise aucun fournisseur |

Un BLOQUANT de conservation ou de sauvegarde externe n'arrête pas la réception **technique** (il interdit
l'ouverture publique) ; tout autre BLOQUANT l'arrête.

Compléments : `ssh cat /opt/cpl-produit/COMPOSITION.installee` ; processus principal et services en uid 10001
(`cpl-produit`) : `ssh grep Uid /proc/1/status` (l'utilisateur de la session `railway ssh` elle-même n'est pas
documenté par Railway ; `taches.sh` abandonne les privilèges dans tous les cas).

## R3. Isolement des services internes

| # | Contrôle | Attendu |
|---|---|---|
| R3.1 | Ports d'écoute dans le conteneur (`ssh cat /proc/net/tcp /proc/net/tcp6`) | VIR (8001) et PGDR (8002) sur 127.0.0.1 seulement ; PI sur `0.0.0.0:$PORT` |
| R3.2 | PostgreSQL : réglages réseau du service (configuration explicite hors IaC, D14 ; réseau exclusivement privé) | aucun « Public Access », aucun domaine, aucun proxy TCP |
| R3.3 | Service applicatif : réglages réseau | aucun domaine tant que l'exposition n'est pas décidée ; aucun proxy TCP |

## R4. Comptes et parcours sans fournisseur réel

1. Deux comptes fictifs : `ssh python -m product_integration.auth.cli create-account --login <identifiant>`
   (mot de passe saisi sans écho dans la session).
2. Depuis le conteneur (`ssh`, `curl` en HTTP sur `127.0.0.1:$PORT`), avec l'en-tête `Origin` égal à
   `PI_PUBLIC_ORIGIN`, le cookie de session et son jeton CSRF à chaque écriture : connexion de A ; dossier par VIN fictif → `201`, `SUCCESS` / **`UNRESOLVED`**
   (`insufficient_data`, `simulated: false`) : aucune identification inventée ; dossier sans consentement →
   `422 CONSENT_REQUIRED`, message fixe ; B refusé (`404`) sur le dossier de A ; `POST /api/media` → `404`.
3. Résultat attendu à ce jour : **aucune identification réelle possible** (gouvernance VIR `a4c0172`) ; le
   parcours complet d'identification attend R8.

## R5. Redémarrage et reprise

| # | Contrôle | Attendu |
|---|---|---|
| R5.1 | Redéploiement ou redémarrage du service | arrêt par SIGTERM en code 0 dans le délai de grâce ; R1.6 et R2 de nouveau conformes ; comptes et dossiers de R4 conservés |
| R5.2 | Panne simulée d'un service interne : `ssh sh -c 'for p in /proc/[0-9]*; do grep -qa "vir[.]api[.]routes" $p/cmdline && kill ${p#/proc/}; done'` (l'image n'a pas `pkill`) | le lanceur s'arrête en code 1 ; Railway relance (politique `On Failure`) ; R1.6 conforme ensuite ; l'événement apparaît dans l'historique du déploiement |
| R5.3 | Journaux (`/data/montage/*.log` et journaux Railway) | aucun secret, mot de passe, VIN, plaque, jeton ; aucune trace inattendue |

## R6. Sauvegarde externe

Seulement si un stockage externe a été choisi et raccordé (`SAUVEGARDE_EXTERNE_SCRIPT`), avec les données
fictives de R4.

1. `ssh T sauvegarde` → ligne `Versions majeures PostgreSQL égales` (contrôle K8, avant toute écriture ;
   sinon code 5, rien n'est fait), copie sur le volume, `Sauvegarde vérifiée` (contrôle d'intégrité avant
   envoi), puis `Transfert externe terminé`, code 0. Sans script : code 3 (**pas** une sauvegarde externe).
2. Sur un poste de confiance : rapatrier la copie depuis le stockage externe, puis
   `SOURCE=<copie> deploy/verifier_sauvegarde.sh` → `Sauvegarde vérifiée` (même dossier, mêmes empreintes).
3. Production (`cpl-produit-prod`, depuis le 25 décembre 2026) : la même tâche part aussi chaque jour à 03:00 UTC, sans
   intervention (`docs/GUIDE_RAILWAY.md` §13.7) ; `taches.sh verifier` signale la dernière exécution. Une sauvegarde manuelle
   lancée pendant une sauvegarde planifiée est refusée (code 4, verrou des tâches).
4. Les sauvegardes natives des volumes Railway, si elles sont activées, **ne remplacent pas** cette étape :
   elles se restaurent dans le même projet et le même environnement, et l'effacement d'un volume supprime ses
   sauvegardes (`docs/GUIDE_RAILWAY.md` §11).

## R7. Restauration sur une cible isolée

Jamais sur la production. Cible : **un autre environnement Railway** (ou un autre projet), avec son propre
PostgreSQL et son propre volume, la même image, `CPL_MAINTENANCE=1`. **Préalable : R1.7 sur la cible**
(version majeure de son serveur PostgreSQL égale à celle de `pg_dump`/`pg_restore` de l'image, règle K8 ;
relevé automatique : `ssh bash /opt/cpl-produit/src/pi/deploy/railway/versions_postgresql.sh`) ; différence :
**STOP**, aucune restauration ni validation. `T restaurer` refuse d'ailleurs lui-même, avant toute écriture
(code 5 : ni verrou des tâches, ni `RESTAURATION_A_PURGER`, base et volume de la cible inchangés, constaté en
conteneur local) ; l'écart n'est pas résolu par hypothèse (`docs/GUIDE_RAILWAY.md` §11.2.1).

1. Copier la sauvegarde rapatriée sur le volume de la cible (lisible par `cpl-produit`) ; `ssh T
   verifier-sauvegarde` avec `SOURCE=<dossier>` → vérifiée.
2. `ssh` avec `SOURCE=<dossier>` : `T restaurer` → sans politique : code 1, verrou
   `RESTAURATION_A_PURGER` conservé (attendu tant que D3 n'est pas décidée) ; avec politique : code 0.
   `T finir-restauration` après décision.
3. Vérification du résultat : retirer `CPL_MAINTENANCE`, redéployer la cible, puis R1.6, R2 et R4
   (sessions restaurées refusées, dossiers de A identiques, B refusé).
4. La production n'est pas touchée (R2 de la production inchangé).

## R8. Fournisseur VIR réel (autorisation distincte, facultative)

Préalables : fournisseur retenu, droits d'usage, commit VIR de gouvernance (`rgm.yaml`) revu et nouvelle
composition, secrets du fournisseur saisis dans Railway. Un seul appel, VIN ou plaque **de test fournis par
le propriétaire** ; constater adresse, TLS, réponse et quota ; aucune donnée réelle conservée au-delà de
`VIR_RETENTION_DAYS=30`. Sans ces préalables : **NON EXÉCUTÉ**, et l'ouverture publique reste bloquée.

## R9. Bord HTTPS de Railway (si une adresse est attribuée)

| # | Contrôle | Attendu |
|---|---|---|
| R9.1 | `curl -sI https://<adresse>/health` | `200`, TLS 1.2 ou plus, en-têtes CSP, HSTS, `X-Frame-Options: DENY`, `nosniff` |
| R9.2 | `curl -sI http://<adresse>/` | `301` vers HTTPS (fait Railway documenté) |
| R9.3 | Connexion dans un navigateur, cookie | `Secure`, `HttpOnly`, `SameSite=Strict` ; écriture refusée (`403`) avec une autre `Origin` |
| R9.4 | `PI_PUBLIC_ORIGIN` | égale à l'adresse exacte ; pour un domaine raccordé : CNAME et TXT donnés par Railway, certificat émis, `PI_PUBLIC_ORIGIN` changée, redéploiement |

## R10. Fin de réception

> Production `cpl-produit-prod` (2026-12-25) : R6 et R7 non exécutées ; R9.1, R9.2, R9.4 constatées, R9.3 à constater ; R10
> ouverte. Décision du propriétaire du 2026-12-24 (22:53) : l'exigence de R8 est levée pour l'ouverture à des **testeurs**
> seulement, et maintenue pour toute ouverture au public. Détail : `docs/GUIDE_RAILWAY.md` §13.

- Supprimer les comptes et données fictifs, ou détruire l'environnement de réception, selon la décision du
  propriétaire ; retirer l'adresse publique si elle n'était attribuée que pour R9.
- Procès-verbal : chaque étape, son statut, ses sorties ; liste des BLOQUANTS restants.
- **L'ouverture aux conducteurs reste interdite** tant que restent : fournisseur VIR réel (R8), durées de
  conservation, sauvegarde externe vérifiée (R6, R7), versions PostgreSQL conformes (R1.7, K8), provenance de
  l'image PostgreSQL vérifiée (R1.7), et les autres
  conditions de `docs/GUIDE_RAILWAY.md` §12.
