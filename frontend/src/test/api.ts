import { vi } from 'vitest'

type Handler = (req: Request) => Response | Promise<Response>
let handler: Handler = () => new Response('not mocked', { status: 500 })

/** Routes the app's API calls to a test handler. */
export function mockApi(h: Handler) {
  handler = h
}

// The API client keeps a reference to globalThis.fetch, so it is replaced before any test imports it.
globalThis.fetch = vi.fn((input: RequestInfo | URL, init?: RequestInit) =>
  Promise.resolve(handler(input instanceof Request ? input : new Request(input, init))),
)
