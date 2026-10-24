import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const startCaseVIR = vi.fn()
const registerVehicle = vi.fn()
vi.mock('../../src/api/client', () => ({
  apiClient: {
    startCaseVIR: (...args: unknown[]) => startCaseVIR(...args),
    registerVehicle: (...args: unknown[]) => registerVehicle(...args),
  },
}))

import { ApiError, networkError } from '../../src/api/errors'
import { Registration, StartCaseForm } from '../../src/routes/Registration'
import { fr } from '../../src/textes/fr'

const CONSENT = fr.identification.consentement

// VIR V1 requires the registration country chosen by the user, for a VIN as
// for a plate, and never falls back to France. A plate or a VIN is sent only
// with the user's explicit consent to the external lookup (never pre-ticked).
function renderForm() {
  render(
    <MemoryRouter>
      <StartCaseForm contactId="contact-1" assetId="asset-1" />
    </MemoryRouter>,
  )
}

describe('StartCaseForm registration country', () => {
  beforeEach(() => {
    startCaseVIR.mockReset()
    startCaseVIR.mockResolvedValue({ outcome: 'SUCCESS', case_id: 'case-1' })
  })

  it('refuses to start without an explicit country, even with a VIN', () => {
    renderForm()
    fireEvent.change(screen.getByLabelText('VIN', { exact: true }), { target: { value: 'VF3XXXXXXXXXXXXXX' } })
    fireEvent.click(screen.getByRole('button', { name: fr.identification.bouton }))
    expect(screen.getByRole('alert')).toHaveTextContent(/registration country/i)
    expect(startCaseVIR).not.toHaveBeenCalled()
  })

  it('offers no preselected country', () => {
    renderForm()
    expect((screen.getByLabelText('Registration country') as HTMLSelectElement).value).toBe('')
  })

  it('sends the chosen country with a VIN', async () => {
    renderForm()
    fireEvent.change(screen.getByLabelText('VIN', { exact: true }), { target: { value: 'VF3XXXXXXXXXXXXXX' } })
    fireEvent.change(screen.getByLabelText('Registration country'), { target: { value: 'FR' } })
    fireEvent.click(screen.getByLabelText(CONSENT))
    fireEvent.click(screen.getByRole('button', { name: fr.identification.bouton }))
    await waitFor(() => expect(startCaseVIR).toHaveBeenCalledTimes(1))
    expect(startCaseVIR.mock.calls[0][0]).toMatchObject({ vin: 'VF3XXXXXXXXXXXXXX', registration_country_code: 'FR' })
  })

  it('sends the chosen country with a plate', async () => {
    renderForm()
    fireEvent.change(screen.getByLabelText("Registration number (if you don't have the VIN)"), { target: { value: 'AM-BIG-01' } })
    fireEvent.change(screen.getByLabelText('Registration country'), { target: { value: 'FR' } })
    fireEvent.click(screen.getByLabelText(CONSENT))
    fireEvent.click(screen.getByRole('button', { name: fr.identification.bouton }))
    await waitFor(() => expect(startCaseVIR).toHaveBeenCalledTimes(1))
    expect(startCaseVIR.mock.calls[0][0]).toMatchObject({ registration_number: 'AM-BIG-01', registration_country_code: 'FR' })
  })
})

describe('StartCaseForm consent to the external lookup', () => {
  beforeEach(() => {
    startCaseVIR.mockReset()
    startCaseVIR.mockResolvedValue({ outcome: 'SUCCESS', case_id: 'case-1' })
  })

  it('is never pre-ticked', () => {
    renderForm()
    expect(screen.getByLabelText(CONSENT)).not.toBeChecked()
  })

  it('sends nothing without it', () => {
    renderForm()
    fireEvent.change(screen.getByLabelText('VIN', { exact: true }), { target: { value: 'VF3XXXXXXXXXXXXXX' } })
    fireEvent.change(screen.getByLabelText('Registration country'), { target: { value: 'FR' } })
    fireEvent.click(screen.getByRole('button', { name: fr.identification.bouton }))
    // A3 (I-08): the French message, no longer the former English one.
    expect(screen.getByRole('alert')).toHaveTextContent(fr.validation.consentementManquant)
    expect(screen.getByRole('alert')).not.toHaveTextContent(/consent is needed/i)
    expect(startCaseVIR).not.toHaveBeenCalled()
  })

  it('is sent as given', async () => {
    renderForm()
    fireEvent.change(screen.getByLabelText('VIN', { exact: true }), { target: { value: 'VF3XXXXXXXXXXXXXX' } })
    fireEvent.change(screen.getByLabelText('Registration country'), { target: { value: 'FR' } })
    fireEvent.click(screen.getByLabelText(CONSENT))
    fireEvent.click(screen.getByRole('button', { name: fr.identification.bouton }))
    await waitFor(() => expect(startCaseVIR).toHaveBeenCalledTimes(1))
    expect(startCaseVIR.mock.calls[0][0].consent).toEqual({ external_lookup_allowed: true })
  })
})

