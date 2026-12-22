import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import * as jsx from 'react/jsx-runtime'
import { renderToStaticMarkup } from 'react-dom/server'
import { loadTs } from './helpers/load-ts.mjs'
const rules = loadTs('src/lib/shelf-life.ts', {}, { NEXT_PUBLIC_MISE_WORKSPACE_BADGE: 'MAZA' })
const expiry = loadTs('src/lib/label-expiry.ts', { '@/lib/shelf-life': rules })
const business = loadTs('src/lib/business-registration.ts')
const products = loadTs('src/lib/product-registration.ts', { '@/lib/shelf-life': rules, '@/lib/business-registration': business })
const id = '11111111-1111-4111-8111-111111111111'
const json = { NextResponse: { json: (body, init) => ({ body, status: init?.status ?? 200 }) } }
const standard = { nome: 'Shari', categoria: 'shari', categoria_anvisa: 'shari', metodo_conservacao: 'Temperatura ambiente', prazo_validade_horas: 8, lote: 'L123', marca: 'Marca', sif: '1234', group_id: id, unidade_padrao: 'kg', ativo: true }

function harness({ role = 'cozinheiro', product = standard, unitName = 'Match Point', workspaceBadge = 'MAZA', unitError = false } = {}) {
  let saved
  const db = { schema() { return this }, from(table) {
    return { select() { return this }, eq() { return this },
      maybeSingle: async () => table === 'ingredients' ? { data: product } : table === 'units' ? { data: { name: unitName }, error: unitError ? {} : null } : { data: null },
      insert(data) { saved = data; return this }, update(data) { saved = data; return this },
      single: async () => ({ data: { id } }),
    }
  } }
  const workspaceRules = loadTs('src/lib/shelf-life.ts', {}, { NEXT_PUBLIC_MISE_WORKSPACE_BADGE: workspaceBadge })
  const server = loadTs('src/lib/shelf-life-server.ts', { '@/lib/shelf-life': workspaceRules, '@/lib/supabase/server': { createServiceClient: () => db } })
  const deps = { 'next/server': json, '@/lib/supabase/server': { createServiceClient: () => db }, '@/lib/session': { getMiseSession: async () => ({ role, employeeId: id }), requireMiseRole: async () => ({ role }) }, '@/lib/shelf-life': workspaceRules, '@/lib/label-expiry': expiry, '@/lib/shelf-life-server': server, '@/lib/business-registration': business, '@/lib/product-registration': products }
  const api = loadTs('src/app/api/labels/route.ts', deps)
  const preview = loadTs('src/app/api/shelf-life-rule/route.ts', deps)
  const catalog = loadTs('src/lib/product-registration-server.ts', deps)
  return {
    post: data => api.POST({ json: async () => ({ ingredient_id: id, unit_id: id, tipo: 'ingrediente', ...data }) }),
    preview: data => preview.GET(new Request(`https://mise.example/api/shelf-life-rule?${new URLSearchParams({ ingredient_id: id, unit_id: id, ...data })}`)),
    save: data => catalog.saveProduct({ json: async () => data }, id), saved: () => saved, server,
  }
}

test('shari é 8h inclusive em ambiente; feitos/empanados são 24h sem ampliar no congelamento', () => {
  for (const method of ['Temperatura ambiente', 'Refrigerado até 4°C', 'Congelado -18°C']) assert.equal(rules.getShelfLifeRule('shari', method).prazo_horas, 8)
  for (const method of ['Refrigerado até 4°C', 'Congelado -18°C']) assert.equal(rules.getShelfLifeRule('feitos_empanados', method).prazo_horas, 24)
  assert.equal(rules.getShelfLifeRule('shari', 'Temperatura ambiente', 4).prazo_horas, 4)
  assert.ok(products.PRODUCT_CATEGORIES.includes('molhos'))
  assert.ok(products.PRODUCT_CATEGORIES.includes('ovos'))
})

test('funcionário usa relógio do servidor e dados protegidos do cadastro ao escolher a conservação', async () => {
  const app = harness(), before = Date.now()
  const result = await app.post({ data_manipulacao: '2000-01-01T00:00:00Z', validade: '2099-01-01', categoria_anvisa: 'pescado_cru', metodo_conservacao: 'Congelado abaixo de -18°C', sif: 'falso', marca: 'falsa', nome: 'falso' })
  assert.equal(result.status, 200)
  const saved = app.saved()
  assert.ok(new Date(saved.data_manipulacao).getTime() >= before)
  assert.ok(new Date(saved.data_manipulacao).getTime() <= Date.now())
  assert.equal(new Date(saved.validade) - new Date(saved.data_manipulacao), 8 * 3600000)
  for (const key of ['nome', 'marca', 'sif', 'lote']) assert.equal(saved[key], standard[key])
  assert.equal(saved.metodo_conservacao, 'Congelado abaixo de -18°C')
  assert.equal(result.body.data_manipulacao, saved.data_manipulacao)
})

