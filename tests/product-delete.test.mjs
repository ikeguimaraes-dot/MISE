import test from 'node:test'
import assert from 'node:assert/strict'
import { loadTs } from './helpers/load-ts.mjs'
const id = '11111111-1111-4111-8111-111111111111'
const business = loadTs('src/lib/business-registration.ts')
function harness({ role = 'admin', exists = true, fail = false } = {}) {
  let changes, table, touched = false
  const query = { update(value) { changes = value; return this }, eq(key, value) { assert.equal(key, 'id'); assert.equal(value, id); return this }, select() { return this }, maybeSingle: async () => ({ data: exists ? { id } : null, error: fail ? {} : null }) }
  const api = loadTs('src/app/api/produtos/[id]/route.ts', {
    'next/server': { NextResponse: { json: (body, init) => ({ body, status: init?.status ?? 200 }) } },
    '@/lib/session': { requireMiseRole: async allowed => allowed.includes(role) ? { role } : null },
    '@/lib/supabase/server': { createServiceClient: () => { touched = true; return { from: value => { table = value; return query } } } },
    '@/lib/business-registration': business, '@/lib/product-registration-server': { saveProduct: () => {} },
  })
  return { remove: value => api.DELETE({}, { params: Promise.resolve({ id: value ?? id }) }), touched: () => touched, changes: () => changes, table: () => table }
}

test('apagar produto é restrito a admin, inclusive na API', async () => {
  for (const role of ['cozinheiro', 'gerente', '']) {
    const app = harness({ role })
    assert.equal((await app.remove()).status, 403)
    assert.equal(app.touched(), false)
  }
  const app = harness()
  assert.equal((await app.remove('invalido')).status, 400)
  assert.equal(app.touched(), false)
})

test('exclusão remove do catálogo ativo e preserva vínculo com etiquetas e estoque', async () => {
  const app = harness(), result = await app.remove()
  assert.equal(result.status, 200)
  assert.equal(result.body.deleted, true)
  assert.equal(result.body.id, id)
  assert.equal(app.table(), 'ingredients')
  assert.equal(JSON.stringify(app.changes()), '{"ativo":false}')
  assert.equal((await harness({ exists: false }).remove()).status, 404)
  assert.equal((await harness({ fail: true }).remove()).status, 500)
})