function fillAndSubmit({ vin, plate }: { vin?: string; plate?: string }) {
  if (vin !== undefined) fireEvent.change(screen.getByLabelText('VIN', { exact: true }), { target: { value: vin } })
  if (plate !== undefined) {
    fireEvent.change(screen.getByLabelText("Registration number (if you don't have the VIN)"), { target: { value: plate } })
  }
  fireEvent.change(screen.getByLabelText('Registration country'), { target: { value: 'FR' } })
  fireEvent.click(screen.getByLabelText(CONSENT))
  fireEvent.click(screen.getByRole('button', { name: fr.identification.bouton }))
}

// BF-03: VIR's own rule (17 characters once trimmed), checked before any call; nothing else is checked here.
describe('StartCaseForm VIN length', () => {
  beforeEach(() => {
    startCaseVIR.mockReset()
    startCaseVIR.mockResolvedValue({ outcome: 'SUCCESS', case_id: 'case-1', vir_resolution_status: 'RESOLVED' })
  })

  it.each(['VF3XXXXXXXXXXXXX', 'VF3XXXXXXXXXXXXXXX', 'VF3'])('refuses %s before any call', (vin) => {
    renderForm()
    fillAndSubmit({ vin })
    expect(screen.getByRole('alert')).toHaveTextContent(fr.validation.vinLongueur)
    expect(startCaseVIR).not.toHaveBeenCalled()
  })

  it('refuses a VIN of the wrong length even with a plate', () => {
    renderForm()
    fillAndSubmit({ vin: 'VF3XXX', plate: 'AB-123-CD' })
    expect(screen.getByRole('alert')).toHaveTextContent(fr.validation.vinLongueur)
    expect(startCaseVIR).not.toHaveBeenCalled()
  })

  it('does not reject 17 characters (spaces around ignored, I/O/Q left to VIR)', async () => {
    renderForm()
    fillAndSubmit({ vin: '  VF3IOQXXXXXXXXXXX  ' })
    await waitFor(() => expect(startCaseVIR).toHaveBeenCalledTimes(1))
    expect(startCaseVIR.mock.calls[0][0].vin).toBe('VF3IOQXXXXXXXXXXX')
  })

  it('does not apply to a plate alone', async () => {
    renderForm()
    fillAndSubmit({ plate: 'AB-123-CD' })
    await waitFor(() => expect(startCaseVIR).toHaveBeenCalledTimes(1))
  })
})

// BF-02 (amended by A4) and BF-04: after VIR_TECHNICAL_FAILURE, PI's detail only in the folded technical detail, and
// no "Continue" to a case page that would answer
// "not found"; a new identification of the same vehicle (same asset_id) asks again for the identifiers and the
// consent. Any other result keeps its "Continue".
// A1: the single button of the identification form, in its provisionally ratified wording, while idle and while
// sending; the result screen keeps its own "Continue" to the case.
describe('StartCaseForm button (A1)', () => {
  beforeEach(() => {
    startCaseVIR.mockReset()
    registerVehicle.mockReset()
  })

  it('reads « Lancer l\'identification », then « Identification en cours… » while sending', async () => {
    let answer: (value: unknown) => void = () => {}
    startCaseVIR.mockReturnValue(new Promise((resolve) => { answer = resolve }))
    renderForm()
    expect(screen.getByRole('button', { name: "Lancer l'identification" })).toBeEnabled()
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull()
    expect(screen.queryByText('Starting…')).toBeNull()
    fillAndSubmit({ vin: 'VF3XXXXXXXXXXXXXX' })
    expect(await screen.findByRole('button', { name: 'Identification en cours…' })).toBeDisabled()
    answer({ outcome: 'SUCCESS', case_id: 'case-1', vir_resolution_status: 'RESOLVED' })
    expect(await screen.findByRole('button', { name: 'Continue' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: "Lancer l'identification" })).toBeNull()
  })

  it('names the same button on the new-vehicle screen (path A)', () => {
    render(
      <MemoryRouter>
        <Registration />
      </MemoryRouter>,
    )
    expect(screen.getByRole('button', { name: "Lancer l'identification" })).toBeInTheDocument()
  })
})