test('funcionário não define prazo; produto sem padrão requer admin; gerente também não altera configurações', async () => {
  for (const role of ['cozinheiro', 'gerente']) {
    for (const data of [{ prazo_horas: 1 }, { prazo_fabricante_horas: 100 }, { validade_manual: '2099-01-01' }]) {
      const app = harness({ role }); assert.equal((await app.post(data)).status, 403); assert.equal(app.saved(), undefined)
    }
  }
  const legacy = harness({ workspaceBadge: 'OUTRO', product: { ...standard, metodo_conservacao: null } })
  assert.equal((await legacy.post({})).status, 422)
  assert.equal(legacy.saved(), undefined)
  for (const change of [{ sif: '222' }, { marca: 'Outra' }, { metodo_conservacao: 'Refrigerado até 4°C' }, { prazo_validade_horas: 4 }]) {
    const app = harness({ role: 'gerente' }); assert.equal((await app.save({ ...standard, ...change })).status, 403); assert.equal(app.saved(), undefined)
  }
})

test('Maza usa o método escolhido na previsão e na emissão, com o limite do fornecedor', async () => {
  const product = { ...standard, categoria_anvisa: 'pescado_cru', metodo_conservacao: 'Refrigerado até 2°C', prazo_validade_horas: 24 }
  const metodo = 'Congelado -18°C'
  for (const role of ['cozinheiro', 'gerente']) {
    const app = harness({ product, role })
    assert.equal((await app.preview({ metodo: product.metodo_conservacao })).body.prazo_horas, 24)
    assert.equal((await app.preview({ metodo })).body.prazo_horas, 720)
    const result = await app.post({ metodo_conservacao: metodo })
    assert.equal(result.status, 200)
    assert.equal(result.body.metodo_conservacao, metodo)
    assert.equal(app.saved().metodo_conservacao, metodo)
    assert.equal(new Date(app.saved().validade) - new Date(app.saved().data_manipulacao), 720 * 3600000)
    const supplier = new Date(Date.now() + 3600000).toISOString()
    assert.equal((await app.post({ metodo_conservacao: metodo, validade_fornecedor: supplier })).body.validade, supplier)
  }
  const other = harness({ product, workspaceBadge: 'OUTRO' })
  assert.equal((await other.post({ metodo_conservacao: metodo })).body.metodo_conservacao, product.metodo_conservacao)
})

test('Maza aceita produto sem método cadastrado e rejeita método incompatível ou inválido', async () => {
  const product = { ...standard, categoria_anvisa: 'pescado_cru', metodo_conservacao: null, prazo_validade_horas: null }
  for (const metodo of ['Temperatura ambiente', 'Refrigerado até 5°C', 'inventado']) {
    const app = harness({ product })
    assert.equal((await app.preview({ metodo, categoria: 'shari' })).status, 422)
    assert.equal((await app.post({ metodo_conservacao: metodo, categoria_anvisa: 'shari' })).status, 422)
    assert.equal(app.saved(), undefined)
  }
  const app = harness({ product })
  assert.equal((await app.post({ metodo_conservacao: 'Refrigerado até 2°C' })).status, 200)
})

test('Maza mantém o prazo reduzido de congelados ao escolher outra faixa compatível', async () => {
  const app = harness({ product: { ...standard, categoria_anvisa: 'congelados_30_dias', metodo_conservacao: 'Congelado -18°C', prazo_validade_horas: 240 } })
  const metodo = 'Congelado abaixo de -18°C'
  assert.equal((await app.preview({ metodo })).body.prazo_horas, 240)
  assert.equal((await app.post({ metodo_conservacao: metodo })).status, 200)
  assert.equal(new Date(app.saved().validade) - new Date(app.saved().data_manipulacao), 240 * 3600000)
})

test('admin persiste padrão e lote; gerente mantém campos protegidos sem regravá-los', async () => {
  const admin = harness({ role: 'admin' }); assert.equal((await admin.save(standard)).status, 200)
  assert.equal(admin.saved().lote, 'L123'); assert.equal(admin.saved().prazo_validade_horas, 8)
  const manager = harness({ role: 'gerente' }); assert.equal((await manager.save({ ...standard, nome: 'Nome atualizado' })).status, 200)
  assert.equal(manager.saved().nome, 'Nome atualizado'); assert.equal('metodo_conservacao' in manager.saved(), false)
})

