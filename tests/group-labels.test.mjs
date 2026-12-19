import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import * as jsx from 'react/jsx-runtime'
import { renderToStaticMarkup } from 'react-dom/server'
import { loadTs } from './helpers/load-ts.mjs'
const id = n => `11111111-1111-4111-8111-${String(n).padStart(12, '0')}`
const business = loadTs('src/lib/business-registration.ts')
const rules = loadTs('src/lib/shelf-life.ts', {}, { NEXT_PUBLIC_MISE_WORKSPACE_BADGE: 'MAZA' })
const expiry = loadTs('src/lib/label-expiry.ts', { '@/lib/shelf-life': rules })
const cart = { MAX_CART_COPIES: 500, MAX_CART_ITEMS: 50 }
const model = loadTs('src/lib/group-labels.ts', { '@/lib/business-registration': business, '@/lib/label-print-cart': cart, '@/lib/label-expiry': expiry })
const input = { group_id: id(1), unit_id: id(2), responsavel_id: id(3), items: [{ id: id(10), ingredient_id: id(20), quantidade: 2 }, { id: id(11), ingredient_id: id(21), quantidade: 3 }] }
const product = n => ({ id: id(n), nome: `Produto ${n}`, marca: 'Marca salva', lote: 'Lote salvo', sif: '1234', categoria_anvisa: 'farinhas_feculas', metodo_conservacao: 'Temperatura ambiente', prazo_validade_horas: null })

function harness({ role = 'cozinheiro', products = [product(20), product(21)], badResponsible = false, dbFailure = false, insertFailure = false, ruleFailure = false, unitName = 'Match Point', workspaceBadge = 'MAZA', frenezeUnit = id(2) } = {}) {
  const rows = []
  let writes = 0, calls = 0
  const db = { schema() { return this }, from(table) {
    let inserted, requestedIds
    const query = { select(fields) { if (table === 'labels' && fields.includes('ingredients(')) throw new Error('PGRST200: relação entre schemas indisponível'); return this }, eq() { return this }, in(key, ids) { requestedIds = ids; return this },
      insert(values) { inserted = values; return this },
      async maybeSingle() { return { data: table === 'responsaveis' ? { id: id(3), nome: 'Ana salva', responsavel_unidades: badResponsible ? [] : [{ unit_id: id(2) }] } : { id: id(1), ...(table === 'units' ? { name: unitName } : {}) }, error: dbFailure ? {} : null } },
      then(resolve) {
        if (inserted) { writes++; if (!insertFailure) rows.push(...inserted) }
        const data = table === 'ingredients' ? products.filter(product => requestedIds.includes(product.id)) : rows.filter(row => requestedIds?.includes(row.id) || inserted)
        return Promise.resolve({ data, error: dbFailure || (inserted && insertFailure) ? { message: 'unavailable' } : null }).then(resolve)
      },
    }
    return query
  } }
  const api = loadTs('src/app/api/labels/generate-group/route.ts', {
    'next/server': { NextResponse: { json: (body, init) => ({ body, status: init.status }) } },
    '@/lib/mise-print-server': {
      MisePrintError: Error,
      misePrintContext: async () => ({ db, session: role ? { role, employeeId: id(4) } : null, unitId: frenezeUnit }),
    },
    '@/lib/session': { getMiseSession: async () => role ? { role, employeeId: id(4) } : null },
    '@/lib/supabase/server': { createServiceClient: () => { calls++; return db } },
    '@/lib/shelf-life-server': { resolveShelfLifeRule: async ({ productSettings, meetUnit }) => { if (ruleFailure) throw new Error('Regra indisponível'); if (meetUnit) return rules.getMeetShelfLifeRule(productSettings.categoria_anvisa, productSettings.metodo_conservacao, productSettings.prazo_validade_horas); return rules.getShelfLifeRule(productSettings.categoria_anvisa, productSettings.metodo_conservacao, productSettings.prazo_validade_horas, productSettings.prazo_validade_horas) } },
    '@/lib/shelf-life': { ...rules, MEET_POLICY_ENABLED: workspaceBadge === 'KPH' }, '@/lib/group-labels': model, '@/lib/label-expiry': expiry,
  })
  return { post: (body = input, workspace = '') => api.POST({ nextUrl: { searchParams: new URLSearchParams({ workspace }) }, json: async () => body }), rows, writes: () => writes, calls: () => calls }
}

