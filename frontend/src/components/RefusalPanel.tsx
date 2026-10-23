import { Link } from 'react-router-dom'
import { fr } from '../textes/fr'

export function RefusalPanel({ detail }: { detail?: string | null }) {
  return (
    <div role="status">
      <h2>We can't proceed with a diagnostic yet</h2>
      <p>
        Identity resolution did not produce a result our diagnostic service can use.
      </p>
      {/* PI's variable technical message stays available, only in the folded detail (R1). */}
      {detail && (
        <details data-testid="detail-technique">
          <summary>{fr.vehicule.detailsTechniques}</summary>
          {detail}
        </details>
      )}
      <p>
        <Link to="/register">Start a new vehicle registration</Link>
      </p>
    </div>
  )
}
