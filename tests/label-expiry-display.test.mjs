import test from 'node:test'
import assert from 'node:assert/strict'
import { loadTs } from './helpers/load-ts.mjs'
const rules = loadTs('src/lib/shelf-life.ts')
const expiry = loadTs('src/lib/label-expiry.ts', { '@/lib/shelf-life': rules })
const tspl = loadTs('src/lib/etiqueta-tspl.ts', { '@/lib/label-expiry': expiry })
const cart = loadTs('src/lib/label-print-cart.ts', { '@/lib/business-registration': loadTs('src/lib/business-registration.ts'), '@/lib/etiqueta-tspl': tspl, '@/lib/label-expiry': expiry })
const manipulation = '2026-12-01T13:00:00.000Z'
const label = { id: '11111111-1111-4111-8111-111111111111', nome: 'Produto', metodo: 'Refrigerado até 4°C', dataManipulacao: manipulation, respNome: 'Ana', quantidade: 1 }

test('apenas Shari imprime hora, independentemente do prazo ou perfil do usuário', () => {
  for (const admin of [true, false]) for (const hours of [8, 24, 48, 720]) {
    const end = new Date(new Date(manipulation).getTime() + hours * 3600000).toISOString()
    assert.equal(expiry.labelExpiryFormat(manipulation, end, admin, { nome: 'Ketchup' }), 'date')
    assert.equal(expiry.labelExpiryFormat(manipulation, end, admin, { categoria_anvisa: 'shari', nome: 'Arroz japonês' }), 'datetime')
    assert.equal(expiry.labelExpiryFormat(manipulation, end, admin, { nome: 'Shari' }), 'datetime')
    assert.equal(expiry.labelExpiryFormat(manipulation, end, admin, { categoria_anvisa: 'molho_caldo', nome: 'Base shari sú' }), 'date')
  }
})

test('formatos usam o fuso de São Paulo inclusive na virada do dia', () => {
  assert.equal(expiry.formatLabelExpiry('2026-12-03T01:00:00Z'), '02/12/26')
  assert.match(expiry.formatLabelExpiry('2026-12-01T21:00:00Z', 'datetime'), /01\/12\/26.*18:00/)
})

test('Bluetooth e navegador removem ambas as horas; Shari preserva ambas; dados salvos são mantidos', () => {
  for (const categoria_anvisa of ['molho_caldo', 'shari']) for (const hours of [8, 24, 48, 720]) {
    const validade = new Date(new Date(manipulation).getTime() + hours * 3600000).toISOString()
    // Uma preferência antiga de impressão não pode voltar a mostrar hora em outros produtos.
    const data = { ...label, categoria_anvisa, validade, expiryFormat: 'datetime' }
    const command = tspl.buildTSPL(data), html = cart.batchPrintHtml([data])
    const showTime = categoria_anvisa === 'shari'
    assert.equal(/"ATE \d{2}:\d{2}"/.test(command), showTime)
    assert.equal(/MANIPULACAO: .*\d{2}:\d{2}/.test(command), showTime)
    assert.equal(/<strong>[^<]*\d{2}:\d{2}/.test(html), showTime)
    assert.equal(/<span>[^<]*\d{2}:\d{2}/.test(html), showTime)
    assert.equal(data.validade, validade)
    assert.equal(data.dataManipulacao, manipulation)
  }
})
