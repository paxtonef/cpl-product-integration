import { render, screen, within } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiClient } from '../../src/api/client'
import { Entry } from '../../src/routes/Entry'
import { fr } from '../../src/textes/fr'

afterEach(() => vi.restoreAllMocks())

function renderEntry() {
  render(
    <MemoryRouter>
      <Entry />
    </MemoryRouter>,
  )
}

// BF-06 (D-F01): « Voyants du tableau de bord », a provisional title (never a brand); no more « diagnostic ».
describe('application title', () => {
  it('is the provisional title in the browser tab, with the document language unchanged', () => {
    const html = readFileSync(resolve(__dirname, '../../index.html'), 'utf-8')
    expect(html).toContain('<title>Voyants du tableau de bord</title>')
    expect(html).not.toMatch(/diagnostic/i)
    expect(html).toContain('<html lang="en">')
  })

  it('is the provisional title at the top of the home page', async () => {
    vi.spyOn(apiClient, 'listCases').mockResolvedValue({ cases: [] })
    renderEntry()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Voyants du tableau de bord')
    expect(screen.queryByText(/diagnostic/i)).toBeNull()
    await screen.findByText(fr.accueil.listeVide)
  })
})

// BF-07 (D-F02) and BF-08 (D-F05): « Mes dossiers », once; each case by its date, without its CPL status.
describe('home page cases', () => {
  it('titles the list « Mes dossiers », once, and offers no « Mes véhicules »', async () => {
    vi.spyOn(apiClient, 'listCases').mockResolvedValue({ cases: [] })
    renderEntry()
    const list = screen.getByRole('region', { name: 'Mes dossiers' })
    expect(within(list).getByRole('heading', { level: 2 })).toHaveTextContent('Mes dossiers')
    expect(screen.getAllByText('Mes dossiers')).toHaveLength(1)
    expect(screen.queryByText(/mes véhicules|your cases/i)).toBeNull()
    expect(await screen.findByText(fr.accueil.listeVide)).toBeInTheDocument()
  })

  it('lists « Dossier du {date} » without the case status nor the case id', async () => {
    vi.spyOn(apiClient, 'listCases').mockResolvedValue({
      cases: [
        { case_id: 'aaaaaaaa-1111', case_status: 'IN_PROGRESS', created_at: '2026-10-23T09:20:00+00:00' },
        { case_id: 'bbbbbbbb-2222', case_status: 'WAITING_FOR_EXTERNAL_INFORMATION', created_at: null },
        { case_id: 'cccccccc-3333', case_status: 'OPEN', created_at: 'not-a-date' },
      ],
    })
    renderEntry()
    const links = await screen.findAllByRole('link', { name: /^Dossier/ })
    expect(links).toHaveLength(3)
    expect(links[0]).toHaveTextContent(/^Dossier du 23 octobre 2026 à \d{2}:\d{2}$/)
    expect(links[0]).toHaveAttribute('href', '/cases/aaaaaaaa-1111')
    expect(links[1]).toHaveTextContent(fr.accueil.dossierSansDate)
    expect(links[2]).toHaveTextContent(fr.accueil.dossierSansDate)
    const list = screen.getByRole('region', { name: 'Mes dossiers' })
    expect(list.textContent).not.toMatch(/IN_PROGRESS|WAITING_FOR_EXTERNAL_INFORMATION|OPEN|aaaaaaaa|Case /)
  })
})
