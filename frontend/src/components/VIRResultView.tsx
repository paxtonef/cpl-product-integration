import { useCallback, useEffect, useState } from 'react'
import { apiClient } from '../api/client'
import { ApiError, ApiErrorCategory } from '../api/errors'
import type { VIRConfirmable, VIRResolutionView } from '../api/types'
import { ErrorBanner } from './ErrorBanner'
import { fr, libelle, nombreFr } from '../textes/fr'

// The case's VIR result as PI-05 serves it (GET /cases/{id}/vir): VIR's own
// statuses, sources and values, shown as given. Nothing is computed here:
// no status, no confidence, no value. The providers' descriptive
// information stays apart from the identity. Refreshing reads the stored
// result again; it never starts a new lookup.

const FIELD_LABELS: Record<string, string> = {
  manufacturer: 'Manufacturer',
  brand: 'Brand',
  model: 'Model',
  generation: 'Generation',
  version: 'Version',
  variant: 'Variant',
  trim: 'Trim',
  model_year: 'Model year',
  first_registration_date: 'First registration date',
  cluster_type: 'Instrument cluster',
  drivetrain: 'Driven wheels',
  'production.year': 'Production year',
  'body.type': 'Body',
  'fuel.primary_type': 'Fuel',
  'engine.engine_code': 'Engine code',
  'engine.power_kw': 'Power (kW)',
  'engine.displacement_cc': 'Displacement (cc)',
  'engine.cylinders': 'Cylinders',
  'transmission.type': 'Gearbox type',
  'transmission.gears': 'Number of gears',
}

const VALUE_LABELS: Record<string, string> = {
  petrol: 'petrol', diesel: 'diesel', electric: 'electric', hybrid: 'hybrid', plug_in_hybrid: 'plug-in hybrid',
  lpg: 'LPG', cng: 'CNG', hydrogen: 'hydrogen', other: 'other', manual: 'manual', automatic: 'automatic',
  automated_manual: 'automated manual', cvt: 'continuously variable (CVT)', direct_drive: 'direct drive',
  front_wheel_drive: 'front-wheel drive', rear_wheel_drive: 'rear-wheel drive',
  all_wheel_drive: 'all-wheel drive (AWD)', four_wheel_drive: 'four-wheel drive (4WD)',
}

function fieldLabel(path: string): string {
  return FIELD_LABELS[path] ?? path
}

function show(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'string') return VALUE_LABELS[value] ?? value
  return String(value)
}

// A source is shown first by its method (C-METH), never by an invented name; its technical identifier stays in a
// folded detail (D-F10). Where the result gives only identifiers, the method is the one the same result gives for
// that identifier elsewhere, or is said not to be given.
type MethodOf = (sourceId: string) => string | null | undefined

function methodLabel(method: string | null | undefined): string {
  return method ? libelle(fr.vir.methode, method) : fr.vehicule.methodeNonIndiquee
}

function methodsOf(view: VIRResolutionView): MethodOf {
  const methods = new Map<string, string | null>()
  for (const field of view.fields) {
    for (const s of field.sources) if (s.method || !methods.has(s.source_id)) methods.set(s.source_id, s.method)
    for (const d of field.divergent) if (d.method || !methods.has(d.source_id)) methods.set(d.source_id, d.method)
  }
  return (sourceId) => methods.get(sourceId)
}

function provenance(ids: string[], methodOf: MethodOf): string {
  return [...new Set(ids.map((id) => methodLabel(methodOf(id))))].join(', ')
}

function SourceIds({ ids }: { ids: string[] }) {
  const unique = [...new Set(ids)]
  if (unique.length === 0) return null
  return (
    <details data-testid="source-ids">
      <summary>{fr.vehicule.detailsTechniques}</summary>
      {fr.vehicule.identifiantsSources(unique.join(', '))}
    </details>
  )
}