test('seleção exige IDs únicos, produtos únicos, quantidades inteiras e limite total', () => {
  assert.equal(model.validateGroupLabelRequest(input).items.length, 2)
  for (const change of [{ unit_id: '' }, { responsavel_id: '' }, { items: [] }, { items: [input.items[0], input.items[0]] }, { items: input.items.map(item => ({ ...item, quantidade: 251 })) }, { items: [{ ...input.items[0], quantidade: 1.2 }] }]) assert.throws(() => model.validateGroupLabelRequest({ ...input, ...change }))
})

test('lote gera todos os produtos em um único INSERT, mantendo cópias e dados do cadastro', async () => {
  const app = harness(), before = Date.now()
  const result = await app.post({ ...input, validade: '2099-01-01', nome: 'Falso', data_manipulacao: '2000-01-01' })
  assert.equal(result.status, 201); assert.equal(app.writes(), 1); assert.equal(app.rows.length, 2)
  assert.equal(result.body.labels[0].quantidade, 2); assert.equal(result.body.labels[1].quantidade, 3)
  assert.equal(result.body.labels[0].nome, 'Produto 20'); assert.equal(result.body.labels[0].respNome, 'Ana salva')
  for (const row of app.rows) { assert.ok(new Date(row.data_manipulacao).getTime() >= before); assert.equal(new Date(row.validade) - new Date(row.data_manipulacao), 720 * 3600000); assert.equal(row.employee_id, id(4)); assert.equal(row.lote, 'Lote salvo') }
})

test('lote do MISE Print usa a unidade Frêneze definida no servidor', async () => {
  const app = harness()
  assert.equal((await app.post({ ...input, unit_id: id(99) }, 'freneze')).status, 403)
  assert.equal(app.writes(), 0)
  const result = await app.post(input, 'freneze')
  assert.equal(result.status, 201)
  assert.equal(app.writes(), 1)
  assert.equal(app.rows[0].unit_id, id(2))
})

test('repetir após perda da resposta recupera o mesmo lote sem gravar novas etiquetas', async () => {
  const app = harness()
  const first = await app.post(), retry = await app.post()
  assert.equal(retry.status, 200); assert.equal(retry.body.recovered, true); assert.equal(app.writes(), 1)
  assert.deepEqual(retry.body.labels, first.body.labels)
})

test('produtos não padronizados, inativos/fora do grupo ou erro de regra impedem qualquer gravação', async () => {
  for (const options of [{ products: [product(20)] }, { products: [product(20), { ...product(21), metodo_conservacao: null }] }, { ruleFailure: true }]) {
    const app = harness(options), result = await app.post()
    assert.equal(result.status, 422); assert.ok(result.body.problems.length); assert.equal(app.writes(), 0)
  }
})

test('sessão, vínculo de responsável e falhas de banco são tratados sem lote parcial', async () => {
  const guest = harness({ role: null }); assert.equal((await guest.post()).status, 401); assert.equal(guest.calls(), 0)
  const responsible = harness({ badResponsible: true }); assert.equal((await responsible.post()).status, 422); assert.equal(responsible.writes(), 0)
  const db = harness({ dbFailure: true }); assert.equal((await db.post()).status, 500); assert.equal(db.writes(), 0)
  const failure = harness({ insertFailure: true }); assert.equal((await failure.post()).status, 500); assert.equal(failure.rows.length, 0)
})

test('IDs de outro usuário ou outro produto nunca autorizam recuperação; lote finalizado é bloqueado', async () => {
  for (const change of [{ employee_id: id(99) }, { ingredient_id: id(98) }, { status: 'descartada' }, { data_manipulacao: new Date(Date.now() - 4 * 3600000).toISOString() }]) {
    const app = harness(); await app.post(); Object.assign(app.rows[0], change)
    assert.equal((await app.post()).status, 409); assert.equal(app.writes(), 1)
  }
})

