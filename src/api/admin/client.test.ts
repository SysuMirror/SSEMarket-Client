import assert from 'node:assert/strict'
import test from 'vitest'

const values = new Map<string, string>([
  ['sse_admin_token', 'admin-jwt'],
  ['token', 'normal-user-jwt'],
])
Object.defineProperty(globalThis, 'localStorage', {
  value: {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  },
})

const { adminRequest, AdminApiError } = await import('./client')

test('admin requests send only the admin JWT and unwrap code=200 data', async () => {
  let seenUrl = ''
  let seenAuthorization = ''
  globalThis.fetch = async (input, init) => {
    seenUrl = String(input)
    seenAuthorization = String(new Headers(init?.headers).get('Authorization'))
    return new Response(JSON.stringify({ code: 200, data: { ok: true }, msg: 'ok' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  const result = await adminRequest<{ ok: boolean }>('/auth/admininfo', { method: 'GET' })
  assert.deepEqual(result, { ok: true })
  assert.equal(seenUrl, '/auth/admininfo')
  assert.equal(seenAuthorization, 'Bearer admin-jwt')
  assert.equal(seenAuthorization.includes('normal-user-jwt'), false)
})

test('legacy HTTP 200 body.code=400 is rejected', async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({ code: 400, data: null, msg: 'legacy failure' }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })

  await assert.rejects(
    adminRequest('/auth/admin/features', { method: 'GET' }),
    (error: unknown) => error instanceof AdminApiError && error.code === 400 && error.message === 'legacy failure',
  )
})