function ConfirmationField({
  caseId,
  entry,
  locked,
  methodOf,
  onChanged,
}: {
  caseId: string
  entry: VIRConfirmable
  locked: boolean
  methodOf: MethodOf
  onChanged: () => void
}) {
  const [value, setValue] = useState('')
  const [status, setStatus] = useState<'ready' | 'submitting'>('ready')
  const [error, setError] = useState<ApiError | null>(null)
  const label = fieldLabel(entry.field_path)
  const inputId = `confirm-${entry.field_path.replace(/\W/g, '-')}`

  function typed(): unknown {
    return entry.input_type === 'number' ? Number(value) : value
  }

  async function run(action: () => Promise<unknown>) {
    setError(null)
    setStatus('submitting')
    try {
      await action()
      setValue('')
      onChanged()
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError('UNEXPECTED', 'Something went wrong.', 500))
    } finally {
      setStatus('ready')
    }
  }

  const submitting = status === 'submitting'
  return (
    <fieldset>
      <legend>{label}</legend>
      {error && <ErrorBanner error={error} />}
      <p>
        Retained value: {show(entry.value)}
        {entry.status_label ? ` — ${entry.status_label}` : ''}
      </p>
      {entry.proposals.length > 0 && (
        <div>
          {fr.vehicule.proposeParSources}{' '}
          {entry.proposals.map((p) => `${show(p.value)} (${provenance(p.sources, methodOf)})`).join('; ')}
          <SourceIds ids={entry.proposals.flatMap((p) => p.sources)} />
        </div>
      )}
      {entry.confirmation && (
        <p>
          Your confirmation: {show(entry.confirmation.value)}{' '}
          {entry.confirmation.applied
            ? '(applied, not independently verified)'
            : '(kept apart, not applied: the sources give another value)'}
        </p>
      )}
      {!locked && (
        <div>
          <label htmlFor={inputId}>Your value for {label}</label>
          {entry.choices ? (
            <select id={inputId} value={value} onChange={(event) => setValue(event.target.value)} disabled={submitting}>
              <option value="" disabled>
                Choose…
              </option>
              {entry.choices.map((choice) => (
                <option key={choice} value={choice}>
                  {show(choice)}
                </option>
              ))}
            </select>
          ) : (
            <input
              id={inputId}
              type={entry.input_type === 'number' ? 'number' : 'text'}
              value={value}
              onChange={(event) => setValue(event.target.value)}
              disabled={submitting}
            />
          )}
          {entry.confirmation ? (
            <>
              <button
                type="button"
                disabled={submitting || !value}
                onClick={() => run(() => apiClient.correctVIRField(caseId, entry.field_path, typed()))}
              >
                Correct
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => run(() => apiClient.withdrawVIRField(caseId, entry.field_path))}
              >
                Withdraw
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={submitting || !value}
              onClick={() => run(() => apiClient.confirmVIRField(caseId, entry.field_path, typed()))}
            >
              Confirm
            </button>
          )}
        </div>
      )}
    </fieldset>
  )
}