describe('StartCaseForm after VIR_TECHNICAL_FAILURE', () => {
  beforeEach(() => {
    startCaseVIR.mockReset()
    startCaseVIR.mockResolvedValueOnce({
      outcome: 'VIR_TECHNICAL_FAILURE', case_id: 'case-failed', asset_id: 'asset-1',
      detail: 'VIR technical failure: raw internal detail',
    })
    startCaseVIR.mockResolvedValueOnce({
      outcome: 'SUCCESS', case_id: 'case-2', asset_id: 'asset-1', vir_resolution_status: 'UNRESOLVED',
    })
  })

  it('shows the neutral message, offers no continuation, then identifies the same vehicle again', async () => {
    renderForm()
    fillAndSubmit({ vin: 'VF3XXXXXXXXXXXXXX' })
    await screen.findByText(fr.identification.echec)
    expect(screen.getByTestId('detail-technique')).not.toHaveAttribute('open')
    expect(screen.getByTestId('detail-technique')).toHaveTextContent('VIR technical failure: raw internal detail')
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull()
    expect(screen.getByRole('link', { name: fr.commun.retourDossiers })).toHaveAttribute('href', '/')

    fireEvent.click(screen.getByRole('button', { name: fr.identification.recommencer }))
    expect(screen.getByLabelText('VIN', { exact: true })).toHaveValue('')
    expect(screen.getByLabelText("Registration number (if you don't have the VIN)")).toHaveValue('')
    expect(screen.getByLabelText(CONSENT)).not.toBeChecked()

    fillAndSubmit({ plate: 'AB-123-CD' })
    await screen.findByText('Résultat : Informations insuffisantes pour identifier le véhicule')
    expect(startCaseVIR).toHaveBeenCalledTimes(2)
    expect(startCaseVIR.mock.calls[1][0]).toMatchObject({ asset_id: 'asset-1', contact_id: 'contact-1' })
    expect(startCaseVIR.mock.calls[1][0].request_id).not.toBe(startCaseVIR.mock.calls[0][0].request_id)
    expect(startCaseVIR.mock.calls[1][0].case_idempotency_key).not.toBe(startCaseVIR.mock.calls[0][0].case_idempotency_key)
    expect(screen.getByRole('button', { name: 'Continue' })).toBeInTheDocument()
  })

  it('keeps no plate nor VIN in browser storage', async () => {
    const setItem = vi.spyOn(window.Storage.prototype, 'setItem')
    renderForm()
    fillAndSubmit({ vin: 'VF3XXXXXXXXXXXXXX', plate: 'AB-123-CD' })
    await screen.findByText(fr.identification.echec)
    expect(setItem).not.toHaveBeenCalled()
    expect(document.cookie).toBe('')
    setItem.mockRestore()
    expect(document.body.innerHTML).not.toContain('VF3XXXXXXXXXXXXXX')
    expect(document.body.innerHTML).not.toContain('AB-123-CD')
  })
})

