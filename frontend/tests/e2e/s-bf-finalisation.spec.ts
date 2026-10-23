import { type Page, type Request, expect, test } from '@playwright/test'
import { CONSENT_LABEL, ensureSignedIn, registerAndResolveVehicle, signIn } from './helpers'
import { fr } from '../../src/textes/fr'

// S. Finalisation B-F (BF-06 to BF-15) against the real assembly (PI, VIR in simulated mode, PGDR; fictitious
// values only). The notice fingerprint (BF-11) needs a kept result, hence the fake sorting transport: it is
// covered by the unit tests only.

const VIN = 'VF3XXXXXXXXXXXXXX'

function casePosts(page: Page): Request[] {
  const posts: Request[] = []
  page.on('request', (request) => {
    if (request.method() === 'POST' && /\/api\/cases$/.test(new URL(request.url()).pathname)) posts.push(request)
  })
  return posts
}

test('S1. titles, cases by date, no raw status, confidence level, methods first, « Vérifier un voyant »', async ({ page }) => {
  const caseId = await registerAndResolveVehicle(page, { vin: VIN })

  // Case page: no CPL status, a level without score, the method before any source identifier.
  await expect(page.getByRole('heading', { name: fr.dossier.titre })).toBeVisible()
  await expect(page.getByText(/Case status/)).toHaveCount(0)
  const details = page.getByRole('region', { name: 'Vehicle identity details' })
  await expect(details.getByText(/^Identification : .+ — niveau de confiance : .+$/)).toBeVisible()
  const view = await (await page.request.get(`/api/cases/${caseId}/vir`)).json()
  const shown = await details.innerText()
  expect(shown).not.toContain(String(view.confidence.score))
  expect(shown).not.toMatch(/provider-|driver_confirmation/)
  const row = details.getByRole('table', { name: 'Identified characteristics' }).getByRole('row', { name: /^Manufacturer/ })
  // A method label of C-METH (a VIN is read by the VIN decoder), never a source identifier.
  await expect(row).toContainText(new RegExp(Object.values(fr.vir.methode).join('|')))
  if (view.simulated) await expect(row).toContainText('simulé')
  const ids = row.getByTestId('source-ids')
  await expect(ids).toContainText('Identifiants des sources :')
  // Folded: the identifiers are not rendered until the detail is opened.
  expect(await row.innerText()).not.toContain('Identifiants des sources')
  await ids.getByText(fr.vehicule.detailsTechniques).click()
  expect(await row.innerText()).toContain('Identifiants des sources')
  await page.getByTestId('vir-score-details').getByText(fr.vehicule.detailsTechniques).click()
  await expect(page.getByText(fr.vehicule.score(String(view.confidence.score)))).toBeVisible()

  // Warning lights: « Vérifier un voyant », nothing about a photo or proposed images.
  const lights = page.getByRole('region', { name: 'Warning lights' })
  await expect(lights.getByRole('button', { name: 'Vérifier un voyant' })).toBeVisible()
  expect(await lights.innerText()).not.toMatch(/photo|images? propos|proposed/i)

  // Home: the provisional title, « Mes dossiers », each case by its date, without status or id.
  await page.goto('/')
  await expect(page).toHaveTitle('Voyants du tableau de bord')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(fr.global.nomApplication)
  await expect(page.getByRole('heading', { name: fr.accueil.listeTitre })).toBeVisible()
  const link = page.locator(`a[href="/cases/${caseId}"]`)
  await expect(link).toHaveText(/^Dossier du /)
  const list = await page.getByRole('region', { name: fr.accueil.listeTitre }).innerText()
  expect(list).not.toMatch(/OPEN|IN_PROGRESS|Case /)
  expect(list).not.toContain(caseId.slice(0, 8))
  expect(await page.locator('body').innerText()).not.toMatch(/diagnostic|Mes véhicules/i)
})

