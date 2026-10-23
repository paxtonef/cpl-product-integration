// frontend/src/textes/fr.ts : textes français des corrections B-F (BF-01 à BF-15) et du complément V1 (R1 à R4).
// Chaque texte porte en commentaire son identifiant dans le référentiel des textes français V1.1 et son statut :
// - « RATIFIÉ » : formulation ratifiée par le propriétaire le 23 octobre 2026 (fichier de ratification F, ou
//   complément de ratification V1 pour les décisions R1 à R4) ;
// - « RATIFIÉ PROVISOIREMENT » : formulation retenue par le propriétaire à titre provisoire (R3) ;
// - « PROVISOIRE — non ratifié » : texte du référentiel utilisé à titre technique provisoire (son statut dans le
//   référentiel suit entre parenthèses) ;
// - « HORS RÉFÉRENTIEL » : formulation descriptive écrite faute de texte du référentiel adapté (HR-1 à HR-11 :
//   ratifiées par R1 ; « HORS RÉFÉRENTIEL — PROVISOIRE — À VALIDER » : non ratifiée).
// Libellés de PRÉSENTATION seulement : ils ne changent ni le sens, ni la provenance, ni l'autorité des codes.

// CPL AssetIdentityResolution.resolution_status (CPL app/cpl/models/asset_identity_resolution.py:11), tel que PI
// le renvoie dans CaseVIRResponse.vir_resolution_status (PI vir/status_mapping.py:41-50).
export type CplResolutionStatus =
  | 'RESOLVED'
  | 'PARTIALLY_RESOLVED'
  | 'AMBIGUOUS'
  | 'UNRESOLVED'
  | 'CONTRADICTORY'
  | 'FAILED'

// Codes VIR lus dans GET /cases/{id}/vir (VIR src/vir/domain/enums.py:4-20, 99-103).
export type VirResolutionStatus =
  | 'resolved'
  | 'provisionally_resolved'
  | 'ambiguous'
  | 'insufficient_data'
  | 'contradictory'
  | 'unsupported_country'
  | 'provider_unavailable'
  | 'invalid_identifier'
export type VirConfidence = 'confirmed' | 'high' | 'medium' | 'low' | 'unresolved'
export type VirMethod = 'provider' | 'decode' | 'manual_input' | 'deduction' | 'user_confirmation'

// Format français des dates de dossier (A-07 format.dateHeure — PROVISOIRE — non ratifié (PROPOSÉ)).
const DATE_HEURE = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeStyle: 'short' })