// BF-14 (Q-E06): a vehicle registered elsewhere is never declared as French, and nothing is sent for it.
describe('StartCaseForm country not covered', () => {
  beforeEach(() => {
    startCaseVIR.mockReset()
    startCaseVIR.mockResolvedValue({ outcome: 'SUCCESS', case_id: 'case-1', vir_resolution_status: 'RESOLVED' })
  })

  it('offers another country explicitly, still with nothing preselected', () => {
    renderForm()
    const select = screen.getByLabelText('Registration country') as HTMLSelectElement
    expect(select.value).toBe('')
    expect([...select.options].map((o) => o.textContent)).toEqual(['Choose…', 'France', fr.identification.paysAutre])
  })

  it('leads to its own message and sends no identification request', async () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    renderForm()
    fireEvent.change(screen.getByLabelText('VIN', { exact: true }), { target: { value: 'VF3XXXXXXXXXXXXXX' } })
    fireEvent.change(screen.getByLabelText('Registration country'), { target: { value: 'OTHER' } })
    const message = screen.getByRole('status')
    expect(message).toHaveTextContent(fr.identification.paysNonCouvert)
    expect(screen.getByRole('link', { name: fr.commun.retourDossiers })).toHaveAttribute('href', '/')
    // Neither the consent nor the submission is offered for it, and the form cannot be sent anyway.
    expect(screen.queryByLabelText(CONSENT)).toBeNull()
    expect(screen.queryByRole('button', { name: fr.identification.bouton })).toBeNull()
    fireEvent.submit(screen.getByRole('form', { name: 'Vehicle identity' }))
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(startCaseVIR).not.toHaveBeenCalled()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(setItem).not.toHaveBeenCalled()
    expect(document.cookie).toBe('')
    setItem.mockRestore()
  })

  it('names no component, no other route and no safety instruction', () => {
    renderForm()
    fireEvent.change(screen.getByLabelText('Registration country'), { target: { value: 'OTHER' } })
    const text = screen.getByRole('status').textContent ?? ''
    expect(text).not.toMatch(/\b(VIR|PI|CPL|PGDR|IDC)\b/)
    expect(text).not.toMatch(/notice|voyant|sécurité|arrêt|rouler|garage|plus tard|bientôt/i)
  })

  it('still identifies a French vehicle once France is chosen again', async () => {
    renderForm()
    fireEvent.change(screen.getByLabelText('Registration country'), { target: { value: 'OTHER' } })
    fillAndSubmit({ vin: 'VF3XXXXXXXXXXXXXX' })
    await waitFor(() => expect(startCaseVIR).toHaveBeenCalledTimes(1))
    expect(startCaseVIR.mock.calls[0][0].registration_country_code).toBe('FR')
  })

  it('shows the network message when the identification gets no response (BF-13)', async () => {
    startCaseVIR.mockRejectedValue(networkError())
    renderForm()
    fillAndSubmit({ vin: 'VF3XXXXXXXXXXXXXX' })
    expect(await screen.findByRole('alert')).toHaveTextContent(fr.erreurReseau)
  })
})

// R3 (D-F04): the consent texts retained provisionally by the owner, never pre-ticked, asked at each identification.
describe('StartCaseForm consent texts (R3)', () => {
  beforeEach(() => {
    startCaseVIR.mockReset()
    registerVehicle.mockReset()
  })

  it('shows the provisional consent and its precision, and no longer the former English texts', () => {
    renderForm()
    expect(screen.getByLabelText(fr.identification.consentement)).not.toBeChecked()
    expect(screen.getByText(fr.identification.consentementPrecision)).toBeInTheDocument()
    expect(screen.queryByText(/vehicle-data providers|Nothing is looked up/)).toBeNull()
    // No retention period nor any guarantee is promised.
    expect(`${fr.identification.consentement} ${fr.identification.consentementPrecision}`).not.toMatch(
      /jour|durée|conserv|supprim|confidenti/i)
  })
})

