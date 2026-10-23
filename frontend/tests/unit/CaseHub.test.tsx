import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CaseStatusResponse } from '../../src/api/types'

const startCaseVIR = vi.fn()
vi.mock('../../src/api/client', () => ({ apiClient: { startCaseVIR: (...args: unknown[]) => startCaseVIR(...args) } }))

// The case's own state as the API gave it; the VIR result and the notice launcher have their own tests.
let caseStatus: CaseStatusResponse
vi.mock('../../src/components/JourneyShell', () => ({
  JourneyShell: ({ children }: { children: (state: unknown) => React.ReactNode }) => (
    <>{children({ caseStatus, history: { executions: [] }, screen: 'case-hub', refetch: () => {} })}</>
  ),
}))
vi.mock('../../src/components/VIRResultView', () => ({ VIRResultView: () => null }))
vi.mock('../../src/components/NoticeParcoursLauncher', () => ({ NoticeParcoursLauncher: () => null }))

import { CaseHub } from '../../src/routes/CaseHub'
import { fr } from '../../src/textes/fr'

const CONSENT = 'I agree that my VIN or registration number is sent to the vehicle-data providers to identify my vehicle'

function renderHub() {
  render(
    <MemoryRouter initialEntries={['/cases/case-1']}>
      <Routes>
        <Route path="/cases/:caseId" element={<CaseHub />} />
      </Routes>
    </MemoryRouter>,
  )
}

// BF-01: the title says nothing of the identification's outcome, whatever the case's state.
describe('CaseHub title', () => {
  it.each(['OPEN', 'IN_PROGRESS', 'WAITING_FOR_EXTERNAL_INFORMATION', 'RESOLVED'])('is neutral for %s', (status) => {
    caseStatus = { case_id: 'case-1', case_status: status, contact_id: 'contact-1', asset_id: 'asset-1' }
    renderHub()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(fr.dossier.titre)
    expect(screen.queryByText(/Vehicle identity resolved/)).toBeNull()
  })

  // BF-08 (D-F05): the CPL case status (D-02) is not shown; it stays in the data.
  it.each(['OPEN', 'IN_PROGRESS', 'WAITING_FOR_EXTERNAL_INFORMATION'])('does not show the raw case status %s', (status) => {
    caseStatus = { case_id: 'case-1', case_status: status, contact_id: 'contact-1', asset_id: 'asset-1' }
    renderHub()
    expect(screen.queryByText(/Case status/)).toBeNull()
    expect(screen.queryByText(new RegExp(status))).toBeNull()
    expect(screen.queryByText(/État du dossier/)).toBeNull()
  })
})

// BF-04: a new identification of this case's vehicle, by the existing POST /cases with the same asset_id.
describe('CaseHub new identification of the same vehicle', () => {
  beforeEach(() => {
    startCaseVIR.mockReset()
    startCaseVIR.mockResolvedValue({
      outcome: 'SUCCESS', case_id: 'case-2', asset_id: 'asset-1', vir_resolution_status: 'PARTIALLY_RESOLVED',
    })
    caseStatus = { case_id: 'case-1', case_status: 'OPEN', contact_id: 'contact-1', asset_id: 'asset-1' }
  })

  it('asks again for the identifiers and the consent, sends the same asset_id and shows the new result', async () => {
    renderHub()
    fireEvent.click(screen.getByRole('button', { name: fr.identification.recommencer }))
    expect(screen.getByText(fr.identification.recommencerExplication)).toBeInTheDocument()
    expect(screen.getByLabelText('VIN', { exact: true })).toHaveValue('')
    expect(screen.getByLabelText(CONSENT)).not.toBeChecked()

    fireEvent.change(screen.getByLabelText('VIN', { exact: true }), { target: { value: 'VF3XXXXXXXXXXXXXX' } })
    fireEvent.change(screen.getByLabelText('Registration country'), { target: { value: 'FR' } })
    fireEvent.click(screen.getByLabelText(CONSENT))
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(startCaseVIR).toHaveBeenCalledTimes(1))
    expect(startCaseVIR.mock.calls[0][0]).toMatchObject({ asset_id: 'asset-1', contact_id: 'contact-1' })
    expect(await screen.findByText('Résultat : Identification provisoire')).toBeInTheDocument()
  })

  it('is not offered without the vehicle of the case', () => {
    caseStatus = { case_id: 'case-1', case_status: 'OPEN', contact_id: 'contact-1', asset_id: null }
    renderHub()
    expect(screen.queryByRole('button', { name: fr.identification.recommencer })).toBeNull()
  })
})
