import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { apiClient } from '../api/client'
import { ApiError } from '../api/errors'
import { ErrorBanner } from '../components/ErrorBanner'
import { VIRResolutionPanel, VIR_TECHNICAL_FAILURE } from '../components/VIRResolutionPanel'
import type { CaseVIRResponse } from '../api/types'
import { fr } from '../textes/fr'

// VIR refuses a VIN whose trimmed length is not 17 (VIR resolution.py, VIR-IN-003); its characters are left
// to VIR.
const VIN_LENGTH = 17

// VIR V1 resolves only for a registration country chosen explicitly by the
// user (VIR's countries.yaml: France is the only enabled one); never preselected
// nor deduced here.
const REGISTRATION_COUNTRIES = [{ code: 'FR', label: 'France' }]
// A vehicle registered elsewhere is never declared as French: this choice is never sent, and no identification is
// requested for it (Q-E06).
const OTHER_COUNTRY = 'OTHER'

interface Vehicle {
  contactId: string
  assetId: string
}

// The keys of one identification request. A new attempt of the same request (same vehicle, same identifiers, same
// country) after an error left without answer reuses them, so PI replays what it may already have created instead
// of opening another case; any other request gets new ones.
interface PendingAttempt {
  signature: string
  requestId: string
  caseIdempotencyKey: string
}

