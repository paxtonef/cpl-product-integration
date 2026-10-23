import { describe, expect, it } from 'vitest'
import { fr } from '../../src/textes/fr'

// Addendum A1, A2, A5: the wordings ratified by the owner, word for word; A3: the wording the owner decided to apply
// (provisional editorially, no legal validation).
describe('Textes de l’addendum (A1, A2, A3, A5)', () => {
  it('A1 — single button of the identification form (provisionally ratified)', () => {
    expect(fr.identification.bouton).toBe("Lancer l'identification")
    expect(fr.identification.boutonEnCours).toBe('Identification en cours…')
  })

  it('A2 — HR-12, case without result', () => {
    expect(fr.vehicule.aucunResultat).toBe("Aucun résultat d'identification n'est disponible pour ce dossier.")
  })

  it('A3 — missing consent (I-08, E-14), one text for both places', () => {
    expect(fr.validation.consentementManquant).toBe(
      'Votre accord est nécessaire avant toute recherche à partir du numéro d’immatriculation ou du VIN.',
    )
  })

  it('A5 — new identification of the vehicle of a case', () => {
    expect(fr.identification.recommencer).toBe('Identifier à nouveau ce véhicule')
  })
})
