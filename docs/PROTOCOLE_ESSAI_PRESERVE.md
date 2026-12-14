# Protocole d'essai minimal de `preserve()` (documentaire, NON EXÉCUTÉ)

Rédigé le 2026-10-30 à la demande du propriétaire (décision du 2026-10-30, 11:49, point 6 : `docs/GUIDE_RAILWAY.md`
§12.1.1). **Ce protocole n'autorise rien.** Aucune opération décrite ici n'a été exécutée. Aucune création Railway,
aucun `plan`, aucun `apply`, aucune dépense ne sont autorisés. D14 reste close au niveau décisionnel.

**Mise à jour : les essais P1 et P2 ne sont plus requis pour `preserve()`** (décision A du propriétaire du 2026-10-30,
18:14, `docs/GUIDE_RAILWAY.md` §12.1.1 : D7 tranchée, R1.0.9 amendé). Le protocole est conservé pour mémoire ; ses mentions
de D7 et de R1.0.9 datent d'avant cette décision. V1 (§10) a été exécutée par le propriétaire le 2026-12-08 : positive,
avec une réserve (§10, « Résultat du 2026-12-08 »).

Étiquettes : **DOCUMENTÉ** (écrit sur docs.railway.com, lu le 2026-10-30, sans compte ni CLI) ; **NON VÉRIFIÉ** (rien ne
l'établit) ; **NON ÉTABLI** (absent de la documentation lue) ; **DÉDUIT** (hypothèse de l'assistant, jamais un fait).

## 1. Objet

Établir, avec le moins d'opérations Railway possible, cinq comportements aujourd'hui NON VÉRIFIÉS :

| # | Comportement | Où il est ouvert |
|---|---|---|
| (a) | Effet de `preserve()` sur une variable qui n'existe pas encore | §11.9.4, point 2 ; R1.0.9 |
| (b) | Sort d'une variable présente sur Railway mais absente du fichier | §11.9.4, point 1 ; R1.0.9 |
| (c) | Comportement du `plan` quand `service.cpl-produit` n'existe pas | §11.9.5 ; §11.9.6 |
| (d) | Le `plan` n'affecte-t-il aucune ressource non possédée (PostgreSQL créé à la main), et l'affiche-t-il | §11.9.5 ; R1.0.13 |
| (e) | Effet d'un nom de projet différent du projet lié | §11.9.2 |

Le §11.9.6 (« Écart soumis au propriétaire ») et le §12.2, point 12, renvoient à ce protocole. La documentation relue
le 2026-10-30 ne tranche aucun de ces cinq points :
- `/infrastructure-as-code/reference` : `preserve()` signifie « keep the value that is already set in Railway » ; rien
  sur une variable sans valeur existante, rien sur une variable absente du fichier ;
- `/cli/config` : rien sur le traitement de `preserve()` par `plan`, ni sur une ressource qui n'existe pas encore ;
- `/infrastructure-as-code` : le `plan` « only reads Railway state and prints the changes that would be applied » ; un
  partial nommé laisse en place, quand elles manquent au fichier, les ressources qu'il ne possède pas ; rien sur leur
  affichage ; le rôle du nom passé à `project()` n'est pas expliqué.

### Limite de portée d'un essai sans `apply`

- Un `plan` montre ce que la CLI **propose**, pas l'état obtenu après un `apply`. Il ne peut donc pas prouver seul le
  résultat final de (a) et (b). Seule l'absence ou la présence d'une ligne est observable.
- Une absence de ligne ne vaut pas preuve d'innocuité. Pour (d), elle dit que le `plan` n'affiche rien, pas que
  l'`apply` n'y toucherait pas ; la sémantique documentée du partial (§11.9.1) reste le seul appui.
- Si le `plan` ne dit rien du sort d'une variable, le point reste **ouvert**. Le protocole ne prévoit pas d'`apply`
  pour le lever : ce serait une décision distincte du propriétaire (D8).
- Pour (a) à la création du service, un `plan` ne suffit pas : la CLI 5.42.1 (code lu, non exécuté) transmet les marqueurs
  au serveur sans erreur locale, et leur traitement ne s'observe qu'au serveur. Ce cas est évité par la décision A.

## 2. Variantes (présentées sans choix)

Le choix appartient au propriétaire. Les opérations numérotées sont au §4.