// Path A only (D-F03, option B). Without a vehicle yet (new identification from the cases), the vehicle is added
// (POST /vehicles) only once the form is valid and the consent given, then identified (POST /cases), on one
// submission. Its asset_id is kept: a new attempt, or a new identification after a failure, never adds it again.
// With the vehicle of a case, only POST /cases is sent, with that asset_id.
export function StartCaseForm({ contactId, assetId }: { contactId?: string; assetId?: string }) {
  const [vehicle, setVehicle] = useState<Vehicle | null>(contactId && assetId ? { contactId, assetId } : null)
  // The same keys for every attempt to add this vehicle: an attempt after a lost answer gets the same vehicle back.
  const [vehicleSeed] = useState(() => crypto.randomUUID())
  const pendingAttempt = useRef<PendingAttempt | null>(null)
  const [vin, setVin] = useState('')
  const [registrationNumber, setRegistrationNumber] = useState('')
  const [registrationCountry, setRegistrationCountry] = useState('')
  const [consent, setConsent] = useState(false)
  const [status, setStatus] = useState<'ready' | 'submitting'>('ready')
  const [error, setError] = useState<ApiError | null>(null)
  const [result, setResult] = useState<CaseVIRResponse | null>(null)
  const navigate = useNavigate()

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)
    // A country not covered: its own message is already shown, and nothing is sent.
    if (registrationCountry === OTHER_COUNTRY) return
    if (!vin.trim() && !registrationNumber.trim()) {
      setError(new ApiError('VALIDATION', 'Please enter a VIN or a registration number.', 422))
      return
    }
    if (vin.trim() && vin.trim().length !== VIN_LENGTH) {
      setError(new ApiError('VALIDATION', fr.validation.vinLongueur, 422))
      return
    }
    if (!registrationCountry) {
      setError(new ApiError('VALIDATION', 'Please choose the registration country.', 422))
      return
    }
    if (!consent) {
      setError(new ApiError('VALIDATION', 'Your consent is needed before your VIN or registration number is looked up.', 422))
      return
    }
    setStatus('submitting')
    let target = vehicle
    if (!target) {
      try {
        const added = await apiClient.registerVehicle({
          contact_idempotency_key: `contact-${vehicleSeed}`,
          asset_idempotency_key: `asset-${vehicleSeed}`,
        })
        if (added.outcome !== 'SUCCESS' || !added.contact_id || !added.asset_id) {
          setError(new ApiError('CONFLICT', added.detail ?? 'Registration could not be completed.', 409))
          setStatus('ready')
          return
        }
        target = { contactId: added.contact_id, assetId: added.asset_id }
        setVehicle(target)
      } catch (err) {
        setError(err instanceof ApiError ? err : new ApiError('UNEXPECTED', 'Something went wrong.', 500))
        setStatus('ready')
        return
      }
    }
    const request = {
      vin: vin.trim() || null,
      registration_number: registrationNumber.trim() || null,
      registration_country_code: registrationCountry,
    }
    const signature = JSON.stringify([target.assetId, request])
    if (pendingAttempt.current?.signature !== signature) {
      pendingAttempt.current = { signature, requestId: crypto.randomUUID(), caseIdempotencyKey: crypto.randomUUID() }
    }
    const attempt = pendingAttempt.current
    try {
      const response = await apiClient.startCaseVIR({
        contact_id: target.contactId,
        asset_id: target.assetId,
        request_id: attempt.requestId,
        ...request,
        consent: { external_lookup_allowed: consent },
        case_idempotency_key: attempt.caseIdempotencyKey,
      })
      // PI answered: whatever it did is known, and the next request is a new one.
      pendingAttempt.current = null
      if (!response.case_id) {
        setError(new ApiError('CPL_PERSISTENCE_FAILURE', response.detail ?? 'Could not start your case.', 502))
        setStatus('ready')
        return
      }
      // The plate and the VIN are not kept once the lookup is done: a new attempt asks for them again.
      setVin('')
      setRegistrationNumber('')
      setResult(response)
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError('UNEXPECTED', 'Something went wrong.', 500))
      setStatus('ready')
    }
  }

  function startAgain() {
    // Same vehicle (same asset_id), new lookup: the identifiers and the consent are asked for again.
    setResult(null)
    setConsent(false)
    setError(null)
    setStatus('ready')
  }

  if (result?.case_id) {
    if (result.outcome === VIR_TECHNICAL_FAILURE) {
      // No VIR result was recorded: the case page would show none, so it is not offered here.
      return (
        <div>
          <VIRResolutionPanel result={result} />
          <button type="button" onClick={startAgain}>
            {fr.identification.recommencer}
          </button>
          <p>
            <Link to="/">{fr.commun.retourDossiers}</Link>
          </p>
        </div>
      )
    }
    return (
      <div>
        <VIRResolutionPanel result={result} />
        <button type="button" onClick={() => navigate(`/cases/${result.case_id}`)}>
          Continue
        </button>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} aria-label="Vehicle identity">
      <h2>Vehicle identity</h2>
      {error && <ErrorBanner error={error} />}
      <div>
        <label htmlFor="vin">VIN</label>
        <input id="vin" value={vin} onChange={(event) => setVin(event.target.value)} disabled={status === 'submitting'} />
      </div>
      <div>
        <label htmlFor="registrationNumber">Registration number (if you don't have the VIN)</label>
        <input
          id="registrationNumber"
          value={registrationNumber}
          onChange={(event) => setRegistrationNumber(event.target.value)}
          disabled={status === 'submitting'}
        />
      </div>
      <div>
        <label htmlFor="registrationCountry">Registration country</label>
        <select
          id="registrationCountry"
          value={registrationCountry}
          onChange={(event) => setRegistrationCountry(event.target.value)}
          disabled={status === 'submitting'}
        >
          <option value="" disabled>
            Choose…
          </option>
          {REGISTRATION_COUNTRIES.map((country) => (
            <option key={country.code} value={country.code}>
              {country.label}
            </option>
          ))}
          <option value={OTHER_COUNTRY}>{fr.identification.paysAutre}</option>
        </select>
      </div>
      {registrationCountry === OTHER_COUNTRY ? (
        // The only way out offered is the one that exists: back to the cases.
        <div role="status">
          <p>{fr.identification.paysNonCouvert}</p>
          <p>
            <Link to="/">{fr.commun.retourDossiers}</Link>
          </p>
        </div>
      ) : (
        <>
          <div>
            <input
              id="externalLookupConsent"
              type="checkbox"
              checked={consent}
              onChange={(event) => setConsent(event.target.checked)}
              disabled={status === 'submitting'}
            />
            <label htmlFor="externalLookupConsent">{fr.identification.consentement}</label>
            <p>{fr.identification.consentementPrecision}</p>
          </div>
          {/* The single button of path A (D-F03): its label is ratified provisionally (A1). */}
          <button type="submit" disabled={status === 'submitting'}>
            {status === 'submitting' ? fr.identification.boutonEnCours : fr.identification.bouton}
          </button>
        </>
      )}
    </form>
  )
}

// A new vehicle, added and identified on one screen (D-F03): no separate registration screen.
export function Registration() {
  return (
    <main>
      <StartCaseForm />
    </main>
  )
}
