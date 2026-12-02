import test from 'node:test'
import assert from 'node:assert/strict'
import { loadTs } from './helpers/load-ts.mjs'
const rules = loadTs('src/lib/shelf-life.ts')
const expiry = loadTs('src/lib/label-expiry.ts', { '@/lib/shelf-life': rules })
const tspl = loadTs('src/lib/etiqueta-tspl.ts', { '@/lib/label-expiry': expiry })
const cart = loadTs('src/lib/label-print-cart.ts', { '@/lib/business-registration': loadTs('src/lib/business-registration.ts'), '@/lib/etiqueta-tspl': tspl, '@/lib/label-expiry': expiry })
const manipulation = '2026-12-01T13:00:00.000Z'
const label = { id: '11111111-1111-4111-8111-111111111111', nome: 'Produto', metodo: 'Refrigerado até 4°C', dataManipulacao: manipulation, respNome: 'Ana', quantidade: 1 }

test('admin: abaixo de 24h mostra horário; exatamente 24h e 48h mostram só a data', () => {
  for (const [hours, expected] of [[8, 'datetime'], [23.999, 'datetime'], [24, 'date'], [48, 'date']]) {
    const end = new Date(new Date(manipulation).getTime() + hours * 3600000).toISOString()
    assert.equal(expiry.labelExpiryFormat(manipulation, end, true), expected)
    assert.equal(expiry.labelExpiryFormat(manipulation, end, false), 'datetime')
  }
  assert.equal(expiry.formatLabelExpiry('2026-12-03T13:00:00Z', 'date'), '03/12/26')
  assert.match(expiry.formatLabelExpiry('2026-12-01T21:00:00Z', 'datetime'), /01\/12\/26.*18:00/)
})

test('regra usa o prazo completo e não o tempo restante ou a troca de dia em São Paulo', () => {
  assert.equal(expiry.labelExpiryFormat('2020-12-31T23:00:00-03:00', '2021-01-02T23:00:00-03:00', true), 'date')
  assert.equal(expiry.labelExpiryFormat('2026-12-01T23:30:00-03:00', '2026-12-02T01:30:00-03:00', true), 'datetime')
  assert.equal(expiry.formatLabelExpiry('2026-12-03T01:00:00Z', 'date'), '02/12/26')
})

test('Bluetooth e navegador concordam no formato, preservando a hora real no dado salvo', () => {
  for (const hours of [8, 24, 48]) {
    const validade = new Date(new Date(manipulation).getTime() + hours * 3600000).toISOString()
    const data = { ...label, validade, expiryFormat: expiry.labelExpiryFormat(manipulation, validade, true) }
    const command = tspl.buildTSPL(data)
    const html = cart.batchPrintHtml([data])
    const printedExpiry = html.match(/<strong>(.*?)<\/strong>/)[1]
    assert.equal(/"ATE \d{2}:\d{2}"/.test(command), hours < 24)
    assert.equal(/\d{2}:\d{2}/.test(printedExpiry), hours < 24)
    assert.equal(data.validade, validade)
    assert.match(command, /MANIPULACAO: 01\/12\/26 10:00/)
  }
})
