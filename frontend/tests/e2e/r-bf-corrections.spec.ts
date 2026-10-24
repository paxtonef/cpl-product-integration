import { type Page, type Request, expect, test } from '@playwright/test'
import { CONSENT_LABEL, ensureSignedIn, registerAndResolveVehicle } from './helpers'
import { fr } from '../../src/textes/fr'

// R. Corrections B-F against the real assembly (PI, VIR in simulated mode, PGDR; fictitious values only).
// VIR is never faked here: its failure is the real one, caused by a VIN of 16 characters sent past the
// frontend's own check by rewriting the outgoing request.

const VIN = 'VF3XXXXXXXXXXXXXX'
const PLATE = 'AB-123-CD'

function casePosts(page: Page): Request[] {
  const posts: Request[] = []
  page.on('request', (request) => {
    if (request.method() === 'POST' && /\/api\/cases$/.test(new URL(request.url()).pathname)) posts.push(request)
  })
  return posts
}

async function openStartForm(page: Page) {
  await ensureSignedIn(page, 'A')
  await page.goto('/register')
  await expect(page.getByRole('heading', { name: 'Vehicle identity' })).toBeVisible()
}

async function fillForm(page: Page, { vin, plate }: { vin?: string; plate?: string }) {
  if (vin) await page.getByLabel('VIN', { exact: true }).fill(vin)
  if (plate) await page.getByLabel("Registration number (if you don't have the VIN)").fill(plate)
  await page.getByLabel('Registration country').selectOption('FR')
  await page.getByLabel(CONSENT_LABEL).check()
}

async function storedNothing(page: Page) {
  const stored = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie]))
  expect(stored).not.toContain(VIN)
  expect(stored).not.toContain(PLATE)
}

test('R1. a VIN of the wrong length is refused before any call', async ({ page }) => {
  const posts = casePosts(page)
  await openStartForm(page)
  await fillForm(page, { vin: 'VF3XXXXXXXXXXXXX' })
  await page.getByRole('button', { name: "Lancer l'identification" }).click()
  await expect(page.getByRole('alert')).toHaveText(fr.validation.vinLongueur)
  expect(posts).toHaveLength(0)
})

test('R2. after a real VIR failure: detail only folded, no continuation, a new identification of the same vehicle', async ({ page }) => {
  const posts = casePosts(page)
  await openStartForm(page)
  let rewritten = false
  await page.route('**/api/cases', async (route) => {
    if (!rewritten && route.request().method() === 'POST') {
      rewritten = true
      const body = route.request().postDataJSON()
      await route.continue({ postData: JSON.stringify({ ...body, vin: body.vin.slice(0, 16) }) })
      return
    }
    await route.continue()
  })
  await fillForm(page, { vin: VIN })
  const failed = page.waitForResponse((r) => r.request().method() === 'POST' && /\/api\/cases$/.test(r.url()))
  await page.getByRole('button', { name: "Lancer l'identification" }).click()
  const failure = await (await failed).json()
  expect(failure.outcome).toBe('VIR_TECHNICAL_FAILURE')
  expect(failure.detail).toBeTruthy()
  // A4: neither the identifier sent nor an address of the service in what the driver can unfold.
  expect(failure.detail).not.toContain(VIN.slice(0, 16))
  expect(failure.detail).not.toMatch(/https?:|\/v1\/|127\.0\.0\.1|localhost/)

  await expect(page.getByText(fr.identification.echec)).toBeVisible()
  // A4 (amends BF-02): PI's detail, as given, only in the folded « Détails techniques ».
  const folded = page.getByTestId('detail-technique')
  await expect(folded).not.toHaveAttribute('open')
  // The value is a text node of the <details> itself (its summary stays visible): read the page without it.
  const outsideFolded = await page.locator('main').first().evaluate((element) => {
    const copy = element.cloneNode(true) as HTMLElement
    copy.querySelectorAll('details').forEach((d) => d.remove())
    return copy.textContent ?? ''
  })
  expect(outsideFolded).not.toContain(failure.detail)
  await folded.getByText(fr.vehicule.detailsTechniques).click()
  await expect(folded).toContainText(failure.detail)
  await expect(page.getByRole('button', { name: 'Continue' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: fr.commun.retourDossiers })).toBeVisible()
  // The case page of the failed case has no VIR result to show (what "Continue" used to lead to).
  expect((await page.request.get(`/api/cases/${failure.case_id}/vir`)).status()).toBe(404)
  await storedNothing(page)

  await page.getByRole('button', { name: fr.identification.recommencer }).click()
  await expect(page.getByLabel('VIN', { exact: true })).toHaveValue('')
  await expect(page.getByLabel(CONSENT_LABEL)).not.toBeChecked()
  await fillForm(page, { plate: PLATE })
  await page.getByRole('button', { name: "Lancer l'identification" }).click()
  await expect(page.getByText(/^Résultat : /)).toBeVisible()
  expect(posts).toHaveLength(2)
  expect(posts[1].postDataJSON().asset_id).toBe(posts[0].postDataJSON().asset_id)
  await storedNothing(page)

  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByRole('heading', { name: fr.dossier.titre })).toBeVisible()
})

test('R3. from the case page: a new identification of the same vehicle, its result shown as given', async ({ page }) => {
  const caseId = await registerAndResolveVehicle(page, { vin: VIN })
  await expect(page.getByRole('heading', { name: fr.dossier.titre })).toBeVisible()
  const original = await (await page.request.get(`/api/cases/${caseId}`)).json()

  const posts = casePosts(page)
  await page.getByRole('button', { name: fr.identification.recommencer }).click()
  await expect(page.getByText(fr.identification.recommencerExplication)).toBeVisible()
  await fillForm(page, { plate: PLATE })
  const answered = page.waitForResponse((r) => r.request().method() === 'POST' && /\/api\/cases$/.test(r.url()))
  await page.getByRole('button', { name: "Lancer l'identification" }).click()
  const result = await (await answered).json()
  expect(posts).toHaveLength(1)
  expect(posts[0].postDataJSON().asset_id).toBe(original.asset_id)
  expect(result.asset_id).toBe(original.asset_id)
  expect(result.case_id).not.toBe(caseId)
  await expect(page.getByText(/^Résultat : /)).toBeVisible()
  await expect(page.getByText(result.vir_resolution_status, { exact: true })).toHaveCount(0)
  await storedNothing(page)

  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page).toHaveURL(new RegExp(`/cases/${result.case_id}$`))
  await expect(page.getByRole('heading', { name: fr.dossier.titre })).toBeVisible()
})
