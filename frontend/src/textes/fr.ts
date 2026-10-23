// frontend/src/textes/fr.ts : textes français des corrections B-F (BF-01 à BF-05) uniquement.
// Usage technique provisoire, sans ratification éditoriale. Chaque texte porte en commentaire son identifiant
// dans le référentiel des textes français V1.1 et son statut dans ce référentiel ; « HORS RÉFÉRENTIEL — non
// ratifiée » signale une formulation descriptive écrite faute de texte du référentiel adapté.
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

export const fr = {
  commun: {
    retourDossiers: 'Retour à mes dossiers', // C-NAV commun.retourDossiers — PROPOSÉ, provisoire
  },
  dossier: {
    titre: 'Votre véhicule', // D-01 dossier.titre — PROPOSÉ, provisoire
  },
  identification: {
    resultatStatut: (libelle: string) => `Résultat : ${libelle}`, // I-19 — PROPOSÉ, provisoire
    // HORS RÉFÉRENTIEL — non ratifiée : la réponse de POST /cases ne porte pas l'indicateur `simulated` (Q-E07).
    resultatOrigineNonIndiquee:
      "Ce résultat n'indique pas si les données consultées sont réelles ou simulées : le détail figure sur la page du dossier.",
    // HORS RÉFÉRENTIEL — non ratifiée : VIR_TECHNICAL_FAILURE regroupe toute erreur de VIR, sans cause certaine
    // (E-05 affirmerait une indisponibilité, E-06 une identification insuffisante).
    echec: "L'identification du véhicule n'a pas abouti, et la cause ne peut pas être précisée ici. Aucun résultat d'identification n'a été enregistré.",
    recommencer: 'Identifier à nouveau ce véhicule', // C-NAV identification.recommencer — À VALIDER, provisoire
    // HORS RÉFÉRENTIEL — non ratifiée : POST /cases avec le même asset_id ouvre un nouveau dossier.
    recommencerExplication:
      'Une nouvelle identification ouvre un nouveau dossier pour ce même véhicule. Ce dossier-ci reste consultable.',
  },
  validation: {
    // HORS RÉFÉRENTIEL — non ratifiée : contrainte de VIR (resolution.py:289-291) ; voir aussi l'aide I-11.
    vinLongueur: 'Le VIN doit comporter 17 caractères.',
  },
  vir: {
    // C-VIR, rapporté aux codes CPL par la correspondance de PI (un code VIR par code CPL, sauf FAILED).
    statutCpl: {
      RESOLVED: 'Véhicule identifié', // C-VIR resolved — À VALIDER, provisoire
      PARTIALLY_RESOLVED: 'Identification provisoire', // C-VIR provisionally_resolved — À VALIDER, provisoire
      AMBIGUOUS: 'Plusieurs véhicules possibles : une précision est nécessaire', // C-VIR ambiguous — À VALIDER, provisoire
      UNRESOLVED: 'Informations insuffisantes pour identifier le véhicule', // C-VIR insufficient_data — À VALIDER, provisoire
      CONTRADICTORY: 'Informations contradictoires entre les sources', // C-VIR contradictory — À VALIDER, provisoire
      // HORS RÉFÉRENTIEL — non ratifiée : FAILED regroupe unsupported_country, provider_unavailable et
      // invalid_identifier ; aucune cause n'est choisie parmi les trois.
      FAILED: 'Identification non effectuée',
    } as Record<CplResolutionStatus, string>,
  },
} as const

// Libellé d'un code CPL ; un code inconnu s'affiche brut, jamais remplacé par un statut rassurant.
export function libelleStatutCpl(code: string): string {
  return (fr.vir.statutCpl as Record<string, string>)[code] ?? code
}