test('ambiente sem categoria funciona no cadastro; secos/ovos exigem prazo; lote e duração inválidos falham', () => {
  assert.equal(products.validateProduct({ ...standard, categoria: 'outro', categoria_anvisa: null }).metodo_conservacao, 'Temperatura ambiente')
  for (const categoria_anvisa of ['ovos', 'oleos_gorduras']) assert.throws(() => products.validateProduct({ ...standard, categoria_anvisa, prazo_validade_horas: null }), /fabricante/)
  for (const categoria_anvisa of ['farinhas_feculas', 'graos_massas_secas', 'temperos_especiarias_secos']) assert.equal(products.validateProduct({ ...standard, categoria_anvisa, prazo_validade_horas: null }).prazo_validade_horas, null)
  for (const prazo_validade_horas of [0, -1, Infinity, true, 'texto']) assert.throws(() => products.validateProduct({ ...standard, prazo_validade_horas }))
  assert.throws(() => products.validateProduct({ ...standard, lote: 'x'.repeat(81) }))
})

test('prazo do fabricante salvo prevalece sobre requisição e vencimento do fornecedor limita a etiqueta', async () => {
  const app = harness({ product: { ...standard, categoria_anvisa: 'ovos', prazo_validade_horas: 12 } })
  assert.equal((await app.server.resolveShelfLifeRule({ ingredientId: id, method: 'Congelado -18°C', manufacturerHours: 999 })).prazo_horas, 12)
  const tomorrow = new Date(Date.now() + 3600000).toISOString()
  assert.equal((await app.post({ validade_fornecedor: tomorrow })).body.validade, tomorrow)
})

test('bebidas aceitam prazo livre do admin; gerente e funcionário não podem alterá-lo', async () => {
  const product = { ...standard, nome: 'Bebida', categoria: 'bebida_nao_alcoolica', categoria_anvisa: 'bebidas', prazo_validade_horas: 100000 }
  assert.equal(rules.requiresManufacturerShelfLife('bebidas'), false)
  assert.equal(rules.getShelfLifeRule('bebidas', product.metodo_conservacao, product.prazo_validade_horas).source, 'custom')
  assert.throws(() => rules.getShelfLifeRule('bebidas', product.metodo_conservacao), /administrador/)
  const admin = harness({ role: 'admin', product })
  assert.equal((await admin.save(product)).status, 200)
  assert.equal(admin.saved().prazo_validade_horas, 100000)
  assert.equal((await admin.post({ prazo_horas: 120000 })).status, 200)
  assert.equal(new Date(admin.saved().validade) - new Date(admin.saved().data_manipulacao), 120000 * 3600000)
  for (const role of ['gerente', 'cozinheiro']) {
    const app = harness({ role, product })
    assert.equal((await app.save({ ...product, prazo_validade_horas: 120000 })).status, 403)
    for (const input of [{ prazo_horas: 1 }, { prazo_horas: 120000 }, { prazo_fabricante_horas: 120000 }, { validade_manual: '2099-01-01T00:00' }]) assert.equal((await app.post(input)).status, 403)
    assert.equal(app.saved(), undefined)
    assert.equal((await app.post({})).status, 200)
    assert.equal(new Date(app.saved().validade) - new Date(app.saved().data_manipulacao), 100000 * 3600000)
  }
})

test('impressão com nome longo, marca, SIF e lote cabe em 60mm; formulário restringe padrão a admin', () => {
  const { buildTSPL } = loadTs('src/lib/etiqueta-tspl.ts', { '@/lib/label-expiry': expiry })
  const printed = buildTSPL({ ...standard, nome: 'Produto com nome extremamente longo '.repeat(8), metodo: standard.metodo_conservacao, id, dataManipulacao: new Date(), validade: new Date(), respNome: 'Ana' })
  assert.match(printed, /LOTE: L123/); assert.match(printed, /MARCA: Marca/)
  for (const [, y] of printed.matchAll(/TEXT \d+,(\d+),/g)) assert.ok(Number(y) + 20 < 480)
  const { ProdutoForm } = loadTs('src/app/(dashboard)/cadastros/produtos/_components/produto-form.tsx', { 'react/jsx-runtime': jsx, react: React, 'next/navigation': { useRouter: () => ({}) }, '@/lib/shelf-life': rules, '@/lib/product-registration': products })
  for (const isAdmin of [true, false]) {
    const html = renderToStaticMarkup(React.createElement(ProdutoForm, { initial: { ...standard, id }, isAdmin, groups: [], suppliers: [] }))
    assert.match(html, /value="L123"/)
    assert.equal(/id="product-conservation" disabled/.test(html), !isAdmin)
  }
})

