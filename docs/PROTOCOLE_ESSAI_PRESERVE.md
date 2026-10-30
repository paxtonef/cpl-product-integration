# Protocole d'essai minimal de `preserve()` (documentaire, NON EXÉCUTÉ)

Rédigé le 2026-10-30 à la demande du propriétaire (décision du 2026-10-30, 11:49, point 6 : `docs/GUIDE_RAILWAY.md`
§12.1.1). **Ce protocole n'autorise rien.** Aucune opération décrite ici n'a été exécutée. Aucune création Railway,
aucun `plan`, aucun `apply`, aucune dépense ne sont autorisés. D14 reste close au niveau décisionnel ; D7 reste
ouverte ; R1.0.9 est inchangé.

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

## 2. Variantes (présentées sans choix)

Le choix appartient au propriétaire. Les opérations numérotées sont au §4.

| | **P1 : cible elle-même** (`cpl-produit-test` / `staging`) | **P2 : projet jetable distinct, fichier minimal** |
|---|---|---|
| Fichier | `.railway/railway.ts` réel, inchangé, au commit relevé | fichier minimal, hors du dépôt, déclarant un service de test, une variable en `preserve()`, un partial nommé, et un nom de projet fixé |
| Prouve | comportement du **fichier réel** sur la **cible réelle** pour (a) et (c) ; (b) et (d) seulement avec les préparations du §4.2 | les mêmes mécanismes, y compris (b), (d) et (e), sans toucher à la cible |
| Ne prouve pas | (e) : sous la CLI, le fichier réel prend le nom du projet lié (`ctx.projectName`) ; pas de différence possible sans autre fichier (DÉDUIT). (d) pour un vrai PostgreSQL, sauf à le créer (conditions du §11.9.5) | **le fichier réel** ; rien sur `cpl-produit`, son volume ni ses six variables ; transposition à la cible à justifier point par point ; (d) pour un PostgreSQL 17 hors IaC, sauf à en créer un |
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
6. **Version de la CLI : 5.42.1 au moins** (`railway --version` ; minimum exigé par le SDK 3.16.0, §11.9.6).
7. **`.railway/` et Git.** `.railway/railway.ts` est suivi par Git, et il doit le rester sans changement. Le **fichier
   de lien** que `railway link` écrit sous `.railway/` ne doit jamais être suivi. Son nom n'est pas documenté, et
   `.railway/` n'est pas ignoré par le dépôt. Donc aucun `git add` global, et aucune copie du contenu de ce fichier
   (identifiants).
8. **Worktree propre et commit relevé** (§11.9.6, préalable 4). `npm ci --ignore-scripts` à la racine, `npm ls railway`
   → `railway@3.16.0`. Pour P2 : mêmes contrôles dans un dossier hors dépôt, avec la même version du SDK.
9. **Aucun `RAILWAY_TOKEN` ni `RAILWAY_API_TOKEN`** dans l'environnement, contrôlé sans afficher de valeur :
   `test -z "${RAILWAY_TOKEN:-}${RAILWAY_API_TOKEN:-}" && echo absents`.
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
| E4 | `git status --short --ignored -- .railway` | fichier nouveau : nom seulement, jamais son contenu |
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
| Fichier de lien ajouté à Git (`.railway/` non ignoré) | moyen | ajout par chemin uniquement ; E4 ; aucun commit pendant l'essai |
| Mauvais projet ou environnement lié | moyen | relire le nom affiché par le `plan` (R1.0.2) avant toute lecture du reste |
| Cible modifiée pour l'essai (P1), ce qui fausse un futur premier `plan` | moyen | préparations autorisées une à une ; état consigné au procès-verbal ; retrait autorisé à part |
| Conclusion tirée d'une absence de ligne | moyen | limite du §1 ; résultat consigné comme « non affiché » |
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

## 7. Résultats attendus (hypothèses, sans décision)

Toutes les hypothèses sont **DÉDUIT** : aucune n'est un fait, et d'autres résultats restent possibles. Les implications
sont des éléments à soumettre au propriétaire. Aucune ne modifie R1.0.9, le §11.9.4 ni D7.

| Comportement | Hypothèse (DÉDUIT) | Ce que cela impliquerait |
|---|---|---|
| (a) | Ha1 : le `plan` échoue (variable à préserver introuvable) | la lecture stricte de R1.0.9 (variables déjà présentes) resterait nécessaire ; élément pour D7 : le service et ses variables existeraient avant le premier `apply` |
| (a) | Ha2 : le `plan` annonce la création d'une variable vide | R1.0.9 : ÉCHEC (« ni créée vide ») ; le §11.9.4, point 2, serait établi dans ce sens ; D7 : même élément que Ha1 |
| (a) | Ha3 : le `plan` n'affiche aucune ligne pour ces variables | sort non établi par le `plan` ; §11.9.4, point 2, reste ouvert ; R1.0.9 inchangé ; la suite relève du propriétaire |
| (b) | Hb1 : ligne de suppression, marquée destructive | STOP ; §11.9.4, point 1, serait établi ; confirme la prudence de R1.0.9 et l'interdiction d'`apply` sous `CPL_MAINTENANCE=1` |
| (b) | Hb2 : aucune ligne | suggère que la variable est ignorée, sans le prouver (§1) ; §11.9.4 reste prudent ; R1.0.9 inchangé |
| (b) | Hb3 : essai non concluant (changement préparé, §4.2) | point ouvert ; aucun déploiement pour le lever sans décision |
| (c) | Hc1 : le `plan` s'exécute et annonce la création de `service.cpl-produit` et `volume.cpl-produit-data` | conforme à R1.0.5 ; ne dit rien seul de (a) ; élément pour D7 |
| (c) | Hc2 : le `plan` échoue | l'ordre « `apply` d'abord » ne serait pas praticable en l'état ; élément pour D7 |
| (d) | Hd1 : aucune ligne sur la ressource non possédée | conforme à R1.0.13 pour ce qui est affiché ; compatibilité du partial : indice, pas preuve |
| (d) | Hd2 : ligne d'information, sans changement | à examiner au regard de R1.0.13 (« aucune ligne ») : STOP et retour au propriétaire |
| (d) | Hd3 : ligne de modification, suppression ou adoption | STOP ; R1.0.13 et §11.9.5 à réexaminer par le propriétaire |
| (e) | He1 : aucune ligne | suggère que le nom est ignoré, sans le prouver ; §11.9.2 reste prudent |
| (e) | He2 : renommage proposé | STOP ; effet établi pour un fichier minimal ; le repli de `.railway/railway.ts` reste sans effet sous la CLI (DÉDUIT) |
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
9. CLI plus ancienne que 5.42.1, ou aide de la CLI différente des formes indiquées ;
10. toute demande de confirmation, ou toute proposition d'`apply`, de `pull` ou de `migrate` ;
11. tout fichier nouveau sous `.railway/` suivi par Git, ou toute modification de `.railway/railway.ts`.

Un STOP n'est pas levé par l'assistant ni par l'exécutant : le propriétaire décide de la suite.

## 9. Autorisations

**Aucune n'est accordée. Le protocole n'autorise rien.** Sa rédaction ne vaut ni autorisation de créer la cible, ni
autorisation D6, ni autorisation D8, ni lecture GHCR, ni dépense, ni installation de la CLI, ni connexion. Chaque
autorisation reste indépendante, écrite et datée. Le choix entre P1, P2 ou une autre voie n'est pas fait. D7 reste
ouverte, R1.0.9 est inchangé, et les décisions déjà ratifiées ne sont pas modifiées.
