// Normalizes PI-05's real ProductAPIError body shape ({error_category, message, ...extra})
// into one typed ApiError. Mirrors src/product_integration/api/errors.py's
// ProductAPIErrorCategory exactly — no category invented here.

export const ApiErrorCategory = {
  NOT_FOUND: 'NOT_FOUND',
  CROSS_RESOURCE_MISMATCH: 'CROSS_RESOURCE_MISMATCH',
  AUTHORITY_REJECTION: 'AUTHORITY_REJECTION',
  CONFLICT: 'CONFLICT',
  VIR_TECHNICAL_FAILURE: 'VIR_TECHNICAL_FAILURE',
  VIR_NON_RESOLUTION: 'VIR_NON_RESOLUTION',
  PGDR_TECHNICAL_FAILURE: 'PGDR_TECHNICAL_FAILURE',
  CPL_PERSISTENCE_FAILURE: 'CPL_PERSISTENCE_FAILURE',
  CASE_ORCHESTRATION_FAILURE: 'CASE_ORCHESTRATION_FAILURE',
  PROCESS_LOCAL_STATE_UNAVAILABLE: 'PROCESS_LOCAL_STATE_UNAVAILABLE',
  AUTHENTICATION_REQUIRED: 'AUTHENTICATION_REQUIRED',
  CSRF_REJECTED: 'CSRF_REJECTED',
  PASSWORD_CHANGE_REFUSED: 'PASSWORD_CHANGE_REFUSED',
  PASSWORD_POLICY: 'PASSWORD_POLICY',
  CONSENT_REQUIRED: 'CONSENT_REQUIRED',
  INVALID_REQUEST: 'INVALID_REQUEST',
  CLARIFICATION_REFUSED: 'CLARIFICATION_REFUSED',
  VIR_INPUT_REFUSED: 'VIR_INPUT_REFUSED',
  VIR_RESULT_NOT_KEPT: 'VIR_RESULT_NOT_KEPT',
  MEDIA_NOT_KEPT: 'MEDIA_NOT_KEPT',
  UNEXPECTED: 'UNEXPECTED',
} as const

export type ApiErrorCategoryValue = (typeof ApiErrorCategory)[keyof typeof ApiErrorCategory]

// Client-side-only category, never returned by PI-05: the request got no
// response at all (fetch rejected: network down, service unreachable). Kept
// apart from UNEXPECTED and from a 401, which is an answer of the service.
export const NETWORK_FAILURE_CATEGORY = 'NETWORK_FAILURE'

export class ApiError extends Error {
  readonly category: string
  readonly status: number
  readonly extra: Record<string, unknown>

  constructor(category: string, message: string, status: number, extra: Record<string, unknown> = {}) {
    super(message)
    this.category = category
    this.status = status
    this.extra = extra
  }
}

export function networkError(): ApiError {
  return new ApiError(NETWORK_FAILURE_CATEGORY, 'No response from the service.', 0)
}

export function isNetworkError(err: unknown): boolean {
  return err instanceof ApiError && err.category === NETWORK_FAILURE_CATEGORY
}

export async function toApiError(response: Response): Promise<ApiError> {
  let body: Record<string, unknown> = {}
  try {
    body = await response.json()
  } catch {
    // response had no JSON body at all — genuinely unexpected, never invent backend detail
  }
  const category = typeof body.error_category === 'string' ? body.error_category : ApiErrorCategory.UNEXPECTED
  const message = typeof body.message === 'string' ? body.message : 'Something went wrong.'
  const { error_category: _c, message: _m, ...extra } = body
  return new ApiError(category, message, response.status, extra)
}