test('emissão do funcionário do Maza permite escolher conservação e mostra manipulação automática', async () => {
  const icons = await import('lucide-react')
  const { LabelForm } = loadTs('src/app/(dashboard)/etiquetas/_components/label-form.tsx', {
    react: React, 'react/jsx-runtime': jsx, 'lucide-react': icons,
    '@/lib/label-expiry': expiry, '@/lib/shelf-life': rules,
    '@/components/labels/label-preview': { LabelPreview: () => null },
    '@/lib/etiqueta-tspl': {}, '@/components/ui/date-picker': { DatePicker: () => null },
    '@/components/labels/print-cart': { usePrintCart: () => null, AddLabelToCart: () => null },
  })
  const html = renderToStaticMarkup(React.createElement(LabelForm, { isAdmin: false, ingredients: [{ ...standard, id }], initialProductId: id, menuItems: [], responsaveis: [], units: [] }))
  assert.match(html, /<select id="label-conservation-method"/)
  assert.match(html, /Automática: data e hora da emissão/)
  assert.doesNotMatch(html, /id="label-duration-hours"/)
  assert.doesNotMatch(html, /id="label-manual-expiry"/)
  assert.match(html, /value="L123"/)
})


test('Meet permite qualquer categoria em ambiente por 30 dias, inclusive sem padrão e com prazo anterior menor', async () => {
  for (const role of ['admin', 'gerente', 'cozinheiro']) {
    for (const category of [null, ...rules.FOOD_CATEGORIES.map(item => item.value)]) {
      const app = harness({ role, workspaceBadge: 'KPH', unitName: 'Meet & Eat', product: { ...standard, categoria_anvisa: category, metodo_conservacao: null, prazo_validade_horas: 8 } })
      const result = await app.post({ metodo_conservacao: 'Temperatura ambiente' })
      assert.equal(result.status, 200, `${role}: ${category}`)
      assert.equal(app.saved().metodo_conservacao, 'Temperatura ambiente')
      assert.equal(new Date(app.saved().validade) - new Date(app.saved().data_manipulacao), 720 * 3600000)
    }
  }
})

test('grupo Meet usa método escolhido, valida a unidade no banco e mantém limite do fornecedor', async () => {
  const product = { ...standard, categoria_anvisa: 'pescado_cru', metodo_conservacao: 'Refrigerado até 2°C', prazo_validade_horas: null }
  const app = harness({ workspaceBadge: 'KPH', unitName: 'Meet & Eat', product })
  assert.equal((await app.post({ metodo_conservacao: 'Refrigerado até 5°C' })).status, 200)
  assert.equal(app.saved().metodo_conservacao, 'Refrigerado até 5°C')
  const supplier = new Date(Date.now() + 5 * 86400000).toISOString()
  assert.equal((await app.post({ metodo_conservacao: 'Temperatura ambiente', validade_fornecedor: supplier })).status, 200)
  assert.equal(app.saved().validade, supplier)
  assert.equal((await app.post({ metodo_conservacao: 'inventado' })).status, 422)
  const other = harness({ unitName: 'Maza', product: { ...product, metodo_conservacao: 'Temperatura ambiente' } })
  assert.equal((await other.post({ metodo_conservacao: 'Temperatura ambiente', meetUnit: true, unit_name: 'Meet & Eat' })).status, 422)
  const failed = harness({ workspaceBadge: 'KPH', unitName: 'Meet & Eat', unitError: true })
  assert.equal((await failed.post({ metodo_conservacao: 'Temperatura ambiente' })).status, 422)
  assert.equal(failed.saved(), undefined)
})


test('política do grupo Meet cobre todas as unidades do workspace, sem depender do nome', async () => {
  for (const unitName of ['Meet & Eat', 'Match Point', 'Madonna SP Itaim', 'Frenezze', 'HOS']) {
    const app = harness({ workspaceBadge: 'KPH', unitName, product: { ...standard, categoria_anvisa: 'pescado_cru', metodo_conservacao: 'Refrigerado até 2°C', prazo_validade_horas: 8 } })
    assert.equal((await app.post({ metodo_conservacao: 'Temperatura ambiente' })).status, 200, unitName)
    assert.equal(app.saved().metodo_conservacao, 'Temperatura ambiente')
    assert.equal(new Date(app.saved().validade) - new Date(app.saved().data_manipulacao), 720 * 3600000)
  }
  for (const badge of [undefined, '', ' KPH ', 'MEET', 'MEET & EAT']) {
    assert.equal(loadTs('src/lib/shelf-life.ts', {}, { NEXT_PUBLIC_MISE_WORKSPACE_BADGE: badge }).MEET_POLICY_ENABLED, true)
  }
  for (const badge of ['MAZA', 'IKY', 'OUTRO']) {
    assert.equal(loadTs('src/lib/shelf-life.ts', {}, { NEXT_PUBLIC_MISE_WORKSPACE_BADGE: badge }).MEET_POLICY_ENABLED, false)
  }
})
