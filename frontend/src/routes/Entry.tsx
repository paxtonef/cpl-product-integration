import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { apiClient } from '../api/client'
import type { CaseListEntry } from '../api/types'
import { fr, libelleDossier } from '../textes/fr'

export function Entry() {
  const [cases, setCases] = useState<CaseListEntry[] | null>(null)
  const navigate = useNavigate()

  useEffect(() => {
    apiClient
      .listCases()
      .then((response) => setCases(response.cases))
      .catch(() => setCases([]))
  }, [])

  async function handleLogout() {
    try {
      await apiClient.logout()
    } finally {
      navigate('/login', { replace: true })
    }
  }

  return (
    <main>
      <h1>{fr.global.nomApplication}</h1>
      <p>
        <Link to="/register">Start a new vehicle registration</Link>
      </p>
      <section aria-label={fr.accueil.listeTitre}>
        <h2>{fr.accueil.listeTitre}</h2>
        {cases === null ? (
          <p role="status">Loading…</p>
        ) : cases.length === 0 ? (
          <p>{fr.accueil.listeVide}</p>
        ) : (
          <ul>
            {cases.map((c) => (
              <li key={c.case_id}>
                {/* The case's date only: its CPL status stays in the data, not shown (D-F05). */}
                <Link to={`/cases/${c.case_id}`}>{libelleDossier(c.created_at)}</Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <p>
        <Link to="/account/password">Change password</Link>
      </p>
      <button type="button" onClick={handleLogout}>
        Sign out
      </button>
    </main>
  )
}
