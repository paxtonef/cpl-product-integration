import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CaseStatusResponse } from '../../src/api/types'

const getCaseVIR = vi.fn()
const startCaseVIR = vi.fn()
const registerVehicle = vi.fn()
vi.mock('../../src/api/client', () => ({
  apiClient: {
    getCaseVIR: (...args: unknown[]) => getCaseVIR(...args),
    startCaseVIR: (...args: unknown[]) => startCaseVIR(...args),
    registerVehicle: (...args: unknown[]) => registerVehicle(...args),
  },
}))
let caseStatus: CaseStatusResponse
vi.mock('../../src/components/JourneyShell', () => ({
  JourneyShell: ({ children }: { children: (state: unknown) => React.ReactNode }) => (
    <>{children({ caseStatus, history: { executions: [] }, screen: 'case-hub', refetch: () => {} })}</>
  ),
}))
vi.mock('../../src/components/NoticeParcoursLauncher', () => ({ NoticeParcoursLauncher: () => null }))

import { ApiError } from '../../src/api/errors'
import { CaseHub } from '../../src/routes/CaseHub'
import { fr } from '../../src/textes/fr'

function renderHub() {
  render(
    <MemoryRouter initialEntries={['/cases/case-1']}>
      <Routes>
        <Route path="/cases/:caseId" element={<CaseHub />} />
      </Routes>
    </MemoryRouter>,
  )
}

// R1 (correction 1): a case left without any VIR result (failed identification) stays readable, says so in French,
// and offers to identify its own vehicle again (same asset_id), without adding a vehicle.
describe('CaseHub for a case without any identification result', () => {
  beforeEach(() => {
    getCaseVIR.mockReset()
    startCaseVIR.mockReset()
    registerVehicle.mockReset()
    getCaseVIR.mockRejectedValue(new ApiError('NOT_FOUND', 'no VIR resolution found for case', 404))
    startCaseVIR.mockResolvedValue({ outcome: 'SUCCESS', case_id: 'case-2', asset_id: 'asset-1', vir_resolution_status: 'UNRESOLVED' })
    caseStatus = { case_id: 'case-1', case_status: 'OPEN', contact_id: 'contact-1', asset_id: 'asset-1' }
  })

  it('keeps the case page, with the French message and the action, and reuses the vehicle of the case', async () => {
    renderHub()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(fr.dossier.titre)
    expect(await screen.findByText(fr.vehicule.aucunResultat)).toBeInTheDocument()
    expect(screen.queryByText('This item could not be found.')).toBeNull()
    expect(screen.getByRole('link', { name: 'View case history' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Identifier à nouveau ce véhicule' }))
    fireEvent.change(screen.getByLabelText('VIN', { exact: true }), { target: { value: 'VF3XXXXXXXXXXXXXX' } })
    fireEvent.change(screen.getByLabelText('Registration country'), { target: { value: 'FR' } })
    fireEvent.click(screen.getByLabelText(fr.identification.consentement))
    fireEvent.click(screen.getByRole('button', { name: fr.identification.bouton }))
    await waitFor(() => expect(startCaseVIR).toHaveBeenCalledTimes(1))
    expect(startCaseVIR.mock.calls[0][0]).toMatchObject({ contact_id: 'contact-1', asset_id: 'asset-1' })
    expect(registerVehicle).not.toHaveBeenCalled()
  })

  it('offers no action naming « ce véhicule » when the vehicle of the case is not known', async () => {
    caseStatus = { case_id: 'case-1', case_status: 'OPEN', contact_id: 'contact-1', asset_id: null }
    renderHub()
    expect(await screen.findByText(fr.vehicule.aucunResultat)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: fr.identification.recommencer })).toBeNull()
  })
})
