import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { VIRResolutionPanel } from '../../src/components/VIRResolutionPanel'
import { fr } from '../../src/textes/fr'

// BF-05: CPL's resolution status (as PI returns it after POST /cases) is shown with its French label, never
// as a raw code, never merged into "Resolved"; a partial identity is not an established one; FAILED names no
// cause; an unknown code stays as given.
describe('VIRResolutionPanel status', () => {
  const cases: [string, string][] = [
    // BF-15 (Q-E07): RESOLVED, while this response does not say whether the data were simulated.
    ['RESOLVED', "Résultat d'identification disponible"],
    ['PARTIALLY_RESOLVED', 'Identification provisoire'],
    ['AMBIGUOUS', 'Plusieurs véhicules possibles : une précision est nécessaire'],
    ['UNRESOLVED', 'Informations insuffisantes pour identifier le véhicule'],
    ['CONTRADICTORY', 'Informations contradictoires entre les sources'],
    ['FAILED', 'Identification non effectuée'],
  ]

  it.each(cases)('%s is shown as « %s »', (code, label) => {
    render(<VIRResolutionPanel result={{ outcome: 'SUCCESS', case_id: 'case-1', vir_resolution_status: code }} />)
    expect(screen.getByText(`Résultat : ${label}`)).toBeInTheDocument()
    expect(screen.queryByText(new RegExp(`\\b${code}\\b`))).toBeNull()
    expect(screen.queryByText(/Resolved/)).toBeNull()
  })

  it('never claims a verified identification: the origin of the data is not given by this response', () => {
    render(<VIRResolutionPanel result={{ outcome: 'SUCCESS', case_id: 'case-1', vir_resolution_status: 'RESOLVED' }} />)
    expect(screen.getByText(fr.identification.resultatOrigineNonIndiquee)).toBeInTheDocument()
    expect(screen.queryByText(/vérifié/i)).toBeNull()
  })

  it('BF-15: RESOLVED is never shown as « Véhicule identifié » here, and keeps the cautious mention', () => {
    render(<VIRResolutionPanel result={{ outcome: 'SUCCESS', case_id: 'case-1', vir_resolution_status: 'RESOLVED' }} />)
    expect(screen.getByText(`Résultat : ${fr.identification.resultatDisponible}`)).toBeInTheDocument()
    expect(screen.queryByText(/Véhicule identifié/)).toBeNull()
    expect(screen.getByText(fr.identification.resultatOrigineNonIndiquee)).toBeInTheDocument()
  })

  it('shows an unknown code as given', () => {
    render(<VIRResolutionPanel result={{ outcome: 'SUCCESS', case_id: 'case-1', vir_resolution_status: 'SOMETHING_NEW' }} />)
    expect(screen.getByText('Résultat : SOMETHING_NEW')).toBeInTheDocument()
  })
})

// BF-02: after VIR_TECHNICAL_FAILURE the raw technical detail is not shown, and no cause is asserted.
describe('VIRResolutionPanel after VIR_TECHNICAL_FAILURE', () => {
  it('shows the neutral message, not the detail', () => {
    render(
      <VIRResolutionPanel
        result={{ outcome: 'VIR_TECHNICAL_FAILURE', case_id: 'case-1', detail: 'VIR technical failure: raw internal detail' }}
      />,
    )
    expect(screen.getByRole('status')).toHaveTextContent(fr.identification.echec)
    expect(screen.queryByText(/raw internal detail/)).toBeNull()
    expect(screen.queryByText(/Résultat :/)).toBeNull()
    expect(screen.queryByText(/indisponible|insuffisantes/i)).toBeNull()
  })
})

// R1: HR-2 in its replacement wording; PI's variable `detail` only in the folded technical detail, never lost.
describe('VIRResolutionPanel complement (R1)', () => {
  it('shows HR-2 in the wording ratified by the owner', () => {
    render(<VIRResolutionPanel result={{ outcome: 'SUCCESS', case_id: 'case-1', vir_resolution_status: 'UNRESOLVED' }} />)
    expect(
      screen.getByText(
        "Cet écran ne précise pas l'origine du résultat (données réelles, données simulées ou aucune source consultée). Le détail disponible figure sur la page du dossier.",
      ),
    ).toBeInTheDocument()
    expect(screen.queryByText(/les données consultées sont réelles ou simulées/)).toBeNull()
  })

  it('keeps PI’s technical detail, only in the folded « Détails techniques »', () => {
    const detail = 'replay: returned existing linked state, no new registration performed'
    const { container } = render(
      <VIRResolutionPanel result={{ outcome: 'SUCCESS', case_id: 'case-1', vir_resolution_status: 'RESOLVED', detail }} />,
    )
    const folded = screen.getByTestId('detail-technique')
    expect(folded.tagName).toBe('DETAILS')
    expect(folded).not.toHaveAttribute('open')
    expect(folded).toHaveTextContent(fr.vehicule.detailsTechniques)
    expect(folded).toHaveTextContent(detail)
    const main = container.cloneNode(true) as HTMLElement
    main.querySelectorAll('details').forEach((d) => d.remove())
    expect(main.textContent).not.toContain(detail)
  })

  it('shows no technical detail block when PI gives none', () => {
    render(<VIRResolutionPanel result={{ outcome: 'SUCCESS', case_id: 'case-1', vir_resolution_status: 'RESOLVED' }} />)
    expect(screen.queryByTestId('detail-technique')).toBeNull()
  })
})