// D-F03 (option B, path A only): one screen; the vehicle is added only after the local checks and the consent, then
// identified; its asset_id is kept and reused, never added twice.
describe('Registration: vehicle added and identified on one submission (D-F03)', () => {
  let calls: string[]

  function renderRegistration() {
    render(
      <MemoryRouter>
        <Registration />
      </MemoryRouter>,
    )
  }

  beforeEach(() => {
    calls = []
    registerVehicle.mockReset()
    startCaseVIR.mockReset()
    registerVehicle.mockImplementation(async () => {
      calls.push('POST /vehicles')
      return { outcome: 'SUCCESS', contact_id: 'contact-9', asset_id: 'asset-9' }
    })
    startCaseVIR.mockImplementation(async () => {
      calls.push('POST /cases')
      return { outcome: 'SUCCESS', case_id: 'case-9', asset_id: 'asset-9', vir_resolution_status: 'UNRESOLVED' }
    })
  })

  it('shows a single screen, without the former registration step', () => {
    renderRegistration()
    expect(screen.getByRole('form', { name: 'Vehicle identity' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Register' })).toBeNull()
    expect(screen.queryByText('Register your vehicle')).toBeNull()
    expect(screen.getByRole('button', { name: fr.identification.bouton })).toBeInTheDocument()
  })

  it.each([
    ['no identifier', {}],
    ['a VIN of the wrong length', { vin: 'VF3' }],
  ])('makes no call with %s', async (_label, input) => {
    renderRegistration()
    fillAndSubmit(input)
    expect(screen.getByRole('alert')).toBeInTheDocument()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(registerVehicle).not.toHaveBeenCalled()
    expect(startCaseVIR).not.toHaveBeenCalled()
  })

  it('makes no call without a country', async () => {
    renderRegistration()
    fireEvent.change(screen.getByLabelText('VIN', { exact: true }), { target: { value: 'VF3XXXXXXXXXXXXXX' } })
    fireEvent.click(screen.getByLabelText(CONSENT))
    fireEvent.click(screen.getByRole('button', { name: fr.identification.bouton }))
    expect(screen.getByRole('alert')).toHaveTextContent(/registration country/i)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(calls).toEqual([])
  })

  it('makes no call without the consent', async () => {
    renderRegistration()
    fireEvent.change(screen.getByLabelText('VIN', { exact: true }), { target: { value: 'VF3XXXXXXXXXXXXXX' } })
    fireEvent.change(screen.getByLabelText('Registration country'), { target: { value: 'FR' } })
    fireEvent.click(screen.getByRole('button', { name: fr.identification.bouton }))
    expect(screen.getByRole('alert')).toHaveTextContent(fr.validation.consentementManquant)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(calls).toEqual([])
  })

  it('makes no call at all for another country', async () => {
    renderRegistration()
    fireEvent.change(screen.getByLabelText('VIN', { exact: true }), { target: { value: 'VF3XXXXXXXXXXXXXX' } })
    fireEvent.change(screen.getByLabelText('Registration country'), { target: { value: 'OTHER' } })
    expect(screen.getByRole('status')).toHaveTextContent(fr.identification.paysNonCouvert)
    fireEvent.submit(screen.getByRole('form', { name: 'Vehicle identity' }))
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(calls).toEqual([])
  })

  it('adds the vehicle, then identifies it with the asset_id received; no plate nor VIN in the first call', async () => {
    renderRegistration()
    fillAndSubmit({ vin: 'VF3XXXXXXXXXXXXXX' })
    await screen.findByText('Résultat : Informations insuffisantes pour identifier le véhicule')
    expect(calls).toEqual(['POST /vehicles', 'POST /cases'])
    const vehicleBody = registerVehicle.mock.calls[0][0]
    expect(JSON.stringify(vehicleBody)).not.toContain('VF3')
    expect(vehicleBody.existing_contact_id).toBeUndefined()
    expect(startCaseVIR.mock.calls[0][0]).toMatchObject({
      contact_id: 'contact-9', asset_id: 'asset-9', vin: 'VF3XXXXXXXXXXXXXX', registration_country_code: 'FR',
      consent: { external_lookup_allowed: true },
    })
  })

  it('after POST /cases fails, retries with the same vehicle and the same keys, without adding it again', async () => {
    startCaseVIR.mockImplementationOnce(async () => {
      calls.push('POST /cases')
      throw networkError()
    })
    renderRegistration()
    fillAndSubmit({ vin: 'VF3XXXXXXXXXXXXXX' })
    expect(await screen.findByRole('alert')).toHaveTextContent(fr.erreurReseau)
    // The form, its identifiers and the consent are kept for the new attempt.
    expect(screen.getByLabelText('VIN', { exact: true })).toHaveValue('VF3XXXXXXXXXXXXXX')
    expect(screen.getByLabelText(CONSENT)).toBeChecked()
    fireEvent.click(screen.getByRole('button', { name: fr.identification.bouton }))
    await screen.findByText('Résultat : Informations insuffisantes pour identifier le véhicule')
    expect(calls).toEqual(['POST /vehicles', 'POST /cases', 'POST /cases'])
    const [first, second] = startCaseVIR.mock.calls.map((c) => c[0])
    expect(second.asset_id).toBe('asset-9')
    // Same request: PI replays what it may already have created; no other case is opened.
    expect(second.case_idempotency_key).toBe(first.case_idempotency_key)
    expect(second.request_id).toBe(first.request_id)
  })

  it('after POST /cases fails, a changed request gets new keys, still for the same vehicle', async () => {
    startCaseVIR.mockImplementationOnce(async () => {
      calls.push('POST /cases')
      throw new ApiError('UNEXPECTED', 'x', 500)
    })
    renderRegistration()
    fillAndSubmit({ vin: 'VF3XXXXXXXXXXXXXX' })
    await screen.findByRole('alert')
    fireEvent.change(screen.getByLabelText('VIN', { exact: true }), { target: { value: 'VF3YYYYYYYYYYYYYY' } })
    fireEvent.click(screen.getByRole('button', { name: fr.identification.bouton }))
    await screen.findByText('Résultat : Informations insuffisantes pour identifier le véhicule')
    expect(registerVehicle).toHaveBeenCalledTimes(1)
    const [first, second] = startCaseVIR.mock.calls.map((c) => c[0])
    expect(second.asset_id).toBe('asset-9')
    expect(second.case_idempotency_key).not.toBe(first.case_idempotency_key)
  })

  it('after POST /vehicles fails, retries it with the same idempotency keys', async () => {
    registerVehicle.mockImplementationOnce(async () => {
      calls.push('POST /vehicles')
      throw networkError()
    })
    renderRegistration()
    fillAndSubmit({ vin: 'VF3XXXXXXXXXXXXXX' })
    expect(await screen.findByRole('alert')).toHaveTextContent(fr.erreurReseau)
    expect(startCaseVIR).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: fr.identification.bouton }))
    await screen.findByText('Résultat : Informations insuffisantes pour identifier le véhicule')
    expect(calls).toEqual(['POST /vehicles', 'POST /vehicles', 'POST /cases'])
    expect(registerVehicle.mock.calls[1][0]).toEqual(registerVehicle.mock.calls[0][0])
  })

  it('after VIR_TECHNICAL_FAILURE, identifies the same vehicle again with new keys, without adding it again', async () => {
    startCaseVIR.mockImplementationOnce(async () => {
      calls.push('POST /cases')
      return { outcome: 'VIR_TECHNICAL_FAILURE', case_id: 'case-failed', asset_id: 'asset-9' }
    })
    renderRegistration()
    fillAndSubmit({ vin: 'VF3XXXXXXXXXXXXXX' })
    await screen.findByText(fr.identification.echec)
    fireEvent.click(screen.getByRole('button', { name: fr.identification.recommencer }))
    fillAndSubmit({ vin: 'VF3XXXXXXXXXXXXXX' })
    await screen.findByText('Résultat : Informations insuffisantes pour identifier le véhicule')
    expect(calls).toEqual(['POST /vehicles', 'POST /cases', 'POST /cases'])
    const [first, second] = startCaseVIR.mock.calls.map((c) => c[0])
    expect(second.asset_id).toBe('asset-9')
    expect(second.case_idempotency_key).not.toBe(first.case_idempotency_key)
  })

  it('never adds a vehicle for the vehicle of an existing case', async () => {
    renderForm()
    fillAndSubmit({ vin: 'VF3XXXXXXXXXXXXXX' })
    await waitFor(() => expect(startCaseVIR).toHaveBeenCalledTimes(1))
    expect(registerVehicle).not.toHaveBeenCalled()
    expect(startCaseVIR.mock.calls[0][0]).toMatchObject({ contact_id: 'contact-1', asset_id: 'asset-1' })
  })
})