export function VIRResultView({ caseId, onChanged }: { caseId: string; onChanged?: () => void }) {
  const [view, setView] = useState<VIRResolutionView | null>(null)
  const [error, setError] = useState<ApiError | null>(null)

  const load = useCallback(() => {
    setError(null)
    apiClient
      .getCaseVIR(caseId)
      .then(setView)
      .catch((err) => setError(err instanceof ApiError ? err : new ApiError('UNEXPECTED', 'Something went wrong.', 500)))
  }, [caseId])

  useEffect(() => {
    load()
  }, [load])

  // A case without any VIR result (a failed identification leaves one) stays readable: it says so, in French, and the
  // case page offers to identify its vehicle again (R1).
  if (error?.category === ApiErrorCategory.NOT_FOUND) {
    return (
      <section aria-label="Vehicle identity details">
        <p role="status">{fr.vehicule.aucunResultat}</p>
      </section>
    )
  }
  if (error) return <ErrorBanner error={error} />
  if (!view) {
    return (
      <div role="status" aria-busy="true">
        Loading the vehicle identity…
      </div>
    )
  }

  function changed() {
    load()
    onChanged?.()
  }

  const methodOf = methodsOf(view)

  return (
    <section aria-label="Vehicle identity details">
      <h2>Vehicle identity</h2>
      {/* A level, never a certainty, and no numeric score in the main view (D-F06): the score stays in the data,
          in the folded detail. */}
      <p>
        <strong>
          {fr.vehicule.resume(libelle(fr.vir.statut, view.resolution_status), libelle(fr.vir.confiance, view.confidence.level))}
        </strong>
      </p>
      <details data-testid="vir-score-details">
        <summary>{fr.vehicule.detailsTechniques}</summary>
        {fr.vehicule.score(nombreFr(view.confidence.score))}
      </details>
      {view.registration_country && <p>Registration country: {view.registration_country}</p>}
      {view.simulated && (
        <p role="note">These are simulated or test data: they do not come from a confirmed provider lookup.</p>
      )}
      <p>
        Exact factory configuration: {view.exact_factory_configuration_known ? 'established' : 'not established'}
      </p>
      <button type="button" onClick={load}>
        Refresh
      </button>
      <p>Refreshing reads the stored result again; it does not consult any provider.</p>

      <table aria-label="Identified characteristics">
        <thead>
          <tr>
            <th>Characteristic</th>
            <th>Value</th>
            <th>Status</th>
            <th>Sources</th>
          </tr>
        </thead>
        <tbody>
          {view.fields.map((field) => (
            <tr key={field.field_path}>
              <td>{fieldLabel(field.field_path)}</td>
              <td>{show(field.value)}</td>
              <td>{field.status_label ?? '—'}</td>
              <td>
                {field.sources.map((s) => `${methodLabel(s.method)}${s.simulated ? fr.vehicule.simule : ''}`).join(' ; ') ||
                  '—'}
                {field.divergent.map((d) => (
                  <span key={`${d.source_id}-${String(d.value)}`}>
                    {' '}
                    Other value: {show(d.value)} ({methodLabel(d.method)})
                  </span>
                ))}
                {field.consulted_without_value.length > 0 &&
                  ` ${fr.vehicule.consulteSansValeur} ${provenance(field.consulted_without_value, methodOf)}`}
                <SourceIds
                  ids={[
                    ...field.sources.map((s) => s.source_id),
                    ...field.divergent.map((d) => d.source_id),
                    ...field.consulted_without_value,
                  ]}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <section aria-label="Unknown">
        <h3>Unknown</h3>
        {view.unknown_fields.length === 0 ? (
          <p>None.</p>
        ) : (
          <ul>
            {view.unknown_fields.map((f) => (
              <li key={f}>{fieldLabel(f)}</li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label="Contradictions">
        <h3>Contradictions</h3>
        {view.contradictions.length === 0 ? (
          <p>None.</p>
        ) : (
          <ul>
            {view.contradictions.map((c) => (
              <li key={c.field_path}>
                {fieldLabel(c.field_path)} ({libelle(fr.vir.gravite, c.severity)}):{' '}
                {c.values.map((v) => `${show(v.value)} (${provenance([v.source_id], methodOf)})`).join(' / ')}
                <SourceIds ids={c.values.map((v) => v.source_id)} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {view.alternative_candidates.length > 0 && (
        <section aria-label="Other candidates">
          <h3>Other candidates</h3>
          <ul>
            {view.alternative_candidates.map((c) => (
              <li key={c.candidate_id}>
                {provenance(c.source_ids, methodOf)} — differs on: {c.conflicting_fields.map(fieldLabel).join(', ') || '—'}
                <SourceIds ids={c.source_ids} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {view.excluded_candidates.length > 0 && (
        <section aria-label="Candidates set aside">
          <h3>Candidates set aside</h3>
          <ul>
            {view.excluded_candidates.map((x, index) => (
              <li key={`${x.field_path}-${index}`}>
                {x.reason_label || libelle(fr.vir.motifEcart, x.reason)}: {fieldLabel(x.field_path)} —{' '}
                {fr.vehicule.ecarte(show(x.declared_value), x.declaration_verified, show(x.candidate_value))} (
                {provenance(x.source_ids, methodOf)})
                <SourceIds ids={x.source_ids} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-label="Information supplied by the providers">
        <h3>Information supplied by the providers (not part of the identity)</h3>
        {view.descriptive_info.length === 0 ? (
          <p>None.</p>
        ) : (
          <ul>
            {view.descriptive_info.map((d) => (
              <li key={`${d.source_id}-${d.provider_field}`}>
                {d.label}: {d.value}
                {d.unit ? ` ${d.unit}` : ''} ({provenance([d.source_id], methodOf)}
                {d.simulated ? fr.vehicule.simule : ''})
                <SourceIds ids={[d.source_id]} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {view.limitations.length > 0 && (
        <section aria-label="Limitations">
          <h3>Limitations</h3>
          <ul>
            {/* L-2 and L-3 translated by exact match (R4); any other limitation, L-1 included, as VIR gives it. */}
            {view.limitations.map((l) => (
              <li key={l}>{libelle(fr.vir.limites, l)}</li>
            ))}
          </ul>
        </section>
      )}

      <section aria-label="Confirm what you know">
        <h3>Confirm what you know</h3>
        {view.confirmations_locked ? (
          <p>A diagnostic has started for this case: the vehicle identity can no longer be changed here.</p>
        ) : (
          <p>
            A value you confirm is recorded as yours, without independent verification. It never replaces a value
            given by a source and never raises the confidence.
          </p>
        )}
        {view.confirmations.map((entry) => (
          <ConfirmationField
            key={entry.field_path}
            caseId={caseId}
            entry={entry}
            locked={view.confirmations_locked}
            methodOf={methodOf}
            onChanged={changed}
          />
        ))}
      </section>
    </section>
  )
}
