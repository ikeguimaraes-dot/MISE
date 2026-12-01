import test from 'node:test'
import assert from 'node:assert/strict'
import { loadTs } from './helpers/load-ts.mjs'

const id = '11111111-1111-4111-8111-111111111111'
const business = loadTs('src/lib/business-registration.ts')
const json = { NextResponse: { json: (body, options) => ({ body, status: options?.status ?? 200 }) } }

function harness(kind, { role = 'admin', exists = true, failure = false, products = 0, children = 0, lookupFailure = false } = {}) {
  let dbCalls = 0
  const deletes = []
  const db = { schema() { return this }, from(table) {
    let deleting = false
    const filters = []
    return { select() { return this }, eq(key, value) { filters.push([key, value]); return this },
      delete() { deleting = true; deletes.push({ table, filters }); return this },
      async maybeSingle() { return { data: exists ? { id } : null, error: failure ? { code: '23503' } : null } },
      then(resolve) { return Promise.resolve({ count: table === 'ingredients' ? products : children, error: lookupFailure ? { message: 'unavailable' } : null }).then(resolve) },
    }
  } }
  const api = loadTs(`src/app/api/${kind === 'label' ? 'labels' : 'grupos'}/[id]/route.ts`, {
    'next/server': json,
    '@/lib/session': { getMiseSession: async () => role ? { role, employeeId: 'any-admin' } : null },
    '@/lib/business-registration': business,
    '@/lib/label-expiry': {},
    '@/lib/supabase/server': { createServiceClient: () => { dbCalls++; return db } },
  })
  return { remove: (value = id) => api.DELETE({}, { params: Promise.resolve({ id: value }) }), deletes, calls: () => dbCalls }
}

for (const kind of ['label', 'group']) {
  test(`${kind}: exige sessão admin antes de acessar o banco`, async () => {
    for (const role of [null, 'gerente', 'cozinheiro']) {
      const app = harness(kind, { role })
      assert.equal((await app.remove()).status, role ? 403 : 401)
      assert.equal(app.calls(), 0)
    }
    const invalid = harness(kind)
    assert.equal((await invalid.remove('invalid')).status, 400)
    assert.equal(invalid.calls(), 0)
  })

  test(`${kind}: qualquer admin apaga somente o ID solicitado e confirma a exclusão`, async () => {
    const app = harness(kind)
    const result = await app.remove()
    assert.equal(result.status, 200)
    assert.equal(result.body.id, id)
    assert.equal(result.body.deleted, true)
    assert.equal(app.deletes.length, 1)
    assert.equal(app.deletes[0].table, kind === 'label' ? 'labels' : 'groups')
    assert.deepEqual(app.deletes[0].filters, [['id', id]])
  })

  test(`${kind}: registro inexistente e falha no banco não retornam sucesso`, async () => {
    assert.equal((await harness(kind, { exists: false }).remove()).status, 404)
    const result = await harness(kind, { failure: true }).remove()
    assert.ok(result.status >= 400)
    assert.notEqual(result.body.deleted, true)
  })
}

test('grupo com produtos ou subgrupos não dispara exclusão em cascata', async () => {
  for (const options of [{ products: 1 }, { children: 1 }, { lookupFailure: true }]) {
    const app = harness('group', options)
    assert.equal((await app.remove()).status, options.lookupFailure ? 500 : 409)
    assert.equal(app.deletes.length, 0)
  }
})
