import { Link } from 'react-router-dom'
import type { CaseHistoryResponse } from '../api/types'

export function CaseHistoryView({ history }: { history: CaseHistoryResponse }) {
  return (
    <section aria-label="Case history">
      {/* The CPL case status stays in the data (history.case_status), not shown (D-F05). */}
      <h1>Case history</h1>
      <ul>
        {history.executions.map((execution) => (
          <li key={execution.execution_id}>
            {execution.runner_type} — {execution.execution_status}
            {execution.artifact_id && (
              <>
                {' '}
                (<Link to={`/cases/${history.case_id}/result`}>view result</Link>)
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
