import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { CaseHistoryView } from '../../src/components/CaseHistoryView'

// BF-08 (D-F05): the CPL case status (H-03) is not shown; the history itself is unchanged.
describe('CaseHistoryView', () => {
  it('shows the executions without the raw case status', () => {
    render(
      <MemoryRouter>
        <CaseHistoryView
          history={{
            case_id: 'case-1', case_status: 'IN_PROGRESS',
            executions: [{ execution_id: 'e1', runner_type: 'VIR', execution_status: 'COMPLETED', artifact_id: null }],
          } as never}
        />
      </MemoryRouter>,
    )
    expect(screen.getByRole('region', { name: 'Case history' })).toHaveTextContent('VIR — COMPLETED')
    expect(screen.queryByText(/Case status/)).toBeNull()
    expect(screen.queryByText(/IN_PROGRESS/)).toBeNull()
  })
})
