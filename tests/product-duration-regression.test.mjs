import test from 'node:test'
import assert from 'node:assert/strict'
import { loadTs } from './helpers/load-ts.mjs'
const rules = loadTs('src/lib/shelf-life.ts')
const expiry = loadTs('src/lib/label-expiry.ts', { '@/lib/shelf-life': rules })
const business = loadTs('src/lib/business-registration.ts')
const groups = loadTs('src/lib/group-labels.ts', { '@/lib/business-registration': business, '@/lib/label-expiry': expiry, '@/lib/label-print-cart': { MAX_CART_ITEMS: 50, MAX_CART_COPIES: 500 } })

test('Frêneze usa a validade do método escolhido e consulta apenas a regra específica dele', async () => {
  let queriedMethod
  let lookupError = null
  const db = { schema() { return this }, from() { return {
    select() { return this },
    eq(key, value) { if (key === 'metodo_conservacao') queriedMethod = value; return this },
    async maybeSingle() {
      return { data: queriedMethod === 'Refrigerado até 4°C' ? { prazo_horas: 24 } : null, error: lookupError }
    },
  } } }
  const { resolveShelfLifeRule, SelectedMethodRuleError } = loadTs('src/lib/shelf-life-server.ts', {
    '@/lib/shelf-life': rules, '@/lib/supabase/server': { createServiceClient: () => db },
  })
  const settings = { categoria_anvisa: 'graos_massas_secas', metodo_conservacao: 'Refrigerado até 4°C', prazo_validade_horas: 24 }
  const request = { ingredientId: 'arroz-branco', method: 'Temperatura ambiente', productSettings: settings }
  assert.equal((await resolveShelfLifeRule(request)).prazo_horas, 24)
  assert.equal((await resolveShelfLifeRule({ ...request, useSelectedMethod: true })).prazo_horas, 720)
  assert.equal(queriedMethod, 'Temperatura ambiente')
  const cooked = { ...request, productSettings: { ...settings, categoria_anvisa: 'arroz_massa_cereais' }, useSelectedMethod: true }
  await assert.rejects(resolveShelfLifeRule(cooked), error => error instanceof SelectedMethodRuleError)
  lookupError = {}
  await assert.rejects(resolveShelfLifeRule(cooked), error => !(error instanceof SelectedMethodRuleError))
})

test('Ketchup de 720h e produtos de 48, 72 e 360h mantêm cadastro mesmo com regra genérica de 72h', async () => {
  const db = { schema() { return this }, from() { return { select() { return this }, eq() { return this }, maybeSingle: async () => ({ data: { prazo_horas: 48 }, error: null }) } } }
  const resolver = loadTs('src/lib/shelf-life-server.ts', { '@/lib/shelf-life': rules, '@/lib/supabase/server': { createServiceClient: () => db } })
  for (const hours of [48, 72, 360, 720]) {
    const settings = { categoria_anvisa: 'molho_caldo', metodo_conservacao: 'Refrigerado até 4°C', prazo_validade_horas: hours }
    const result = await resolver.resolveShelfLifeRule({ ingredientId: 'produto', method: settings.metodo_conservacao, productSettings: settings })
    assert.equal(result.prazo_horas, hours)
    assert.equal(rules.getProductShelfLifeRule(settings.categoria_anvisa, settings.metodo_conservacao, hours).prazo_horas, hours)
  }
  assert.equal(rules.getProductShelfLifeRule('molho_caldo', 'Refrigerado até 4°C').prazo_horas, 72)
  assert.equal(rules.getProductShelfLifeRule('shari', 'Temperatura ambiente', 720).prazo_horas, 8)
})

test('ambiente oferece 1, 3, 15 e 30 dias, e prazo próprio aceita conservação resfriada ou ambiente', () => {
  for (const days of [1, 3, 15, 30]) {
    const category = `ambiente_${days}_${days === 1 ? 'dia' : 'dias'}`
    assert.equal(rules.getDefaultConservationMethod(category), 'Temperatura ambiente')
    assert.equal(rules.getProductShelfLifeRule(category, 'Temperatura ambiente').prazo_horas, days * 24)
    assert.throws(() => rules.getProductShelfLifeRule(category, 'Refrigerado até 4°C'))
    for (const method of ['Temperatura ambiente', 'Refrigerado até 4°C']) assert.equal(rules.getProductShelfLifeRule('prazo_personalizado', method, days * 24).prazo_horas, days * 24)
  }
  assert.throws(() => rules.getProductShelfLifeRule('prazo_personalizado', 'Temperatura ambiente'))
  assert.equal(rules.getProductShelfLifeRule('confeitaria_seca', 'Temperatura ambiente', 48).prazo_horas, 48)
  assert.throws(() => rules.getProductShelfLifeRule('confeitaria_seca', 'Refrigerado até 4°C', 48))
})

test('alterar a primeira selecionada replica manipulação e recalcula prazos distintos sem mexer nas não selecionadas', () => {
  const value = '2026-12-03T12:30'
  const changed = groups.changeGroupManipulation('ketchup', value, ['ketchup', 'frios'], { outro: '2020-01-01T00:00' }, { ketchup: 'manual', frios: 'manual', outro: 'inalterado' })
  assert.equal(changed.manipulations.ketchup, value)
  assert.equal(changed.manipulations.frios, value)
  assert.equal(changed.manipulations.outro, '2020-01-01T00:00')
  assert.equal(changed.expiries.ketchup, undefined)
  assert.equal(changed.expiries.frios, undefined)
  assert.equal(changed.expiries.outro, 'inalterado')
  const start = new Date(expiry.saoPauloIso(value)).getTime()
  for (const hours of [48, 360, 720]) assert.equal(new Date(rules.calculateExpiry(value, hours)).getTime() - start, hours * 3600000)
  const individual = groups.changeGroupManipulation('frios', value, ['ketchup', 'frios'], {}, {})
  assert.equal(individual.manipulations.ketchup, undefined)
})