test('só admin altera manipulação/validade em grupo; registra o original e o autor', async () => {
  const manipulation = new Date(Date.now() - 3600000).toISOString()
  const manualExpiry = new Date(Date.now() + 47 * 3600000).toISOString()
  const custom = { ...input, items: [{ ...input.items[0], data_manipulacao: manipulation, validade_manual: manualExpiry }, input.items[1]] }
  for (const role of ['gerente', 'cozinheiro']) {
    for (const field of ['data_manipulacao', 'validade_manual']) {
      const app = harness({ role })
      assert.equal((await app.post({ ...input, items: [{ ...input.items[0], [field]: manualExpiry }] })).status, 403)
      assert.equal(app.calls(), 0); assert.equal(app.writes(), 0)
    }
  }
  const app = harness({ role: 'admin' })
  const result = await app.post(custom)
  assert.equal(result.status, 201)
  assert.equal(app.rows[0].data_manipulacao, manipulation)
  assert.equal(app.rows[0].validade, manualExpiry)
  assert.equal(app.rows[0].validade_alterada_por, id(4))
  assert.ok(app.rows[0].validade_original); assert.ok(app.rows[0].validade_alterada_em)
  assert.equal(result.body.labels[0].expiryFormat, 'date')
  assert.equal((await app.post(custom)).status, 200); assert.equal(app.writes(), 1)
  assert.equal((await app.post({ ...custom, items: [{ ...custom.items[0], validade_manual: new Date(Date.now() + 60 * 3600000).toISOString() }, custom.items[1]] })).status, 409)
})

test('datas inválidas, vencidas ou anteriores à manipulação impedem o lote inteiro', async () => {
  for (const dates of [{ validade_manual: 'inválida' }, { validade_manual: new Date(Date.now() - 3600000).toISOString() }, { data_manipulacao: new Date(Date.now() + 86400000).toISOString(), validade_manual: new Date(Date.now() + 3600000).toISOString() }]) {
    const app = harness({ role: 'admin' })
    assert.equal((await app.post({ ...input, items: [{ ...input.items[0], ...dates }, input.items[1]] })).status, 422)
    assert.equal(app.writes(), 0)
  }
})

test('tela do grupo contém seleção individual, quantidades, selecionar todos e Gerar grupo', async () => {
  const icons = await import('lucide-react')
  const { GroupLabelForm } = loadTs('src/app/(dashboard)/etiquetas/grupos/[id]/group-label-form.tsx', {
    react: React, 'react/jsx-runtime': jsx, 'lucide-react': icons, 'next/link': { default: props => React.createElement('a', props) },
    '@/lib/shelf-life': rules, '@/lib/label-print-cart': cart, '@/lib/group-labels': model,
  })
  const props = { groupId: id(1), employeeId: id(4), products: [product(20), product(21)], units: [], responsaveis: [] }
  const html = renderToStaticMarkup(React.createElement(GroupLabelForm, props))
  for (const expected of ['Selecionar Produto 20', 'Selecionar Produto 21', 'Quantidade de etiquetas de Produto 20', 'Selecionar todos disponíveis', 'Gerar grupo', 'Responsável', 'Navegador']) assert.ok(html.includes(expected))
  assert.ok(!html.includes('type="datetime-local"'))
  const adminHtml = renderToStaticMarkup(React.createElement(GroupLabelForm, { ...props, isAdmin: true }))
  assert.ok(adminHtml.includes('Data de manipulação de Produto 20'))
  assert.ok(adminHtml.includes('Data de validade de Produto 20'))
  assert.ok(adminHtml.includes('type="datetime-local"'))
})


test('grupo consulta categoria separadamente e mantém horário do Shari inclusive ao retomar lote', async () => {
  const app = harness({ products: [{ ...product(20), nome: 'Arroz japonês', categoria_anvisa: 'shari', metodo_conservacao: 'Temperatura ambiente' }, product(21)] })
  const first = await app.post()
  assert.equal(first.status, 201)
  assert.equal(first.body.labels[0].categoria_anvisa, 'shari')
  assert.equal(first.body.labels[0].expiryFormat, 'datetime')
  const retry = await app.post()
  assert.equal(retry.status, 200)
  assert.equal(retry.body.recovered, true)
  assert.equal(retry.body.labels[0].expiryFormat, 'datetime')
  assert.equal(app.writes(), 1)
})


test('grupo no Meet imprime ambiente por 30 dias para categorias antes bloqueadas', async () => {
  const products = [product(20), product(21)].map(item => ({ ...item, categoria_anvisa: 'pescado_cru', prazo_validade_horas: 8 }))
  const app = harness({ workspaceBadge: 'KPH', unitName: 'Match Point', products })
  assert.equal((await app.post()).status, 201)
  for (const row of app.rows) assert.equal(new Date(row.validade) - new Date(row.data_manipulacao), 720 * 3600000)
  const other = harness({ workspaceBadge: 'MAZA', unitName: 'Meet & Eat', products })
  assert.equal((await other.post()).status, 422)
  assert.equal(other.writes(), 0)
})
