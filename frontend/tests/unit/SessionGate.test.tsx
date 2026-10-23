import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { apiClient } from '../../src/api/client'
import { SessionGate } from '../../src/components/SessionGate'
import { Login } from '../../src/routes/Login'
import { fr } from '../../src/textes/fr'

// BF-13 (Q-E05), against the real client with a stubbed fetch: a first visit without a session goes to the
// sign-in page without any message; a session that ends while in use goes there with C-SES-1; a check that
// gets no response shows C-RES-1, not the sign-in page.
function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}
const SESSION = { csrf_token: 'csrf-1', contact_id: 'c', account_id: 'a' }
const UNAUTHENTICATED = { error_category: 'AUTHENTICATION_REQUIRED', message: 'authentication required' }

function Page() {
  return (
    <button type="button" onClick={() => apiClient.getCase('case-1').catch(() => {})}>
      Load the case
    </button>
  )
}

function renderApp() {
  render(
    <MemoryRouter initialEntries={['/cases/case-1']}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route element={<SessionGate />}>
          <Route path="/cases/:caseId" element={<Page />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

describe('SessionGate', () => {
  const fetchMock = vi.fn()
  beforeEach(() => {
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('sends a first visit without a session to the sign-in page, without the end-of-session message', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(401, UNAUTHENTICATED))
    renderApp()
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(screen.queryByText(fr.session.terminee)).toBeNull()
    expect(screen.queryByText(fr.erreurReseau)).toBeNull()
  })

  it('says the session has ended when a 401 comes while signed in', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, SESSION))
    renderApp()
    await screen.findByRole('button', { name: 'Load the case' })
    fetchMock.mockResolvedValueOnce(jsonResponse(401, UNAUTHENTICATED))
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Load the case' }))
    })
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Votre session a pris fin. Reconnectez-vous pour continuer.')
  })

  it('shows the network message, not the sign-in page, when the session check gets no response', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    renderApp()
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Connexion au service impossible. Vérifiez votre connexion Internet, puis réessayez.')
    expect(screen.queryByRole('heading', { name: 'Sign in' })).toBeNull()
    expect(screen.queryByText(fr.session.terminee)).toBeNull()

    fetchMock.mockResolvedValueOnce(jsonResponse(200, SESSION))
    fireEvent.click(screen.getByRole('button', { name: fr.commun.reessayer }))
    expect(await screen.findByRole('button', { name: 'Load the case' })).toBeInTheDocument()
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
  })

  it('does not end the session on a network failure while signed in', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, SESSION))
    renderApp()
    await screen.findByRole('button', { name: 'Load the case' })
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Load the case' }))
    })
    expect(screen.getByRole('button', { name: 'Load the case' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Sign in' })).toBeNull()
  })
})
