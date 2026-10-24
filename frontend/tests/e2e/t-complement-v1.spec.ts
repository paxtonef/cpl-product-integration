import { type Page, type Request, expect, test } from '@playwright/test'
import { CONSENT_LABEL, ensureSignedIn } from './helpers'
import { fr, nombreFr } from '../../src/textes/fr'

// T. Complément frontend V1 (R1 to R4) against the real assembly (PI, VIR in simulated mode, PGDR; fictitious
// values only). VIR is never faked: its failure is the real one (a VIN of 16 characters sent past the frontend's
// own check), and a lost answer is a real request whose response is dropped on its way back.

const VIN = 'VF3XXXXXXXXXXXXXX'
const PLATE = 'AB-123-CD'

function apiPosts(page: Page): Request[] {
  const posts: Request[] = []
  page.on('request', (request) => {
    if (request.method() === 'POST' && /\/api\/(vehicles|cases)$/.test(new URL(request.url()).pathname)) posts.push(request)
  })
  return posts
}

function paths(posts: Request[]): string[] {
  return posts.map((r) => `POST ${new URL(r.url()).pathname.replace('/api', '')}`)
}

async function openRegistration(page: Page) {
  await ensureSignedIn(page, 'A')
  await page.goto('/register')
  await expect(page.getByRole('heading', { name: 'Vehicle identity' })).toBeVisible()
}

async function caseCount(page: Page): Promise<number> {
  return (await (await page.request.get('/api/cases')).json()).cases.length
}

// What the driver reads without opening any folded detail.
async function mainText(page: Page, selector = 'main'): Promise<string> {
  return page.locator(selector).first().evaluate((element) => {
    const copy = element.cloneNode(true) as HTMLElement
    copy.querySelectorAll('details').forEach((d) => d.remove())
    return copy.textContent ?? ''
  })
}

test('T1. one screen: no call before the local checks and the consent; POST /vehicles then POST /cases; none for another country', async ({ page }) => {
  const posts = apiPosts(page)
  await openRegistration(page)
  await expect(page.getByRole('button', { name: 'Register' })).toHaveCount(0)
  await expect(page.getByText(fr.identification.consentementPrecision)).toBeVisible()
  await expect(page.getByLabel(CONSENT_LABEL)).not.toBeChecked()

  // Local checks, then the consent: nothing is sent.
  await page.getByRole('button', { name: "Lancer l'identification" }).click()
  await page.getByLabel('VIN', { exact: true }).fill('VF3XXXXXXXXXXXXX')
  await page.getByRole('button', { name: "Lancer l'identification" }).click()
  await expect(page.getByRole('alert')).toHaveText(fr.validation.vinLongueur)
  await page.getByLabel('VIN', { exact: true }).fill(VIN)
  await page.getByRole('button', { name: "Lancer l'identification" }).click()
  await expect(page.getByRole('alert')).toContainText(/registration country/i)
  await page.getByLabel('Registration country').selectOption('FR')
  await page.getByRole('button', { name: "Lancer l'identification" }).click()
  await expect(page.getByRole('alert')).toContainText('Votre accord est nécessaire')

  // Another country: its own message, nothing sent either.
  await page.getByLabel('Registration country').selectOption({ label: fr.identification.paysAutre })
  await expect(page.getByText(fr.identification.paysNonCouvert)).toBeVisible()
  await page.getByLabel('VIN', { exact: true }).press('Enter')
  expect(posts).toHaveLength(0)

  // France, the consent, one click: the vehicle is added, then identified with the asset_id received.
  await page.getByLabel('Registration country').selectOption('FR')
  await page.getByLabel(CONSENT_LABEL).check()
  const vehicleAnswer = page.waitForResponse((r) => r.request().method() === 'POST' && /\/api\/vehicles$/.test(r.url()))
  const caseAnswer = page.waitForResponse((r) => r.request().method() === 'POST' && /\/api\/cases$/.test(r.url()))
  await page.getByRole('button', { name: "Lancer l'identification" }).click()
  const vehicle = await (await vehicleAnswer).json()
  const result = await (await caseAnswer).json()
  expect(paths(posts)).toEqual(['POST /vehicles', 'POST /cases'])
  expect(posts[0].postData() ?? '').not.toContain(VIN)
  expect(posts[1].postDataJSON()).toMatchObject({ asset_id: vehicle.asset_id, consent: { external_lookup_allowed: true } })
  expect(result.asset_id).toBe(vehicle.asset_id)
  await expect(page.getByText(/^Résultat : /)).toBeVisible()
  await expect(page.getByText(fr.identification.resultatOrigineNonIndiquee)).toBeVisible()
})

