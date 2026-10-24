import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { JourneyShell } from '../components/JourneyShell'
import { NoticeParcoursLauncher } from '../components/NoticeParcoursLauncher'
import { LEGACY_DIALOGUE } from '../state/legacyDialogue'
import { VIRResultView } from '../components/VIRResultView'
import { fr } from '../textes/fr'
import { StartCaseForm } from './Registration'

// A new identification of this case's own vehicle: POST /cases with the same asset_id (a new case), through
// the existing form, which asks for the plate or the VIN and the consent again.
function IdentifyAgain({ contactId, assetId }: { contactId: string; assetId: string }) {
  const [open, setOpen] = useState(false)
  if (!open) {
    return (
      <p>
        <button type="button" onClick={() => setOpen(true)}>
          {fr.identification.recommencer}
        </button>
      </p>
    )
  }
  return (
    <section aria-label={fr.identification.recommencer}>
      <p>{fr.identification.recommencerExplication}</p>
      <StartCaseForm contactId={contactId} assetId={assetId} />
    </section>
  )
}

export function CaseHub() {
  const { caseId } = useParams<{ caseId: string }>()
  if (!caseId) return null

  return (
    // Without the legacy dialogue, a case it left behind (questions pending, refusal) stays on this page.
    <JourneyShell caseId={caseId} expectedScreens={LEGACY_DIALOGUE ? ['case-hub'] : ['case-hub', 'diagnostic-question', 'refusal']}>
      {(state) => (
        <main>
          {/* The CPL case status stays in the data (state.caseStatus), not shown (D-F05). */}
          <h1>{fr.dossier.titre}</h1>
          <VIRResultView caseId={caseId} />
          {state.caseStatus.contact_id && state.caseStatus.asset_id && (
            <IdentifyAgain key={caseId} contactId={state.caseStatus.contact_id} assetId={state.caseStatus.asset_id} />
          )}
          <NoticeParcoursLauncher caseId={caseId} />
          {LEGACY_DIALOGUE && (
            <p>
              <Link to={`/cases/${caseId}/diagnostic`}>Start a diagnostic</Link>
            </p>
          )}
          <p>
            <Link to={`/cases/${caseId}/history`}>View case history</Link>
          </p>
        </main>
      )}
    </JourneyShell>
  )
}
