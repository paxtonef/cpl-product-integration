import type { CaseVIRResponse } from '../api/types'
import { fr, libelleStatutCpl } from '../textes/fr'

// PI's single outcome for any VIR error (VIR unreachable, identifier refused, country not covered): no VIR
// result is recorded for the case, and the cause is not known here.
export const VIR_TECHNICAL_FAILURE = 'VIR_TECHNICAL_FAILURE'

export function isClarificationRequired(status: string | null | undefined, hasQuestions: boolean): boolean {
  return status?.toLowerCase() === 'ambiguous' && hasQuestions
}

// vir_resolution_status carries CPL's resolution status (RESOLVED, PARTIALLY_RESOLVED, …), shown with its
// French presentation label; an unknown code is shown as is. This response does not say whether the data
// were simulated, so the status is never presented as a verified identification: RESOLVED is shown as an
// available result (Q-E07), not as an identified vehicle, until PI says whether the data were real.
function statusLabel(status: string): string {
  return status === 'RESOLVED' ? fr.identification.resultatDisponible : libelleStatutCpl(status)
}

export function VIRResolutionPanel({ result }: { result: CaseVIRResponse }) {
  if (result.outcome === VIR_TECHNICAL_FAILURE) {
    return (
      <div>
        <h2>Vehicle identity resolution</h2>
        <p role="status">{fr.identification.echec}</p>
        {/* PI's detail, as given (A4, amending BF-02): folded, neither translated nor commented, absent when empty. */}
        {result.detail && (
          <details data-testid="detail-technique">
            <summary>{fr.vehicule.detailsTechniques}</summary>
            {result.detail}
          </details>
        )}
      </div>
    )
  }
  const status = result.vir_resolution_status
  return (
    <div>
      <h2>Vehicle identity resolution</h2>
      {status && (
        <>
          <p>
            <strong>{fr.identification.resultatStatut(statusLabel(status))}</strong>
          </p>
          <p>{fr.identification.resultatOrigineNonIndiquee}</p>
        </>
      )}
      {/* PI's variable technical message stays available, only in the folded detail, never as a main message (R1). */}
      {result.detail && (
        <details data-testid="detail-technique">
          <summary>{fr.vehicule.detailsTechniques}</summary>
          {result.detail}
        </details>
      )}
    </div>
  )
}
