import { useEffect, useRef, useState } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { apiClient, onUnauthenticated } from '../api/client'
import { isNetworkError } from '../api/errors'
import { fr } from '../textes/fr'

type GateState = 'checking' | 'in' | 'out' | 'ended' | 'unreachable'

// Every page except /login needs a session: on mount (and so after a
// reload) the CSRF token is recovered from GET /auth/session. No session at
// that check (a first visit) goes to /login without a message; a 401 once
// signed in (session ended, expired or revoked elsewhere) goes to /login with
// the end-of-session message. A check that gets no response at all is a
// network failure, shown as such, never as a missing session.
export function SessionGate() {
  const [state, setState] = useState<GateState>('checking')
  const [attempt, setAttempt] = useState(0)
  const current = useRef<GateState>('checking')
  const location = useLocation()

  function update(next: GateState) {
    current.current = next
    setState(next)
  }

  useEffect(() => {
    let active = true
    apiClient
      .restoreSession()
      .then(() => active && update('in'))
      .catch((err) => active && update(isNetworkError(err) ? 'unreachable' : 'out'))
    // The 401 of the check itself also reaches here, while still 'checking': it is not a session end.
    const unsubscribe = onUnauthenticated(() => {
      if (current.current === 'in') update('ended')
    })
    return () => {
      active = false
      unsubscribe()
    }
  }, [attempt])

  if (state === 'checking') {
    return (
      <div role="status" aria-busy="true">
        Checking your session…
      </div>
    )
  }
  if (state === 'unreachable') {
    return (
      <div role="alert">
        <p>{fr.erreurReseau}</p>
        <button
          type="button"
          onClick={() => {
            update('checking')
            setAttempt((n) => n + 1)
          }}
        >
          {fr.commun.reessayer}
        </button>
      </div>
    )
  }
  if (state === 'out') {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }
  if (state === 'ended') {
    return <Navigate to="/login" replace state={{ from: location.pathname, message: fr.session.terminee }} />
  }
  return <Outlet />
}