| | **P1 : cible elle-même** (`cpl-produit-test` / `staging`) | **P2 : projet jetable distinct, fichier minimal** |
|---|---|---|
| Fichier | `.railway/railway.ts` réel, inchangé, au commit relevé | fichier minimal, hors du dépôt, déclarant un service de test, une variable en `preserve()`, un partial nommé, et un nom de projet fixé |
| Prouve | comportement du **fichier réel** sur la **cible réelle** pour (a) et (c) ; (b) et (d) seulement avec les préparations du §4.2 | les mêmes mécanismes, y compris (b), (d) et (e), sans toucher à la cible |
| Ne prouve pas | (e) : sous la CLI 5.42.1, le contexte est vide, le repli `cpl-produit-test` est utilisé, le nom n'entre pas dans le diff ; une autre version peut remplir le contexte ; pas de différence possible sans autre fichier (DÉDUIT). (d) pour un vrai PostgreSQL, sauf à le créer (conditions du §11.9.5) | **le fichier réel** ; rien sur `cpl-produit`, son volume ni ses six variables ; transposition à la cible à justifier point par point ; (d) pour un PostgreSQL 17 hors IaC, sauf à en créer un |
| Traces laissées | la cible elle-même est créée, ce qui est prévu ; un service `cpl-produit` créé à la main pour (b) resterait sur la cible, à retirer ou à assumer (effet d'un premier `apply` sur un service créé à la main : NON VÉRIFIÉ, §11.9.6) | un projet à supprimer ensuite ; la cible D3 reste vierge |
| Effet sur D7 | créer `cpl-produit` à la main réalise, pour l'essai, l'un des ordres encore ouverts : ne vaut pas décision, mais à examiner avant autorisation | aucun effet sur la cible |
| Autorisations requises | autorisation de création de la cible, puis D6 (chaîne du §3), plus une autorisation pour chaque préparation du §4.2 ; lecture GHCR si un PostgreSQL 17 est créé | autorisation distincte de créer le projet jetable, et autorisation de `plan` sur ce projet : la chaîne décidée vise la cible ; sa transposition à un projet jetable **n'est pas décidée** |
| Coûts possibles | §6 ; souscription éventuelle (D2) ; cible conservée après l'essai | §6 ; souscription éventuelle (D2) ; projet à supprimer |

Une combinaison reste possible (P2 d'abord, P1 ensuite), sans être proposée comme choix.

## 3. Préconditions (toutes requises ; aucune remplie à ce jour)

1. **Chaîne des autorisations** (décision du 2026-10-30, 11:49, point 4) : autorisation de création de la cible →
   création de la cible → autorisation D6 → premier `plan`. Chaque autorisation est indépendante. **Aucune n'est
   accordée.** Cet ordre ne préjuge pas de l'ordre de création de PostgreSQL et du service applicatif (D7).
2. **D2** : forfait non souscrit, plafond non confirmé, aucune dépense autorisée. L'essai n'a lieu que si D2 le permet.
3. **Poste et connexion par le propriétaire (D5).** L'assistant n'exécute aucune commande Railway et ne reçoit aucun
   identifiant (ni jeton, ni identifiant de projet ou d'environnement).
4. **Installation de la CLI, `login`, `link`** : chacun exige une autorisation distincte (règles permanentes).
5. **Valeurs factices non secrètes uniquement.** Aucune génération ni saisie de secret réel, en `staging` comme en
   production (décision du 2026-10-30, 11:49, point 7).
6. **Version de la CLI : exacte, à décider** (`railway --version` ; décision D non ratifiée, `docs/GUIDE_RAILWAY.md`
   §11.9.8). 5.42.1 est la référence provisoire de la vérification locale et le minimum exigé par le SDK 3.16.0 (§11.9.6).
7. **`.railway/` et Git.** `.railway/railway.ts` est suivi par Git, et il doit le rester sans changement. La CLI 5.42.1
   écrit le lien dans `~/.railway/config.json`, hors du dépôt, avec les jetons de connexion. Ce fichier ne se copie ni ne
   se colle. Aucun fichier nouveau n'est attendu sous `.railway/`, qui n'est pas ignoré par le dépôt : aucun `git add`
   global.
8. **Worktree propre et commit relevé** (§11.9.6, préalable 4). `npm ci --ignore-scripts` à la racine, `npm ls railway`
   → `railway@3.16.0`. Pour P2 : mêmes contrôles dans un dossier hors dépôt, avec la même version du SDK.
9. **Aucun `RAILWAY_TOKEN`, `RAILWAY_API_TOKEN`, `RAILWAY_PROJECT_ID` ni `RAILWAY_ENVIRONMENT_ID`** dans l'environnement,
   contrôlé sans afficher de valeur :
   `test -z "${RAILWAY_TOKEN:-}${RAILWAY_API_TOKEN:-}${RAILWAY_PROJECT_ID:-}${RAILWAY_ENVIRONMENT_ID:-}" && echo absents`.
10. **Aucune restauration en cours** (`CPL_MAINTENANCE=1`) dans l'environnement visé.

## 4. Opérations envisagées

### 4.1 Règle

L'**essai** se fait en lecture seule : `railway config partials list` et `railway config plan`, valeurs masquées.
**Jamais d'`apply`**, sous aucune forme. Interdits : `--show-values`, `--decrypt-variables`, `--json`, `--out`,
`config pull`, `config init`, `config migrate`, `--verbose` et `--full` (le masquage n'est documenté que pour la sortie
par défaut, pas pour ces options).

### 4.2 Préparations : ce ne sont pas des lectures

(a) et (c) s'observent sur un environnement vide. **(b) et (d) ne s'observent pas sans écriture préalable**, faite dans
l'interface : il faut un service portant une variable absente du fichier, ou une ressource non possédée. Ces préparations
sortent de la lecture seule. Chacune appelle une autorisation propre, et le propriétaire peut les refuser : (b) et (d)
restent alors ouverts.

| # | Préparation | Sert à | Limite |
|---|---|---|---|
| PR1 | Service vide (aucune source, aucun déploiement), portant une variable factice `ESSAI_FACTICE=valeur-factice-non-secrete`. Sur P1, ce service se nomme `cpl-produit` | (b) | une variable ajoutée dans l'interface crée un changement préparé (« staged ») qu'il faut relire et déployer (DOCUMENTÉ, `/variables`) ; ce que voit le `plan` d'un changement préparé : NON ÉTABLI. **Aucun déploiement n'est prévu** |
| PR2 | Service témoin vide, non déclaré, nommé `temoin-non-possede` | (d) | prouve le traitement d'un **service** non possédé, pas d'un PostgreSQL hors IaC |
| PR3 | Vrai service PostgreSQL 17 hors IaC | (d), forme complète | exige toutes les conditions avant création du §11.9.5, dont la nouvelle lecture GHCR autorisée ; consomme des ressources (§6) ; ordre de création : D7 |

### 4.3 Ordre précis

Commun aux deux variantes. Le propriétaire exécute, sur son poste, à la racine du dépôt (P1) ou du dossier d'essai (P2).
Chaque étape commence après relecture de la précédente par l'assistant.

| # | Opération | Observe |
|---|---|---|
| E1 | `railway --version` | précondition 6 |
| E2 | Contrôle de la précondition 9 | absence de jeton |
| E3 | `railway login` (D5), `railway link --project <projet> --environment <environnement>` | lien |
| E4 | `git status --short --ignored -- .railway` | aucun fichier nouveau attendu (CLI 5.42.1) ; sinon nom seulement, jamais son contenu, et STOP (§8, point 11) |
| E5 | `railway config partials list` | aucune propriété nommée attendue |
| E6 | `railway config plan`, environnement vide | (c), puis (a) sans service |
| E7 | Seulement si PR1 est autorisée et faite : `railway config plan` | (b), (a) avec service existant, effet d'un service déjà créé |
| E8 | Seulement si PR2 ou PR3 est autorisée et faite : `railway config plan` | (d) |
| E9 | P2 seulement : `railway config plan` avec un nom fixé différent du projet lié, sur le fichier du dossier d'essai | (e) |

Pour E9, l'option `--file` existe (« Use a specific configuration file », `/cli/config`). Sur P1, E9 n'a pas lieu :
`.railway/railway.ts` ne se modifie pas pour un essai.

Sans autorisation, aucun retrait n'est fait. Le retrait d'un service d'essai ou du projet jetable est une écriture : il
appelle sa propre autorisation.

### 4.4 Ce que le propriétaire colle à l'assistant

Après relecture par le propriétaire, et rien d'autre :
- sorties de E1, E2 et E5 ;
- sorties de E6 à E9, valeurs masquées ;
- nom (pas le contenu) de tout fichier apparu en E4 ;
- message d'erreur éventuel, mot pour mot.

Jamais : jeton, identifiant de projet, d'environnement ou de service, contenu du fichier de lien, valeur d'une variable.
Une valeur apparue dans une sortie : ne pas la coller, appliquer le STOP du §8.

## 5. Risques

Niveaux estimés par l'assistant (DÉDUIT).

| Risque | Niveau | Parade |
|---|---|---|
| `apply` lancé par erreur, ou confondu avec `plan` | élevé | commandes copiées telles quelles ; `apply` interdit ; arrêt au moindre doute |
| Secret réel saisi pour « faire passer » l'essai | élevé | valeurs factices seulement ; STOP si le `plan` paraît en exiger une |
| Valeur affichée dans une sortie | élevé | options du §4.1 interdites ; relecture avant de coller ; STOP |
| Fichier de lien ajouté à Git (`.railway/` non ignoré) : sous la CLI 5.42.1, le lien est écrit hors dépôt (`~/.railway/config.json`) ; le risque ne subsiste que pour une autre version | moyen | ajout par chemin uniquement ; E4 ; aucun commit pendant l'essai |
| Mauvais projet ou environnement lié | moyen | relire le nom affiché par le `plan` (R1.0.2) avant toute lecture du reste |
| Cible modifiée pour l'essai (P1), ce qui fausse un futur premier `plan` | moyen | préparations autorisées une à une ; état consigné au procès-verbal ; retrait autorisé à part |
| Conclusion tirée d'une absence de ligne | moyen | limite du §1 ; résultat consigné comme « non affiché » |
| Conclusion sur (a) à la création tirée d'un `plan` | moyen | Ha2 et Ha3 ne se distinguent qu'au serveur ; un `plan` ne suffit pas (§1, §7) |
| Résultat de P2 étendu à tort au fichier réel | moyen | lecture point par point, §2 |
| Essai ambigu à cause des changements préparés (PR1) | moyen | le noter tel quel ; aucun déploiement pour le lever |
| Dépense engagée par souscription ou ressource oubliée | moyen | D2 ; STOP sur toute demande de paiement ; §6 |
| Essai présenté comme décision D7, ou comme levée de R1.0.9 | faible | §7 et §9 : aucune conclusion n'est tirée ici |

## 6. Coûts possibles

Source : documentation publique, lue le **2026-10-30**, sans compte. Rappel : **D2, aucune dépense autorisée**. Le plafond
de 30 USD/mois reste proposé, non confirmé.

| Élément | Établi par la documentation | URL |
|---|---|---|
| Forfaits | Free 0 USD/mois, Hobby 5 USD/mois, Pro 20 USD/mois, Enterprise sur mesure | https://docs.railway.com/pricing/plans |
| Usage inclus | Hobby : 5 USD d'usage par mois ; Pro : 20 USD ; la souscription est due même sans usage (écrit pour Hobby) | https://docs.railway.com/pricing/plans |
| Tarifs d'usage | CPU 20 USD/vCPU/mois ; mémoire 10 USD/Go/mois ; volume 0,15 USD/Go/mois ; sortie réseau 0,05 USD/Go ; facturation à la minute pour le calcul | https://docs.railway.com/pricing/plans , https://docs.railway.com/pricing |
| Constructions | « Service builds are free » | https://docs.railway.com/pricing/plans |
| Essai gratuit | crédit unique de 5 USD pour 30 jours au plus ; puis retour au forfait Free (1 USD de crédit par mois) ; la page cite une limite de 5 services par projet et de 1 Go de mémoire, sans que leur application à l'essai soit vérifiée ici ; volumes d'un compte d'essai supprimés 30 jours après l'expiration du crédit | https://docs.railway.com/pricing/free-trial |

| Question | Statut |
|---|---|
| Coût d'une exécution de `plan` | **NON ÉTABLI** (`/infrastructure-as-code` n'en parle pas) |
| Accès à `railway config plan` selon le forfait, dont Free et essai gratuit | **NON ÉTABLI** |
| Coût de création d'un projet ou d'un environnement | **NON ÉTABLI** |
| Coût d'un service sans source ni déploiement (PR1, PR2) | **NON ÉTABLI** |
| Facturation d'un volume sans déploiement en cours | **NON ÉTABLI** |
| Montant total de P1, de P2, ou de PR3 | **NON ÉTABLI** : aucun chiffre avancé, la consommation réelle n'étant pas connue |
| Exigence d'un moyen de paiement pour l'essai gratuit | **NON ÉTABLI** |

### 6.1 Lecture du 2026-12-08 (forfait Hobby, V1)

**Limite de méthode :** pages de `docs.railway.com` lues par un outil de synthèse, sur une copie des 7 et 8 décembre
2026, et par extraits de recherche. Aucun texte brut. À revérifier à l'écran avant tout usage engageant. La lecture du
2026-10-30 ci-dessus est conservée.

Constat du propriétaire (captures d'écran de son compte, 2026-12-08), **ÉTABLI** : compte existant, espace
« paxtonef's Projects », forfait Hobby, 5 USD d'usage inclus par mois ; trois projets existants (`cooperative-essence`,
1 service en ligne, environnement `production` ; `timenative-backend`, aucun service ; `reliable-vitality`, aucun
service) ; usage du 1er au 8 décembre : 0,12 USD, facture estimée de la période : 0,29 USD ; l'écran du forfait affiche
« Up to 5 GB storage » et « Global regions ».

| Constat | Page | Niveau |
|---|---|---|
| Hobby : 5 USD/mois, 5 USD d'usage inclus ; au-delà, la différence est facturée | `/pricing/plans` | LU PAR SYNTHÈSE |
| Tarifs : RAM 10 USD/Go/mois ; CPU 20 USD/vCPU/mois ; sortie 0,05 USD/Go ; volume 0,15 USD/Go/mois | `/pricing/plans` | LU PAR SYNTHÈSE |
| Volume facturé sur l'espace utilisé, à la minute, et non sur la taille provisionnée | `/volumes/reference` | LU PAR SYNTHÈSE |
| Une image publique se déploie sur tous les forfaits ; seuls les identifiants de registre privé demandent Pro ; GHCR parmi les registres acceptés | `/guides/private-container-registry`, `/services` | LU PAR SYNTHÈSE |
| Hobby : volume de 5 Go par défaut, 10 volumes par projet, 50 services par projet | `/volumes/reference`, `/pricing/free-plan` | LU PAR SYNTHÈSE |
| Plafond du nombre de projets sous Hobby | aucune page trouvée | NON ÉTABLI |
| Coût de V1 : de l'ordre d'un centime par heure, pour une empreinte **supposée** de 0,5 Go de RAM et 0,1 vCPU | calcul | DÉDUIT ; consommation réelle NON ÉTABLIE |
| `railway delete` supprime définitivement le projet, ses services, ses déploiements et ses données ; l'usage d'un projet supprimé reste compté dans le total de la période | `/cli/delete`, `/projects/project-usage` | LU PAR SYNTHÈSE |
| Arrêt de l'accumulation après suppression | facturation à la minute | DÉDUIT |
| Un volume supprimé reste restaurable 48 heures ; rien n'est dit du volume d'un projet supprimé | `/volumes/reference` | LU PAR SYNTHÈSE ; second point NON ÉTABLI |
| 2026-12-08 : la suppression d'un projet est annulable pendant 48 heures (message de Railway à la suppression du projet jetable de V1 : « Your project is being deleted. You will have 48 hours to cancel the deletion. ») | écran | CONSTATÉ à l'écran |
| 2026-12-08 : facturation pendant ce délai de 48 heures | — | NON ÉTABLIE |
| Arrêt de la facturation du projet jetable supprimé | page « Usage » | NON CONTRÔLÉ au 2026-12-15 |

## 7. Résultats attendus (hypothèses, sans décision)

Toutes les hypothèses sont **DÉDUIT** : aucune n'est un fait, et d'autres résultats restent possibles. Les implications
sont des éléments à soumettre au propriétaire. Aucune ne modifie les décisions A et B du 2026-10-30 ; les mentions de
R1.0.9 et de D7 du tableau datent d'avant la décision A.

L'hypothèse Ha1 (échec du `plan`) est **retirée au niveau local** : la CLI 5.42.1 ne produit aucune erreur locale à la
création (code lu, non exécuté). Ha2 et Ha3 ne se distinguent qu'au serveur, et le `plan` ne suffit pas pour (a) à la
création.

| Comportement | Hypothèse (DÉDUIT) | Ce que cela impliquerait |
|---|---|---|
| (a) | Ha2 : à la création par `apply`, le serveur crée une variable vide | non observable par le `plan` ; une variable vide se lit comme `preserve` (CLI 5.42.1) ; cas évité par la décision A |
| (a) | Ha3 : à la création par `apply`, le serveur ne crée pas la variable | se distingue de Ha2 au serveur seulement ; cas évité par la décision A ; sur un service existant, `preserve()` est silencieux (CLI 5.42.1) |
| (b) | Hb1 : ligne de suppression, marquée destructive | STOP ; §11.9.4, point 1, serait établi ; confirme la prudence de R1.0.9 et l'interdiction d'`apply` sous `CPL_MAINTENANCE=1` |
| (b) | Hb2 : aucune ligne | suggère que la variable est ignorée, sans le prouver (§1) ; §11.9.4 reste prudent ; R1.0.9 inchangé |
| (b) | Hb3 : essai non concluant (changement préparé, §4.2) | point ouvert ; aucun déploiement pour le lever sans décision |
| (c) | Hc1 : le `plan` s'exécute et annonce la création de `service.cpl-produit` et `volume.cpl-produit-data` | conforme à R1.0.5 ; ne dit rien seul de (a) ; élément pour D7 |
| (c) | Hc2 : le `plan` échoue | l'ordre « `apply` d'abord » ne serait pas praticable en l'état ; élément pour D7 |
| (d) | Hd1 : aucune ligne sur la ressource non possédée | conforme à R1.0.13 pour ce qui est affiché ; compatibilité du partial : indice, pas preuve |
| (d) | Hd2 : ligne d'information, sans changement | à examiner au regard de R1.0.13 (« aucune ligne ») : STOP et retour au propriétaire |
| (d) | Hd3 : ligne de modification, suppression ou adoption | STOP ; R1.0.13 et §11.9.5 à réexaminer par le propriétaire |
| (e) | He1 : aucune ligne | suggère que le nom est ignoré, sans le prouver ; §11.9.2 reste prudent |
| (e) | He2 : renommage proposé | STOP ; effet établi pour un fichier minimal ; non attendu sous la CLI 5.42.1 : le contexte est vide, le repli `cpl-produit-test` est utilisé, le nom n'entre pas dans le diff (DÉDUIT) ; une autre version peut remplir le contexte |
| (e) | He3 : erreur | à consigner ; aucune conséquence sur le fichier réel sans revue |

## 8. Conditions STOP

Arrêt immédiat, aucune autre commande, retour à l'assistant, dans chacun de ces cas :

1. toute ligne destructive ;
2. tout renommage de projet proposé ;
3. toute variable supprimée ;
4. toute ligne concernant le service PostgreSQL (modification, suppression, adoption, ou simple mention non expliquée) ;
5. toute valeur secrète affichée ;
6. toute demande de paiement ou de souscription, toute limite de forfait, toute invitation à passer à un forfait supérieur ;
7. toute erreur inattendue, ou toute sortie différente de ce que la grille permet d'expliquer ;
8. projet ou environnement affiché autre que celui autorisé ;
9. CLI différente de la version exacte fixée par le propriétaire (décision D non ratifiée : sans version fixée, aucun
   essai), ou aide de la CLI différente des formes indiquées ;
10. toute demande de confirmation, ou toute proposition d'`apply`, de `pull` ou de `migrate` ;
11. tout fichier nouveau sous `.railway/` (aucun n'est attendu : la CLI 5.42.1 écrit le lien dans `~/.railway/config.json`,
    hors du dépôt), ou toute modification de `.railway/railway.ts` ;
12. aux `plan` n° 2, 3 et 4 de la séquence (`docs/GUIDE_RAILWAY.md` §11.9.7 ; décisions du propriétaire du 2026-10-30,
    18:31, §12.1.1) : toute ligne `deploy` inattendue ou toute ligne non autorisée, même classée `safe` ou de valeur
    documentée : STOP et retour au propriétaire, sans déclaration automatique par commit ; si les seules lignes sont les
    deux `variable.set` des littérales : STOP, sans `apply`. Le `plan` n° 1 garde le traitement de R1.0.8.

Un STOP n'est pas levé par l'assistant ni par l'exécutant : le propriétaire décide de la suite.

## 9. Autorisations

**Aucune n'est accordée. Le protocole n'autorise rien.** Sa rédaction ne vaut ni autorisation de créer la cible, ni
autorisation D6, ni autorisation D8, ni lecture GHCR, ni dépense, ni installation de la CLI, ni connexion. Chaque
autorisation reste indépendante, écrite et datée. Les essais P1 et P2 ne sont plus requis pour `preserve()`. D7 est
tranchée et R1.0.9 amendé par la décision A du 2026-10-30 (18:14), et les décisions déjà ratifiées ne sont pas modifiées.

## 10. Vérification V1 (empreinte, R1.7), EXÉCUTÉE le 2026-12-08, POSITIVE avec réserve

Objet : Railway accepte-t-il `ghcr.io/railwayapp-templates/postgres-ssl@sha256:<empreinte confirmée>`, et affiche-t-il
l'empreinte exécutée ? Autorisations : §10 du rapport `RAILWAY_CLOTURE_ANALYSE_LOCALE.md`.

**V1 RATIFIÉE par le propriétaire le 2026-12-08 à 17:59 (Europe/Rome)** (`docs/GUIDE_RAILWAY.md` §12.1.1). Texte ratifié :
« Un essai jetable sera réalisé avant la création de la cible, sous autorisation spécifique, sur le compte existant et
sous le forfait Hobby. Il a lieu dans un projet neuf, distinct de `cooperative-essence`, `timenative-backend` et
`reliable-vitality`, qui ne sont ni modifiés ni supprimés. Aucun essai n'est actuellement autorisé. » Rang : **avant la
création de la cible**. D2, D, C et D11 restent des choix de principe non ratifiés.

**Forme de l'objet** (remplace la forme « sans volume » ; `wrapper.sh` sort en erreur, sous Railway, si le volume n'est
pas monté sur `/var/lib/postgresql/data` : V1 sans volume ne peut pas démarrer, ÉTABLI par lecture du code, révision
`09ff77dca25f9af407827b9f27c7de9c5c660790`, lignes 12 à 16) :
- image `ghcr.io/railwayapp-templates/postgres-ssl@sha256:<empreinte confirmée>`, un seul service, créé dans
  l'interface ; seules références admises : l'index ou le manifeste `linux/amd64` ratifiés (`docs/GUIDE_RAILWAY.md`
  §11.9.5) ;
- un volume monté sur `/var/lib/postgresql/data` ;
- deux variables factices non secrètes : `PGDATA=/var/lib/postgresql/data/pgdata` (DÉDUIT de `wrapper.sh` : `PGDATA`
  doit commencer par `/var/lib/postgresql/data`, ÉTABLI, lignes 29 à 33 ; sous-dossier attendu, commentaire ligne 1857)
  et `POSTGRES_PASSWORD` (requis, DÉDUIT : exigence du `docker-entrypoint.sh` de l'image de base `postgres:17-trixie`,
  non lu) ;
- région `europe-west4-drams3a` (EU West Metal, Amsterdam) ;
- sans IaC, sans `link`, `plan` ni `apply` ;
- **un déploiement jetable a lieu**, le temps des relevés.

**Relevés :**
1. acceptation ou refus de la référence par empreinte ;
2. empreinte affichée ou exécutée ;
3. état du mécanisme de mise à jour d'image sur ce service (proposé ou non, actif ou non) ;
4. chaîne de région affichée par Railway.

**Paramètres fixés avec la ratification :** plafond **1 USD** ; durée **24 heures au plus** entre la création du projet
et son retrait ; voie : **forfait Hobby existant**, sans souscription nouvelle (la souscription à Pro n'est pas un
préalable de V1). Coût estimé : de l'ordre d'un centime par heure pour une empreinte **supposée** de 0,5 Go de RAM et
0,1 vCPU (DÉDUIT ; consommation réelle NON ÉTABLIE ; §6).

**Règle d'interprétation :** un échec de démarrage dû au volume, à `PGDATA` ou à `POSTGRES_PASSWORD` **n'est pas** un
refus de la référence par empreinte. Refus de la référence ou absence d'affichage de l'empreinte : STOP, retour au
propriétaire.

**Périmètre :** les trois projets existants du compte, `cooperative-essence`, `timenative-backend` et
`reliable-vitality`, sont **hors périmètre** : ni modifiés ni supprimés. Le retrait vise le **seul projet jetable,
désigné par son nom exact**.

**Ce que la ratification n'autorise pas :** aucun essai ; ni lecture GHCR, ni création de projet, de service ou de
volume, ni déploiement, ni retrait, ni dépense. Elle ne préjuge pas du résultat et ne lève pas le STOP de provenance de
R1.7. Chaque opération reste soumise à son autorisation spécifique.

### Résultat du 2026-12-08

Source : procès-verbal `RAILWAY_V1_PROCES_VERBAL.md` (hors dépôt, rapports du propriétaire), rédigé par l'assistant
d'après les captures d'écran et les sorties de terminal transmises par le propriétaire ; l'assistant n'a eu accès ni au
compte ni à aucun identifiant. En cas de divergence, le procès-verbal fait foi. La forme ratifiée et les paramètres
ci-dessus sont inchangés.

**Statut : V1 EXÉCUTÉE le 2026-12-08 par le propriétaire. Résultat : POSITIF, avec une réserve.**

- Railway accepte une image référencée par empreinte (`image@sha256:…`), la conserve entière, la tire et la démarre.
- **Réserve :** Railway n'affiche pas l'empreinte complète de l'image exécutée. L'écran du déploiement montre
  `sha:5e806`, cinq caractères qui reprennent le début de la référence saisie (index), et non le manifeste
  `linux/amd64` exécuté.
- La condition de R1.7 visée par l'essai est levée pour cette image, sous cette réserve. La référence reste candidate
  jusqu'à la lecture GHCR qui précédera la création de PostgreSQL de la cible (A25).
- Le projet jetable a été supprimé le même jour. Les trois projets existants n'ont pas été touchés.

**Ce que ce résultat n'autorise pas :** rien. Ni création de la cible, ni souscription, ni dépense, ni commande Railway.
D2, D, C et D11 ne sont pas ratifiées.

**Autorisations exercées le 2026-12-08, closes :** A5 (lecture GHCR, accordée à 18:11, exécutée par le propriétaire à
17:15:42 UTC ; la session de l'assistant ne joignait pas `ghcr.io`), A6 (projet jetable et service), A6b (volume de V1),
A7 (déploiement jetable), A8 (retrait du projet jetable).

**Lecture GHCR (A5), 2026-12-08, 17:15:42 UTC** : métadonnées seulement, aucune couche téléchargée. Index
`sha256:5e806d28c18198f933d25e79989470a47a938f465bf0634e030b416961b3463e`, manifeste `linux/amd64`
`sha256:577cdc1eaefeaed71abe813ed915c153402175f6d465987cba309c44a4ba6d46`, configuration
`sha256:5c27255094a1812556a2f75e47c452644df49a02ce555adb2a3de994467b6577` : identiques aux valeurs ratifiées,
CONSTATÉ (registre, métadonnées). Étiquette `:17` : `sha256:bee74db0abfcebc4aba92eb6891ddbf2a6e576108110a27ffb769b84fefea8b0`,
différente de l'index ratifié, CONSTATÉ.

**Relevés :**
1. **Acceptation de la référence par empreinte : OUI**, CONSTATÉ (écran). Référence
   `ghcr.io/railwayapp-templates/postgres-ssl@sha256:5e806d28c18198f933d25e79989470a47a938f465bf0634e030b416961b3463e`
   acceptée à la saisie, conservée entière dans la revue des changements, déployée avec succès (déploiement
   `ff29d939`, 18:46, « Deployment successful »).
2. **Empreinte affichée : PARTIELLE**, CONSTATÉ. Détails du déploiement : « Deployed via Docker Image »,
   `ghcr.io/railwayapp-templates/postgres-ssl`, `ghcr.io sha:5e806` ; abrégée, reprend la référence saisie (index).
   Empreinte complète : NON AFFICHÉE ; au survol : non relevée.
   - **2 bis. Image exécutée (journaux)**, CONSTATÉ : `starting PostgreSQL 17.11 (Debian 17.11-1.pgdg13+2) on
     x86_64-pc-linux-gnu`, concordant avec la configuration relevée au guide pour cette image
     (`PG_VERSION=17.11-1.pgdg13+2`, amd64).
3. **Mises à jour d'image : proposées, désactivées**, CONSTATÉ. Trois options : « Confirmed security vulnerabilities
   only » (recommandée par Railway), « Update to the latest tag », « Turn off auto updates » (cochée sur ce service).
   Défaut selon le type de référence : NON ÉTABLI.
4. **Région affichée**, CONSTATÉ : `europe-west4-drams3a` aux détails du déploiement ; « EU West (Amsterdam,
   Netherlands) » aux réglages.

**Autres constats (CONSTATÉ, dans le projet jetable) :** volume sur `/var/lib/postgresql/data`,
`PGDATA=/var/lib/postgresql/data/pgdata` et `POSTGRES_PASSWORD` suffisent au démarrage de cette image sur Railway
(CONSTATÉ par l'exécution ; était DÉDUIT du code) ; politique de redémarrage par défaut « on failure », 10 tentatives ;
variables de volume injectées une fois le volume attaché (`RAILWAY_VOLUME_ID`, `RAILWAY_VOLUME_NAME`,
`RAILWAY_VOLUME_MOUNT_PATH`) ; suppression d'un projet annulable pendant 48 heures (message de Railway, §6.1).
Durée : environ 35 minutes entre la création du projet et sa suppression (CONSTATÉ ; limite ratifiée : 24 heures).
Coût : NON RELEVÉ, estimé inférieur à un centime (DÉDUIT ; plafond ratifié : 1 USD).

**Écarts :**
1. Un projet vide `truthful-fascination` est apparu sur le compte pendant l'essai, hors de A6 ; non modifié, non
   supprimé ; décision du propriétaire en attente.
2. A5 exécutée par le propriétaire et non par l'assistant, faute d'accès réseau.
3. Empreinte complète au survol de `sha:5e806` : question posée, sans réponse.
4. Noms attribués par Railway (environnement `production`, service `modest-determination`) : sans conséquence sur
   l'essai.

**Points non établis :**

| Point | État |
|---|---|
| Arrêt de la facturation du projet supprimé | NON CONTRÔLÉ au 2026-12-15 (page « Usage ») |
| Facturation et sort du service et du volume pendant les 48 heures d'annulation possible | NON ÉTABLI |
| Origine de `FATAL: role "root" does not exist` (une occurrence au démarrage) | NON ÉTABLI |
| Présence de `RAILWAY_ENVIRONMENT` à l'exécution (l'écran liste `RAILWAY_ENVIRONMENT_NAME`) | NON ÉTABLI ; le contrôle de volume de `wrapper.sh` en dépend |
| Empreinte complète du manifeste exécuté, côté Railway | NON AFFICHÉE |
| Défaut des mises à jour d'image selon le type de référence | NON ÉTABLI |

**Décision ouverte du propriétaire :** méthode du contrôle de provenance de R1.7 face à un affichage abrégé de
l'empreinte (`docs/RECEPTION_RAILWAY.md`, R1.7, note du 2026-12-15 ; critères inchangés).
