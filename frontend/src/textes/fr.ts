// frontend/src/textes/fr.ts : textes français des corrections B-F (BF-01 à BF-15) uniquement.
// Chaque texte porte en commentaire son identifiant dans le référentiel des textes français V1.1 et son statut :
// - « RATIFIÉ » : formulation ratifiée par le propriétaire le 23 octobre 2026 (fichier de ratification F) ;
// - « PROVISOIRE — non ratifié » : texte du référentiel utilisé à titre technique provisoire (son statut dans le
//   référentiel suit entre parenthèses) ;
// - « HORS RÉFÉRENTIEL » : formulation descriptive écrite faute de texte du référentiel adapté, non ratifiée.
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
    // HORS RÉFÉRENTIEL — non ratifié : la réponse de POST /cases ne porte pas l'indicateur `simulated` (Q-E07).
    resultatOrigineNonIndiquee:
      "Ce résultat n'indique pas si les données consultées sont réelles ou simulées : le détail figure sur la page du dossier.",
    // HORS RÉFÉRENTIEL — non ratifié : VIR_TECHNICAL_FAILURE regroupe toute erreur de VIR, sans cause certaine
    // (E-05 affirmerait une indisponibilité, E-06 une identification insuffisante).
    echec: "L'identification du véhicule n'a pas abouti, et la cause ne peut pas être précisée ici. Aucun résultat d'identification n'a été enregistré.",
    recommencer: 'Identifier à nouveau ce véhicule', // C-NAV identification.recommencer — PROVISOIRE — non ratifié (À VALIDER)
    // HORS RÉFÉRENTIEL — non ratifié : POST /cases avec le même asset_id ouvre un nouveau dossier.
    recommencerExplication:
      'Une nouvelle identification ouvre un nouveau dossier pour ce même véhicule. Ce dossier-ci reste consultable.',
    // Q-E06 — HORS RÉFÉRENTIEL — PROVISOIRE — À VALIDER : choix d'un pays non couvert, puis issue explicite, sans
    // aucune requête d'identification.
    paysAutre: 'Autre pays',
    paysNonCouvert:
      "L'identification du véhicule n'est proposée que pour un véhicule immatriculé en France. Aucune recherche n'a été lancée.",
  },
  validation: {
    // HORS RÉFÉRENTIEL — non ratifié : contrainte de VIR (resolution.py:289-291) ; voir aussi l'aide I-11.
    vinLongueur: 'Le VIN doit comporter 17 caractères.',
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
    // HORS RÉFÉRENTIEL — non ratifié : titre du détail repliable qui garde le score et les identifiants (D-F06, D-F10).
    detailsTechniques: 'Détails techniques',
    score: (score: string) => `Score de confiance : ${score}`, // HORS RÉFÉRENTIEL — non ratifié (D-F06)
    // HORS RÉFÉRENTIEL — non ratifié : identifiants techniques des sources (B-06, D-F10), tels que VIR les donne.
    identifiantsSources: (ids: string) => `Identifiants des sources : ${ids}`,
    // HORS RÉFÉRENTIEL — non ratifié : source dont le résultat ne donne aucune méthode ; aucun nom n'est inventé.
    methodeNonIndiquee: 'méthode non indiquée',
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
      // HORS RÉFÉRENTIEL — non ratifié : FAILED regroupe unsupported_country, provider_unavailable et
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
  return table[code] ?? code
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