test('S2. BF-15: the screen after the identification never says « Véhicule identifié »', async ({ page }) => {
  await ensureSignedIn(page, 'A')
  await page.goto('/register')
  await page.getByRole('button', { name: 'Register' }).click()
  await page.getByLabel('VIN', { exact: true }).fill(VIN)
  await page.getByLabel('Registration country').selectOption('FR')
  await page.getByLabel(CONSENT_LABEL).check()
  const answered = page.waitForResponse((r) => r.request().method() === 'POST' && /\/api\/cases$/.test(r.url()))
  await page.getByRole('button', { name: 'Continue' }).click()
  const result = await (await answered).json()
  await expect(page.getByText(/^Résultat : /)).toBeVisible()
  await expect(page.getByText(/Véhicule identifié/)).toHaveCount(0)
  await expect(page.getByText(fr.identification.resultatOrigineNonIndiquee)).toBeVisible()
  if (result.vir_resolution_status === 'RESOLVED') {
    await expect(page.getByText(`Résultat : ${fr.identification.resultatDisponible}`)).toBeVisible()
  }
})

test('S3. BF-14: a country not covered gets its own message and no identification request', async ({ page }) => {
  const posts = casePosts(page)
  await ensureSignedIn(page, 'A')
  await page.goto('/register')
  await page.getByRole('button', { name: 'Register' }).click()
  await page.getByLabel('VIN', { exact: true }).fill(VIN)
  await expect(page.getByLabel('Registration country')).toHaveValue('')
  await page.getByLabel('Registration country').selectOption({ label: fr.identification.paysAutre })
  await expect(page.getByText(fr.identification.paysNonCouvert)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Continue' })).toHaveCount(0)
  await page.getByLabel('VIN', { exact: true }).press('Enter')
  await page.getByRole('link', { name: fr.commun.retourDossiers }).click()
  await expect(page.getByRole('heading', { name: fr.global.nomApplication })).toBeVisible()
  expect(posts).toHaveLength(0)
})

test('S4. BF-13: end of session with and without a prior session; no response from the service', async ({ page, browser }) => {
  // A first visit: the sign-in page, without the end-of-session message.
  const fresh = await browser.newContext()
  const freshPage = await fresh.newPage()
  await freshPage.goto('/')
  await expect(freshPage.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  await expect(freshPage.getByText(fr.session.terminee)).toHaveCount(0)
  await fresh.close()

  // A session that ends while in use: the sign-in page with C-SES-1.
  const caseId = await registerAndResolveVehicle(page, { vin: VIN })
  await page.context().clearCookies()
  // The case page's own reads may meet the 401 first; otherwise a refresh does.
  await page.getByRole('button', { name: 'Refresh' }).click({ timeout: 3000 }).catch(() => {})
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  await expect(page.getByRole('status')).toHaveText(fr.session.terminee)
  await signIn(page, 'A')
  await expect(page).toHaveURL(new RegExp(`/cases/${caseId}$`))

  // No response at all to the session check: C-RES-1, not the sign-in page; then a new check.
  await page.route('**/api/auth/session', (route) => route.abort('internetdisconnected'))
  await page.goto('/')
  await expect(page.getByRole('alert')).toContainText(fr.erreurReseau)
  await expect(page.getByRole('heading', { name: 'Sign in' })).toHaveCount(0)
  await page.unroute('**/api/auth/session')
  await page.getByRole('button', { name: fr.commun.reessayer }).click()
  await expect(page.getByRole('heading', { name: fr.global.nomApplication })).toBeVisible()

  // No response while in use: C-RES-1 instead of UNEXPECTED, and the session is not ended.
  await page.goto(`/cases/${caseId}`)
  await page.route('**/api/cases/*/notice-parcours', (route) => route.abort('internetdisconnected'))
  await page.getByRole('button', { name: fr.voyants.ouvrir }).click()
  await expect(page.getByRole('alert')).toHaveText(fr.erreurReseau)
  await expect(page.getByRole('heading', { name: fr.dossier.titre })).toBeVisible()
})
