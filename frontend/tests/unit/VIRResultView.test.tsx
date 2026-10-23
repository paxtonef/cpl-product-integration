import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { apiClient } from '../../src/api/client'
import { ApiError } from '../../src/api/errors'
import type { VIRResolutionView } from '../../src/api/types'
import { VIRResultView } from '../../src/components/VIRResultView'
import { fr } from '../../src/textes/fr'

// What the driver reads without opening any folded detail (<details> content left out).
function mainText(element: HTMLElement): string {
  const copy = element.cloneNode(true) as HTMLElement
  copy.querySelectorAll('details').forEach((d) => d.remove())
  return copy.textContent ?? ''
}

function view(overrides: Partial<VIRResolutionView> = {}): VIRResolutionView {
  const confirmable = (field_path: string, extra: Record<string, unknown> = {}) => ({
    field_path, value: null, status: null, status_label: null, proposals: [], confirmation: null,
    choices: null, input_type: 'text', ...extra,
  })
  return {
    case_id: 'case-1',
    vir_execution_id: 'exec-1',
    resolution_status: 'provisionally_resolved',
    confidence: { score: 0.74, level: 'medium' },
    simulated: true,
    registration_country: 'FR',
    exact_factory_configuration_known: false,
    exact_factory_configuration_reasons: ['missing:version'],
    fields: [
      { field_path: 'manufacturer', value: 'MARQUE-FICTIVE', status: 'provider_not_established',
        status_label: 'fourni par une source, non établi', consulted_without_value: [], divergent: [],
        sources: [{ source_id: 'provider-vincario-vin', method: 'provider', role: 'concordant', reliability: 'medium', simulated: true, partial: false, user_declared: false }] },
      { field_path: 'model_year', value: 2019, status: 'provider_not_established', status_label: 'fourni par une source, non établi',
        consulted_without_value: [], divergent: [{ source_id: 'driver_confirmation', value: 2020, method: 'user_confirmation' }],
        sources: [{ source_id: 'provider-vincario-vin', method: 'provider', role: 'concordant', reliability: 'medium', simulated: true, partial: false, user_declared: false }] },
    ],
    unknown_fields: ['generation', 'engine.engine_code'],
    user_declared_fields: [],
    user_confirmed_fields: [],
    contradictions: [{ field_path: 'model_year', severity: 'high', values: [{ source_id: 'driver_confirmation', value: 2020 }, { source_id: 'provider-vincario-vin', value: 2019 }] }],
    alternative_candidates: [],
    excluded_candidates: [{ field_path: 'engine.power_kw', reason: 'declared_value_mismatch', reason_label: 'Puissance différente',
      declared_value: 81, candidate_value: 66, source_ids: ['provider-vincario-vin'], declaration_verified: false }],
    descriptive_info: [{ source_id: 'provider-fr-regcheck', provider_field: 'libVersion', label: 'Description de version fournie', value: 'VERSION-FICTIVE', unit: null, simulated: true }],
    limitations: ['Résultat fictif.'],
    clarification_questions: [],
    confirmations: [
      confirmable('fuel.primary_type', { choices: ['petrol', 'diesel'] }),
      confirmable('transmission.type'), confirmable('generation'), confirmable('engine.engine_code'),
      confirmable('transmission.gears', { input_type: 'number' }),
      confirmable('drivetrain', { choices: ['front_wheel_drive', 'rear_wheel_drive'] }),
      confirmable('model_year', { value: 2019, status: 'provider_not_established', status_label: 'fourni par une source, non établi',
        proposals: [{ value: 2019, sources: ['provider-vincario-vin'] }], confirmation: { value: 2020, applied: false }, input_type: 'number' }),
    ],
    confirmations_locked: false,
    ...overrides,
  }
}

