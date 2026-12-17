import createClient, { type Middleware } from 'openapi-fetch'
import type { components, paths } from './schema'

export type Schemas = components['schemas']

const STAFF_KEY = 'staffId'

export function getStaffId(): string | null {
  return localStorage.getItem(STAFF_KEY)
}

export function setStaffId(id: number | null): void {
  if (id === null) localStorage.removeItem(STAFF_KEY)
  else localStorage.setItem(STAFF_KEY, String(id))
}

/** Error from the API with the user-facing Spanish message it sent. */
export class ApiError extends Error {
  readonly status: number
  readonly code: string | null

  constructor(status: number, message: string, code: string | null = null) {
    super(message)
    this.status = status
    this.code = code
  }
}

const withStaff: Middleware = {
  onRequest({ request }) {
    const staffId = getStaffId()
    if (staffId) request.headers.set('X-Staff-Id', staffId)
    return request
  },
}

// Absolute base so requests also resolve outside a browser page (tests).
export const api = createClient<paths>({ baseUrl: globalThis.location?.origin ?? '' })
api.use(withStaff)

function messageFrom(error: unknown, status: number): { message: string; code: string | null } {
  if (error && typeof error === 'object' && 'detail' in error) {
    const { detail, code } = error as { detail: unknown; code?: unknown }
    if (typeof detail === 'string') return { message: detail, code: typeof code === 'string' ? code : null }
    if (status === 422) return { message: 'Hay datos que no son válidos. Revisa el formulario.', code: 'validation' }
  }
  if (status >= 500) return { message: 'El servidor tuvo un problema. Intenta de nuevo en un momento.', code: null }
  return { message: 'No se pudo completar la acción.', code: null }
}

/** Unwraps an openapi-fetch result: returns data or throws an ApiError. */
export async function unwrap<T>(
  call: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<T> {
  let result: { data?: T; error?: unknown; response: Response }
  try {
    result = await call
  } catch {
    throw new ApiError(0, 'Sin conexión con el servidor. Revisa tu red e intenta de nuevo.')
  }
  const { data, error, response } = result
  if (error !== undefined || !response.ok) {
    const { message, code } = messageFrom(error, response.status)
    throw new ApiError(response.status, message, code)
  }
  return data as T
}