test('T2. POST /cases answer lost: the retry reuses the vehicle and the keys, no other case; PI detail only folded', async ({ page }) => {
  const posts = apiPosts(page)
  await openRegistration(page)
  const before = await caseCount(page)
  let dropped = false
  await page.route('**/api/cases', async (route) => {
    if (!dropped && route.request().method() === 'POST') {
      dropped = true
      // The request reaches PI and is processed; only its answer is lost.
      await route.fetch()
      await route.abort('connectionreset')
      return
    }
    await route.continue()
  })
  await page.getByLabel('VIN', { exact: true }).fill(VIN)
  await page.getByLabel('Registration country').selectOption('FR')
  await page.getByLabel(CONSENT_LABEL).check()
  await page.getByRole('button', { name: "Lancer l'identification" }).click()
  await expect(page.getByRole('alert')).toHaveText(fr.erreurReseau)
  expect(await caseCount(page)).toBe(before + 1)

  const answered = page.waitForResponse((r) => r.request().method() === 'POST' && /\/api\/cases$/.test(r.url()))
  await page.getByRole('button', { name: "Lancer l'identification" }).click()
  const result = await (await answered).json()
  await expect(page.getByText(/^Résultat : /)).toBeVisible()
  expect(paths(posts)).toEqual(['POST /vehicles', 'POST /cases', 'POST /cases'])
  const [first, second] = [posts[1].postDataJSON(), posts[2].postDataJSON()]
  expect(second.asset_id).toBe(first.asset_id)
  expect(second.case_idempotency_key).toBe(first.case_idempotency_key)
  expect(second.request_id).toBe(first.request_id)
  // PI replayed the case already opened: none more.
  expect(await caseCount(page)).toBe(before + 1)

  test.info().annotations.push({ type: 'detail', description: String(result.detail) })
  if (result.detail) {
    const folded = page.getByTestId('detail-technique')
    await expect(folded).not.toHaveAttribute('open')
    expect(await mainText(page)).not.toContain(result.detail)
    await folded.getByText(fr.vehicule.detailsTechniques).click()
    await expect(folded).toContainText(result.detail)
  }
})

test('T3. a case left without a result stays readable, in French, and identifies its own vehicle again', async ({ page }) => {
  const posts = apiPosts(page)
  await openRegistration(page)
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
  await page.getByLabel('VIN', { exact: true }).fill(VIN)
  await page.getByLabel('Registration country').selectOption('FR')
  await page.getByLabel(CONSENT_LABEL).check()
  const failed = page.waitForResponse((r) => r.request().method() === 'POST' && /\/api\/cases$/.test(r.url()))
  await page.getByRole('button', { name: "Lancer l'identification" }).click()
  const failure = await (await failed).json()
  expect(failure.outcome).toBe('VIR_TECHNICAL_FAILURE')
  await expect(page.getByText(fr.identification.echec)).toBeVisible()

  await page.goto(`/cases/${failure.case_id}`)
  await expect(page.getByRole('heading', { name: fr.dossier.titre })).toBeVisible()
  await expect(page.getByText(fr.vehicule.aucunResultat)).toBeVisible()
  await expect(page.getByText('This item could not be found.')).toHaveCount(0)

  await page.getByRole('button', { name: 'Identifier à nouveau ce véhicule' }).click()
  await page.getByLabel("Registration number (if you don't have the VIN)").fill(PLATE)
  await page.getByLabel('Registration country').selectOption('FR')
  await page.getByLabel(CONSENT_LABEL).check()
  const again = page.waitForResponse((r) => r.request().method() === 'POST' && /\/api\/cases$/.test(r.url()))
  await page.getByRole('button', { name: "Lancer l'identification" }).click()
  const result = await (await again).json()
  await expect(page.getByText(/^Résultat : /)).toBeVisible()
  expect(paths(posts)).toEqual(['POST /vehicles', 'POST /cases', 'POST /cases'])
  expect(posts[2].postDataJSON().asset_id).toBe(failure.asset_id)
  expect(result.case_id).not.toBe(failure.case_id)
})

test('T4. case page: score with a French decimal comma, only folded; VIR limitations L-2/L-3 in French, any other as given', async ({ page }) => {
  for (const identifier of [{ vin: VIN }, { plate: PLATE }]) {
    await openRegistration(page)
    if ('vin' in identifier) await page.getByLabel('VIN', { exact: true }).fill(identifier.vin)
    else await page.getByLabel("Registration number (if you don't have the VIN)").fill(identifier.plate)
    await page.getByLabel('Registration country').selectOption('FR')
    await page.getByLabel(CONSENT_LABEL).check()
    const answered = page.waitForResponse((r) => r.request().method() === 'POST' && /\/api\/cases$/.test(r.url()))
    await page.getByRole('button', { name: "Lancer l'identification" }).click()
    const result = await (await answered).json()
    await page.getByRole('button', { name: 'Continue' }).click()
    await expect(page).toHaveURL(new RegExp(`/cases/${result.case_id}$`))
    const view = await (await page.request.get(`/api/cases/${result.case_id}/vir`)).json()
    const details = page.getByRole('region', { name: 'Vehicle identity details' })
    await expect(details.getByText(/^Identification : /)).toBeVisible()

    const score = nombreFr(view.confidence.score)
    if (!Number.isInteger(view.confidence.score)) {
      expect(await mainText(page)).not.toContain(score)
      expect(await mainText(page)).not.toContain(String(view.confidence.score))
    }
    await page.getByTestId('vir-score-details').getByText(fr.vehicule.detailsTechniques).click()
    await expect(page.getByText(fr.vehicule.score(score))).toBeVisible()

    const expected = (view.limitations as string[]).map((l) => fr.vir.limites[l] ?? l)
    if (expected.length > 0) {
      const items = await details.getByRole('region', { name: 'Limitations' }).getByRole('listitem').allTextContents()
      expect(items).toEqual(expected)
    }
    for (const l of view.limitations as string[]) {
      if (fr.vir.limites[l]) await expect(details.getByText(l, { exact: true })).toHaveCount(0)
    }
    test.info().annotations.push({ type: `limitations (${'vin' in identifier ? 'VIN' : 'plaque'})`, description: JSON.stringify(view.limitations) })
  }
})
