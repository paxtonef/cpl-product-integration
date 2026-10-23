import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const startCaseVIR = vi.fn()
vi.mock('../../src/api/client', () => ({ apiClient: { startCaseVIR: (...args: unknown[]) => startCaseVIR(...args) } }))

import { networkError } from '../../src/api/errors'
import { StartCaseForm } from '../../src/routes/Registration'
import { fr } from '../../src/textes/fr'

const CONSENT = 'I agree that my VIN or registration number is sent to the vehicle-data providers to identify my vehicle'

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
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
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
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(startCaseVIR).toHaveBeenCalledTimes(1))
    expect(startCaseVIR.mock.calls[0][0]).toMatchObject({ vin: 'VF3XXXXXXXXXXXXXX', registration_country_code: 'FR' })
  })

  it('sends the chosen country with a plate', async () => {
    renderForm()
    fireEvent.change(screen.getByLabelText("Registration number (if you don't have the VIN)"), { target: { value: 'AM-BIG-01' } })
    fireEvent.change(screen.getByLabelText('Registration country'), { target: { value: 'FR' } })
    fireEvent.click(screen.getByLabelText(CONSENT))
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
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
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(screen.getByRole('alert')).toHaveTextContent(/consent/i)
    expect(startCaseVIR).not.toHaveBeenCalled()
  })

  it('is sent as given', async () => {
    renderForm()
    fireEvent.change(screen.getByLabelText('VIN', { exact: true }), { target: { value: 'VF3XXXXXXXXXXXXXX' } })
    fireEvent.change(screen.getByLabelText('Registration country'), { target: { value: 'FR' } })
    fireEvent.click(screen.getByLabelText(CONSENT))
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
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
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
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

// BF-02 and BF-04: after VIR_TECHNICAL_FAILURE, no raw detail and no "Continue" to a case page that would answer
// "not found"; a new identification of the same vehicle (same asset_id) asks again for the identifiers and the
// consent. Any other result keeps its "Continue".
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
    expect(screen.queryByText(/raw internal detail/)).toBeNull()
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
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull()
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