describe('VIRResultView', () => {
  beforeEach(() => {
    vi.spyOn(apiClient, 'getCaseVIR').mockResolvedValue(view())
    vi.spyOn(apiClient, 'confirmVIRField').mockResolvedValue({ outcome: 'SUCCESS' })
    vi.spyOn(apiClient, 'correctVIRField').mockResolvedValue({ outcome: 'SUCCESS' })
    vi.spyOn(apiClient, 'withdrawVIRField').mockResolvedValue({ outcome: 'SUCCESS' })
  })
  afterEach(() => vi.restoreAllMocks())

  it('shows provenance, unknowns, contradictions, divergent values and set-aside candidates', async () => {
    render(<VIRResultView caseId="case-1" />)
    const fields = await screen.findByRole('table', { name: 'Identified characteristics' })
    const row = within(fields).getByRole('row', { name: /manufacturer/i })
    expect(row).toHaveTextContent('MARQUE-FICTIVE')
    expect(row).toHaveTextContent('fourni par une source, non établi')
    expect(row).toHaveTextContent('fournisseur, simulé')
    expect(within(fields).getByRole('row', { name: /model year/i })).toHaveTextContent('Other value: 2020 (confirmé par vous)')
    expect(screen.getByRole('region', { name: 'Unknown' })).toHaveTextContent('Generation')
    expect(screen.getByRole('region', { name: 'Contradictions' })).toHaveTextContent('2020')
    expect(screen.getByRole('region', { name: 'Candidates set aside' })).toHaveTextContent('Puissance différente')
    expect(screen.getByText(/simulated or test data/i)).toBeInTheDocument()
  })

  it('keeps the providers’ descriptive information apart from the identity', async () => {
    render(<VIRResultView caseId="case-1" />)
    const descriptive = await screen.findByRole('region', { name: 'Information supplied by the providers' })
    expect(descriptive).toHaveTextContent('Description de version fournie: VERSION-FICTIVE')
    expect(within(screen.getByRole('table', { name: 'Identified characteristics' })).queryByText('VERSION-FICTIVE')).toBeNull()
  })

  it('refreshes by reading the stored result again, never by a new lookup', async () => {
    render(<VIRResultView caseId="case-1" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Refresh' }))
    await waitFor(() => expect(apiClient.getCaseVIR).toHaveBeenCalledTimes(2))
    expect(apiClient.confirmVIRField).not.toHaveBeenCalled()
  })

  it('offers the seven fields, nothing preselected, and confirms an explicit value', async () => {
    render(<VIRResultView caseId="case-1" />)
    const panel = await screen.findByRole('region', { name: 'Confirm what you know' })
    // The seven fieldsets (a folded detail of source identifiers is a group too, not a field).
    expect(within(panel).getAllByRole('group').filter((g) => g.tagName === 'FIELDSET')).toHaveLength(7)
    const drivetrain = within(panel).getByRole('group', { name: 'Driven wheels' })
    const select = within(drivetrain).getByLabelText('Your value for Driven wheels') as HTMLSelectElement
    expect(select.value).toBe('')
    fireEvent.change(select, { target: { value: 'front_wheel_drive' } })
    fireEvent.click(within(drivetrain).getByRole('button', { name: 'Confirm' }))
    await waitFor(() => expect(apiClient.confirmVIRField).toHaveBeenCalledWith('case-1', 'drivetrain', 'front_wheel_drive'))
    await waitFor(() => expect(apiClient.getCaseVIR).toHaveBeenCalledTimes(2))
  })

  it('corrects or withdraws an existing confirmation and says when it was not applied', async () => {
    render(<VIRResultView caseId="case-1" />)
    const modelYear = await screen.findByRole('group', { name: 'Model year' })
    expect(modelYear).toHaveTextContent('Your confirmation: 2020 (kept apart, not applied')
    fireEvent.change(within(modelYear).getByLabelText('Your value for Model year'), { target: { value: '2019' } })
    fireEvent.click(within(modelYear).getByRole('button', { name: 'Correct' }))
    await waitFor(() => expect(apiClient.correctVIRField).toHaveBeenCalledWith('case-1', 'model_year', 2019))
    fireEvent.click(within(await screen.findByRole('group', { name: 'Model year' })).getByRole('button', { name: 'Withdraw' }))
    await waitFor(() => expect(apiClient.withdrawVIRField).toHaveBeenCalledWith('case-1', 'model_year'))
  })

  it('shows a refused value and offers no change once a diagnostic has started', async () => {
    vi.mocked(apiClient.confirmVIRField).mockRejectedValueOnce(new ApiError('VIR_INPUT_REFUSED', 'VIR did not accept this value', 422))
    render(<VIRResultView caseId="case-1" />)
    const gears = await screen.findByRole('group', { name: 'Number of gears' })
    fireEvent.change(within(gears).getByLabelText('Your value for Number of gears'), { target: { value: '40' } })
    fireEvent.click(within(gears).getByRole('button', { name: 'Confirm' }))
    expect(await within(gears).findByRole('alert')).toHaveTextContent(/not accepted/i)

    vi.mocked(apiClient.getCaseVIR).mockResolvedValue(view({ confirmations_locked: true }))
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
    await waitFor(() => expect(screen.queryAllByRole('button', { name: 'Confirm' })).toHaveLength(0))
    expect(screen.getByText(/diagnostic has started/i)).toBeInTheDocument()
  })

  // BF-09 (D-F06): a level in the main view, never the numeric score; the score stays in the folded detail.
  it('shows the identification and its confidence level without a numeric score in the main view', async () => {
    render(<VIRResultView caseId="case-1" />)
    const section = await screen.findByRole('region', { name: 'Vehicle identity details' })
    expect(section).toHaveTextContent('Identification : Identification provisoire — niveau de confiance : moyen')
    expect(mainText(section)).not.toContain('0.74')
    expect(mainText(section)).not.toContain('provisionally_resolved')
    const details = screen.getByTestId('vir-score-details')
    expect(details).toHaveTextContent('Score de confiance : 0,74')
    expect(within(details).getByText(fr.vehicule.detailsTechniques)).toBeVisible()
    expect(details).not.toHaveAttribute('open')
  })

  it('presents « confirmed » as a level of confidence, never as a certainty', async () => {
    vi.mocked(apiClient.getCaseVIR).mockResolvedValue(view({ resolution_status: 'resolved', confidence: { score: 0.97, level: 'confirmed' } }))
    render(<VIRResultView caseId="case-1" />)
    const section = await screen.findByRole('region', { name: 'Vehicle identity details' })
    expect(section).toHaveTextContent('niveau de confiance : confirmé')
    expect(mainText(section)).not.toMatch(/certain/i)
    expect(mainText(section)).not.toContain('0.97')
  })

  it('shows an unknown status or level code as given, never as a reassuring label', async () => {
    vi.mocked(apiClient.getCaseVIR).mockResolvedValue(view({ resolution_status: 'new_code', confidence: { score: 0.5, level: 'new_level' } }))
    render(<VIRResultView caseId="case-1" />)
    expect(await screen.findByRole('region', { name: 'Vehicle identity details' })).toHaveTextContent(
      'Identification : new_code — niveau de confiance : new_level')
  })

  // BF-12 (D-F10): the method first; technical source identifiers only in a folded detail; « simulé » kept beside it.
  it('shows the method and « simulé » first, and the source identifiers only in the detail', async () => {
    render(<VIRResultView caseId="case-1" />)
    const section = await screen.findByRole('region', { name: 'Vehicle identity details' })
    for (const id of ['provider-vincario-vin', 'driver_confirmation', 'provider-fr-regcheck']) {
      expect(mainText(section)).not.toContain(id)
      expect(section).toHaveTextContent(id)
    }
    const row = within(screen.getByRole('table', { name: 'Identified characteristics' })).getByRole('row', { name: /manufacturer/i })
    expect(mainText(row)).toContain('fournisseur, simulé')
    const ids = within(row).getByTestId('source-ids')
    expect(ids).toHaveTextContent('Identifiants des sources : provider-vincario-vin')
    expect(ids).not.toHaveAttribute('open')
    expect(mainText(screen.getByRole('region', { name: 'Contradictions' }))).toContain('2020 (confirmé par vous) / 2019 (fournisseur)')
    expect(mainText(screen.getByRole('region', { name: 'Candidates set aside' }))).toContain(
      'votre valeur 81 (non vérifiée) ; valeur du véhicule écarté 66 (fournisseur)')
    // No method is given for this identifier anywhere in the result: none is invented.
    expect(mainText(screen.getByRole('region', { name: 'Information supplied by the providers' }))).toContain(
      'VERSION-FICTIVE (méthode non indiquée, simulé)')
    expect(mainText(screen.getByRole('group', { name: 'Model year' }))).toContain('Proposé par les sources : 2019 (fournisseur)')
  })

  it('keeps « simulé » visible beside the method even without the simulated note', async () => {
    vi.mocked(apiClient.getCaseVIR).mockResolvedValue(view({ simulated: false }))
    render(<VIRResultView caseId="case-1" />)
    const row = within(await screen.findByRole('table', { name: 'Identified characteristics' })).getByRole('row', { name: /manufacturer/i })
    expect(mainText(row)).toContain('fournisseur, simulé')
  })

  // R1: a case without any VIR result stays readable, in French; any other error keeps its own message.
  it('says, in French, that no identification result is available when PI has none for the case', async () => {
    vi.mocked(apiClient.getCaseVIR).mockRejectedValue(new ApiError('NOT_FOUND', 'no VIR resolution found for case', 404))
    render(<VIRResultView caseId="case-1" />)
    expect(await screen.findByText(fr.vehicule.aucunResultat)).toHaveAttribute('role', 'status')
    expect(screen.queryByText('This item could not be found.')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('keeps the other errors as they were (result no longer kept)', async () => {
    vi.mocked(apiClient.getCaseVIR).mockRejectedValue(new ApiError('VIR_RESULT_NOT_KEPT', 'x', 410))
    render(<VIRResultView caseId="case-1" />)
    expect(await screen.findByRole('alert')).toHaveTextContent(/no longer kept/)
    expect(screen.queryByText(fr.vehicule.aucunResultat)).toBeNull()
  })

  // R1: French decimal separator, the value neither rounded nor changed, and never in the main view.
  it.each([
    [0.92, '0,92'],
    [0.123456789, '0,123456789'],
    [1, '1'],
    [0, '0'],
  ])('shows the score %s as « %s », only in the folded detail', async (score, shown) => {
    vi.mocked(apiClient.getCaseVIR).mockResolvedValue(view({ confidence: { score, level: 'high' } }))
    render(<VIRResultView caseId="case-1" />)
    const section = await screen.findByRole('region', { name: 'Vehicle identity details' })
    expect(screen.getByTestId('vir-score-details')).toHaveTextContent(`Score de confiance : ${shown}`)
    expect(mainText(section)).not.toContain('Score de confiance')
    if (!Number.isInteger(score)) expect(mainText(section)).not.toContain(shown)
  })

  // R4: L-2 to L-5 translated by exact match; L-1 kept as VIR gives it; L-6 (HP) kept; anything else unchanged.
  it('translates L-2 and L-3 by exact match, and keeps L-1 and any other limitation as given', async () => {
    const L1 = 'Exact factory configuration cannot be confirmed without VIN.'
    vi.mocked(apiClient.getCaseVIR).mockResolvedValue(view({
      limitations: [
        'Identity is provisional pending additional verification.',
        'Simulated adapter data: not a real vehicle record.',
        L1,
        'Identity is provisional pending additional verification',
        'Résultat fictif.',
      ],
    }))
    render(<VIRResultView caseId="case-1" />)
    const items = within(await screen.findByRole('region', { name: 'Limitations' })).getAllByRole('listitem')
    expect(items.map((li) => li.textContent)).toEqual([
      "L'identité reste provisoire tant qu'une vérification complémentaire n'a pas eu lieu.",
      "Données simulées : il ne s'agit pas de l'enregistrement d'un véhicule réel.",
      L1,
      // No exact match (final full stop missing): shown as given.
      'Identity is provisional pending additional verification',
      'Résultat fictif.',
    ])
  })

  it.each([
    ['high', 'gravité élevée'],
    ['medium', 'gravité moyenne'],
    ['low', 'gravité faible'],
    ['critical', 'critical'],
  ])('shows the contradiction severity %s as « %s » (L-4)', async (severity, shown) => {
    vi.mocked(apiClient.getCaseVIR).mockResolvedValue(view({
      contradictions: [{ field_path: 'model_year', severity, values: [{ source_id: 'provider-vincario-vin', value: 2019 }] }],
    }))
    render(<VIRResultView caseId="case-1" />)
    expect(await screen.findByRole('region', { name: 'Contradictions' })).toHaveTextContent(`Model year (${shown}):`)
  })

  it('translates the reason code only when VIR gives no French reason (L-5)', async () => {
    const excluded = view().excluded_candidates[0]
    vi.mocked(apiClient.getCaseVIR).mockResolvedValue(view({
      excluded_candidates: [
        { ...excluded, reason_label: '' },
        { ...excluded, field_path: 'model_year', reason: 'other_code', reason_label: '' },
      ],
    }))
    render(<VIRResultView caseId="case-1" />)
    const region = await screen.findByRole('region', { name: 'Candidates set aside' })
    expect(region).toHaveTextContent('valeur différente de votre déclaration: Power (kW)')
    expect(region).not.toHaveTextContent('declared_value_mismatch')
    expect(region).toHaveTextContent('other_code: Model year')
  })

  it('keeps the unit HP as the provider gives it (L-6)', async () => {
    vi.mocked(apiClient.getCaseVIR).mockResolvedValue(view({
      descriptive_info: [{ source_id: 'provider-fr-regcheck', provider_field: 'puissance', label: 'Puissance annoncée par le fournisseur (HP)', value: '90', unit: 'HP', simulated: false }],
    }))
    render(<VIRResultView caseId="case-1" />)
    expect(await screen.findByRole('region', { name: 'Information supplied by the providers' })).toHaveTextContent('90 HP')
  })
})