export const fr = {
  global: {
    // D-F01 / G-02 global.titrePage — RATIFIÉ comme titre provisoire (23 octobre 2026) : ni une marque ni un nom
    // approuvé de l'application.
    nomApplication: 'Voyants du tableau de bord',
  },
  commun: {
    retourDossiers: 'Retour à mes dossiers', // C-NAV commun.retourDossiers — PROVISOIRE — non ratifié (PROPOSÉ)
    reessayer: 'Réessayer', // C-NAV commun.reessayer — PROVISOIRE — non ratifié (PROPOSÉ)
  },
  session: {
    terminee: 'Votre session a pris fin. Reconnectez-vous pour continuer.', // C-SES-1 session.terminee — RATIFIÉ (Q-E05)
  },
  // C-RES-1 erreurReseau — RATIFIÉ (Q-E05) : un fetch rejeté, sans réponse du service ; pas une catégorie de PI.
  erreurReseau: 'Connexion au service impossible. Vérifiez votre connexion Internet, puis réessayez.',
  accueil: {
    listeTitre: 'Mes dossiers', // D-F02 / A-01 = A-03 accueil.listeTitre — RATIFIÉ (un seul titre « Mes dossiers »)
    // A-05 accueil.listeVide — PROVISOIRE — non ratifié (PROPOSÉ)
    listeVide: "Aucun dossier pour l'instant. Identifiez un véhicule pour commencer.",
    // A-06 accueil.elementDossier — PROVISOIRE — non ratifié (PROPOSÉ) ; sans état du dossier (D-F05).
    elementDossier: (date: string) => `Dossier du ${date}`,
    dossierSansDate: 'Dossier (date inconnue)', // C-NAV accueil.dossierSansDate — PROVISOIRE — non ratifié (PROPOSÉ)
  },
  dossier: {
    titre: 'Votre véhicule', // D-01 dossier.titre — PROVISOIRE — non ratifié (PROPOSÉ)
  },
  identification: {
    resultatStatut: (libelle: string) => `Résultat : ${libelle}`, // I-19 — PROVISOIRE — non ratifié (PROPOSÉ)
    // Q-E07 — libellé RETENU PROVISOIREMENT par le propriétaire (23 octobre 2026) pour RESOLVED, tant que POST /cases
    // ne dit pas si les données consultées sont réelles ou simulées.
    resultatDisponible: "Résultat d'identification disponible",
    // HR-2 — HORS RÉFÉRENTIEL — RATIFIÉ (R1, formulation de remplacement) : la réponse de POST /cases ne porte pas
    // l'indicateur `simulated` (Q-E07), et aucune source n'a peut-être été consultée.
    resultatOrigineNonIndiquee:
      "Cet écran ne précise pas l'origine du résultat (données réelles, données simulées ou aucune source consultée). Le détail disponible figure sur la page du dossier.",
    // HR-1 — HORS RÉFÉRENTIEL — RATIFIÉ (R1) : VIR_TECHNICAL_FAILURE regroupe toute erreur de VIR, sans cause
    // certaine (E-05 affirmerait une indisponibilité, E-06 une identification insuffisante).
    echec: "L'identification du véhicule n'a pas abouti, et la cause ne peut pas être précisée ici. Aucun résultat d'identification n'a été enregistré.",
    // C-NAV identification.recommencer — RATIFIÉ (R1, confirmé par l'addendum A5 du 23 octobre 2026) pour l'action
    // « Identifier à nouveau ce véhicule ».
    recommencer: 'Identifier à nouveau ce véhicule',
    // HR-3 — HORS RÉFÉRENTIEL — RATIFIÉ (R1) : POST /cases avec le même asset_id ouvre un nouveau dossier.
    recommencerExplication:
      'Une nouvelle identification ouvre un nouveau dossier pour ce même véhicule. Ce dossier-ci reste consultable.',
    // HR-6, HR-7 (Q-E06) — HORS RÉFÉRENTIEL — RATIFIÉ (R1) : choix d'un pays non couvert, puis issue explicite,
    // sans aucune requête d'identification.
    paysAutre: 'Autre pays',
    paysNonCouvert:
      "L'identification du véhicule n'est proposée que pour un véhicule immatriculé en France. Aucune recherche n'a été lancée.",
    // D-F04 — RATIFIÉ PROVISOIREMENT (R3) : case du consentement et sa précision. Statut provisoire ; ni validation
    // juridique définitive, ni durée de conservation approuvée (VIR_RETENTION_DAYS, PI_CONSERVATION_*).
    consentement:
      "J'accepte que le numéro d'immatriculation ou le VIN que je saisis soit utilisé pour rechercher l'identité de mon véhicule. Cette recherche peut faire appel à des sources externes de données sur les véhicules.",
    consentementPrecision: "Aucune recherche n'est lancée sans cet accord. Il est demandé à chaque nouvelle identification.",
    // I-17 identification.bouton / …EnCours — RATIFIÉ À TITRE PROVISOIRE (addendum A1), pour le seul bouton du
    // formulaire d'identification (D-F03) ; révisable avec la traduction complète de l'interface.
    bouton: "Lancer l'identification",
    boutonEnCours: 'Identification en cours…',
  },
  validation: {
    // HR-4 — HORS RÉFÉRENTIEL — RATIFIÉ (R1) : contrainte de VIR (resolution.py:289-291) ; voir aussi l'aide I-11.
    vinLongueur: 'Le VIN doit comporter 17 caractères.',
    // I-08 validation.consentementManquant, doublon E-14 (CONSENT_REQUIRED) — PROVISOIRE sur le plan rédactionnel
    // (A3, décision du propriétaire du 23 octobre 2026) ; sans validation juridique.
    consentementManquant: 'Votre accord est nécessaire avant toute recherche à partir du numéro d’immatriculation ou du VIN.',
  },
  vehicule: {
    // V-13 vehicule.resume — PROVISOIRE — non ratifié (À VALIDER) ; sans le score numérique (D-F06).
    resume: (statut: string, niveau: string) => `Identification : ${statut} — niveau de confiance : ${niveau}`,
    proposeParSources: 'Proposé par les sources :', // V-02 — PROVISOIRE — non ratifié (PROPOSÉ)
    simule: ', simulé', // V-24 vehicule.simule — PROVISOIRE — non ratifié (PROPOSÉ)
    consulteSansValeur: 'Consulté sans résultat :', // V-26 — PROVISOIRE — non ratifié (PROPOSÉ)
    // V-33 vehicule.ecarte — PROVISOIRE — non ratifié (PROPOSÉ)
    ecarte: (votre: string, verifiee: boolean, candidat: string) =>
      `votre valeur ${votre}${verifiee ? '' : ' (non vérifiée)'} ; valeur du véhicule écarté ${candidat}`,
    // HR-8 — HORS RÉFÉRENTIEL — RATIFIÉ (R1) : titre du détail repliable qui garde le score, les identifiants
    // (D-F06, D-F10) et le message technique variable de PI (R1, correction 2).
    detailsTechniques: 'Détails techniques',
    // HR-9 — HORS RÉFÉRENTIEL — RATIFIÉ (R1) (D-F06) ; score au format français (R1, correction 3 : nombreFr).
    score: (score: string) => `Score de confiance : ${score}`,
    // HR-10 — HORS RÉFÉRENTIEL — RATIFIÉ (R1) : identifiants techniques des sources (B-06, D-F10), tels que VIR les
    // donne.
    identifiantsSources: (ids: string) => `Identifiants des sources : ${ids}`,
    // HR-11 — HORS RÉFÉRENTIEL — RATIFIÉ (R1) : source dont le résultat ne donne aucune méthode ; aucun nom n'est
    // inventé.
    methodeNonIndiquee: 'méthode non indiquée',
    // HR-12 — HORS RÉFÉRENTIEL — RATIFIÉ (addendum A2, sans changement de texte) (R1, correction 1) : dossier sans
    // résultat d'identification (GET /cases/{id}/vir répond NOT_FOUND) ; remplace « This item could not be found. »
    // sur la page du dossier.
    aucunResultat: "Aucun résultat d'identification n'est disponible pour ce dossier.",
  },
  // Libellés de présentation de codes VIR : jamais un statut nouveau, jamais un code inconnu rendu rassurant.
  vir: {
    // C-VIR, rapporté aux codes CPL par la correspondance de PI (un code VIR par code CPL, sauf FAILED).
    statutCpl: {
      RESOLVED: 'Véhicule identifié', // C-VIR resolved — PROVISOIRE — non ratifié (À VALIDER)
      PARTIALLY_RESOLVED: 'Identification provisoire', // C-VIR provisionally_resolved — PROVISOIRE — non ratifié (À VALIDER)
      AMBIGUOUS: 'Plusieurs véhicules possibles : une précision est nécessaire', // C-VIR ambiguous — PROVISOIRE — non ratifié (À VALIDER)
      UNRESOLVED: 'Informations insuffisantes pour identifier le véhicule', // C-VIR insufficient_data — PROVISOIRE — non ratifié (À VALIDER)
      CONTRADICTORY: 'Informations contradictoires entre les sources', // C-VIR contradictory — PROVISOIRE — non ratifié (À VALIDER)
      // HR-5 — HORS RÉFÉRENTIEL — RATIFIÉ (R1) : FAILED regroupe unsupported_country, provider_unavailable et
      // invalid_identifier ; aucune cause n'est choisie parmi les trois.
      FAILED: 'Identification non effectuée',
    } as Record<CplResolutionStatus, string>,
    // C-VIR vir.statut — PROVISOIRE — non ratifié (À VALIDER ; les trois derniers : PROVISOIRE).
    statut: {
      resolved: 'Véhicule identifié',
      provisionally_resolved: 'Identification provisoire',
      ambiguous: 'Plusieurs véhicules possibles : une précision est nécessaire',
      insufficient_data: 'Informations insuffisantes pour identifier le véhicule',
      contradictory: 'Informations contradictoires entre les sources',
      unsupported_country: "Pays d'immatriculation non pris en charge",
      provider_unavailable: "Source d'identification indisponible",
      invalid_identifier: "Numéro d'immatriculation ou VIN non valide",
    } as Record<VirResolutionStatus, string>,
    // C-CONF vir.confiance — PROVISOIRE — non ratifié (À VALIDER). « confirmé » est un niveau de VIR, pas une
    // certitude : il n'est affiché que précédé de « niveau de confiance : » (V-13).
    confiance: {
      confirmed: 'confirmé',
      high: 'élevé',
      medium: 'moyen',
      low: 'faible',
      unresolved: 'non établi',
    } as Record<VirConfidence, string>,
    // C-METH vir.methode — PROVISOIRE — non ratifié (À VALIDER).
    methode: {
      provider: 'fournisseur',
      decode: 'décodage du VIN',
      manual_input: 'saisie',
      deduction: 'déduction',
      user_confirmation: 'confirmé par vous',
    } as Record<VirMethod, string>,
    // R4 — traductions de présentation des textes anglais de VIR, par correspondance exacte avec la chaîne
    // d'origine (L-2 à L-5, autorisées par le propriétaire). Une chaîne absente de ces tables reste affichée telle
    // que VIR la donne : L-1 (« Exact factory configuration cannot be confirmed without VIN. ») n'est pas traduite
    // (traduction non autorisée, anomalie connue de VIR) ; L-6 (unité « HP ») est conservée.
    limites: {
      // L-2 (VIR resolution.py:799-800)
      'Identity is provisional pending additional verification.':
        "L'identité reste provisoire tant qu'une vérification complémentaire n'a pas eu lieu.",
      // L-3 (VIR resolution.py:801-802)
      'Simulated adapter data: not a real vehicle record.':
        "Données simulées : il ne s'agit pas de l'enregistrement d'un véhicule réel.",
    } as Record<string, string>,
    // L-4 : gravité d'une contradiction (VIR contradictions.py:149, models.py:153).
    gravite: {
      high: 'gravité élevée',
      medium: 'gravité moyenne',
      low: 'gravité faible',
    } as Record<string, string>,
    // L-5 : motif d'écart d'un candidat, affiché seulement quand VIR ne donne pas de reason_label (VIR models.py:382).
    motifEcart: {
      declared_value_mismatch: 'valeur différente de votre déclaration',
    } as Record<string, string>,
  },
  voyants: {
    // W-02 voyants.explication (V1.1) — PROVISOIRE — non ratifié (À VALIDER) : ni photo, ni images proposées.
    explication:
      "Si une notice du constructeur est disponible pour votre véhicule, vous pourrez comparer le voyant allumé avec ses images, puis lire ce qu'elle indique. C'est vous qui choisissez et confirmez. Sinon, la raison vous sera indiquée.",
    // W-03 voyants.nouveauParcours, variante sans présupposé de notice — PROVISOIRE — non ratifié (PROPOSÉ)
    nouveauParcours: 'Chaque vérification recommence depuis le début.',
    ouvrir: 'Vérifier un voyant', // D-F07 / W-04 voyants.ouvrir — RATIFIÉ (bouton principal)
  },
  resultats: {
    // W-08 resultats.notice, sans l'empreinte (D-F09) — PROVISOIRE — non ratifié (À VALIDER). Titre et édition :
    // texte de la notice, tel quel.
    noticePrefixe: 'Notice : ',
    // W-08 (empreinte), placée dans le détail repliable (D-F09) — PROVISOIRE — non ratifié (À VALIDER)
    empreinte: (sha12: string) => `Empreinte : ${sha12}`,
    selection: 'Votre sélection (pas une reconnaissance automatique) :', // W-09 — PROVISOIRE — non ratifié (À VALIDER)
  },
} as const

// Libellé d'une table fermée ; un code inconnu s'affiche brut, jamais remplacé par un statut rassurant.
export function libelle(table: Record<string, string>, code: string): string {
  // Own keys only: a text from VIR (a limitation) is never matched against an inherited property.
  return Object.prototype.hasOwnProperty.call(table, code) ? table[code] : code
}

// R1 (correction 3) : un nombre au format français. Seul le séparateur décimal change (0.92 → 0,92) : la valeur
// n'est ni arrondie ni modifiée.
export function nombreFr(valeur: number): string {
  return String(valeur).replace('.', ',')
}

export function libelleStatutCpl(code: string): string {
  return libelle(fr.vir.statutCpl, code)
}

// Date d'un dossier en français ; une date absente ou invalide n'est jamais devinée.
export function libelleDossier(createdAt: string | null | undefined): string {
  if (!createdAt) return fr.accueil.dossierSansDate
  const date = new Date(createdAt)
  if (Number.isNaN(date.getTime())) return fr.accueil.dossierSansDate
  return fr.accueil.elementDossier(DATE_HEURE.format(date))
}
