import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { RefusalPanel } from '../../src/components/RefusalPanel'
import { fr, nombreFr } from '../../src/textes/fr'

// R1: the eleven texts outside the reference set, as ratified by the owner (HR-1 and HR-3 to HR-11 in their existing
// wording, HR-2 in its replacement wording).
describe('HR-1 to HR-11 (R1)', () => {
  const textes: [string, string][] = [
    ['HR-1', fr.identification.echec],
    ['HR-2', fr.identification.resultatOrigineNonIndiquee],
    ['HR-3', fr.identification.recommencerExplication],
    ['HR-4', fr.validation.vinLongueur],
    ['HR-5', fr.vir.statutCpl.FAILED],
    ['HR-6', fr.identification.paysAutre],
    ['HR-7', fr.identification.paysNonCouvert],
    ['HR-8', fr.vehicule.detailsTechniques],
    ['HR-9', fr.vehicule.score('{score}')],
    ['HR-10', fr.vehicule.identifiantsSources('{ids}')],
    ['HR-11', fr.vehicule.methodeNonIndiquee],
  ]
  const ratifies: Record<string, string> = {
    'HR-1':
      "L'identification du véhicule n'a pas abouti, et la cause ne peut pas être précisée ici. Aucun résultat d'identification n'a été enregistré.",
    'HR-2':
      "Cet écran ne précise pas l'origine du résultat (données réelles, données simulées ou aucune source consultée). Le détail disponible figure sur la page du dossier.",
    'HR-3': 'Une nouvelle identification ouvre un nouveau dossier pour ce même véhicule. Ce dossier-ci reste consultable.',
    'HR-4': 'Le VIN doit comporter 17 caractères.',
    'HR-5': 'Identification non effectuée',
    'HR-6': 'Autre pays',
    'HR-7':
      "L'identification du véhicule n'est proposée que pour un véhicule immatriculé en France. Aucune recherche n'a été lancée.",
    'HR-8': 'Détails techniques',
    'HR-9': 'Score de confiance : {score}',
    'HR-10': 'Identifiants des sources : {ids}',
    'HR-11': 'méthode non indiquée',
  }

  it.each(textes)('%s is the ratified wording', (id, texte) => {
    expect(texte).toBe(ratifies[id])
  })
})

describe('nombreFr (R1, correction 3)', () => {
  it.each([
    [0.92, '0,92'],
    [0.5, '0,5'],
    [0.987654321, '0,987654321'],
    [1, '1'],
  ])('%s → %s, value unchanged', (valeur, attendu) => {
    expect(nombreFr(valeur)).toBe(attendu)
    expect(Number(nombreFr(valeur).replace(',', '.'))).toBe(valeur)
  })
})

// R1 (correction 2): in the legacy dialogue's refusal too, PI's variable detail only in the folded detail.
describe('RefusalPanel detail (R1)', () => {
  it('keeps the detail in « Détails techniques », not in the main text', () => {
    const { container } = render(
      <MemoryRouter>
        <RefusalPanel detail="handoff refused: raw detail" />
      </MemoryRouter>,
    )
    const folded = screen.getByTestId('detail-technique')
    expect(folded).toHaveTextContent('handoff refused: raw detail')
    expect(folded).not.toHaveAttribute('open')
    const main = container.cloneNode(true) as HTMLElement
    main.querySelectorAll('details').forEach((d) => d.remove())
    expect(main.textContent).not.toContain('raw detail')
  })
})
