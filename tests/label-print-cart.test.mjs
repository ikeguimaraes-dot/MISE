import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import * as jsx from 'react/jsx-runtime'
import { renderToStaticMarkup } from 'react-dom/server'
import { loadTs } from './helpers/load-ts.mjs'

const id = n => `11111111-1111-4111-8111-${String(n).padStart(12, '0')}`
const business = loadTs('src/lib/business-registration.ts')
const rules = loadTs('src/lib/shelf-life.ts')
const expiry = loadTs('src/lib/label-expiry.ts', { '@/lib/shelf-life': rules })
const tspl = loadTs('src/lib/etiqueta-tspl.ts', { '@/lib/label-expiry': expiry })
const model = loadTs('src/lib/label-print-cart.ts', {
  '@/lib/business-registration': business, '@/lib/label-expiry': expiry,
  '@/lib/etiqueta-tspl': { ...tspl, tsplToBase64: text => Buffer.from(text).toString('base64') },
})
const label = (n, quantidade = 1) => ({ id: id(n), nome: `Produto ${n}`, quantidade, metodo: 'Temperatura ambiente', dataManipulacao: '2026-12-01T13:00:00Z', validade: '2026-12-31T13:00:00Z', respNome: 'Ana', marca: 'Marca', lote: `L${n}`, sif: '123' })

test('carrinho reúne etiquetas diferentes e soma cópias do mesmo ID sem duplicar itens', () => {
  let cart = model.addPrintCartItem([], label(1, 2))
  cart = model.addPrintCartItem(cart, label(2, 3))
  cart = model.addPrintCartItem(cart, label(1, 4))
  assert.equal(cart.length, 2)
  assert.equal(cart[0].quantidade, 6)
  assert.equal(cart[1].quantidade, 3)
  assert.equal(model.validatePrintCart(JSON.parse(JSON.stringify(cart))).length, 2)
})

test('limites rejeitam quantidades inválidas, IDs repetidos e lotes excessivos', () => {
  for (const quantidade of [0, -1, 1.5, NaN, Infinity, '2', 501]) assert.throws(() => model.validatePrintCart([{ ...label(1), quantidade }]))
  assert.throws(() => model.validatePrintCart([label(1), label(1)]))
  assert.throws(() => model.validatePrintCart([{ ...label(1), id: 'bad' }]))
  assert.throws(() => model.validatePrintCart(Array.from({ length: 51 }, (_, i) => label(i))))
  assert.throws(() => model.validatePrintCart([label(1, 250), label(2, 251)]))
  assert.equal(model.validatePrintCart([label(1, 250), label(2, 250)]).length, 2)
})

test('Bluetooth envia um único deep link com todos os produtos e suas quantidades na ordem', () => {
  const url = model.batchBluetoothUrl([label(1, 2), label(2, 3)])
  const command = Buffer.from(new URL(url).searchParams.get('data'), 'base64').toString()
  assert.equal((command.match(/SIZE 60 mm, 60 mm/g) || []).length, 2)
  assert.ok(command.includes('PRINT 2\r\nSIZE 60 mm'))
  assert.ok(command.endsWith('PRINT 3\r\n'))
  assert.ok(command.indexOf('Produto 1') < command.indexOf('Produto 2'))
  assert.throws(() => model.batchBluetoothUrl(Array.from({ length: 50 }, (_, i) => ({ ...label(i), metodo: 'Conservação '.repeat(200), nome: 'Produto com nome longo '.repeat(20), marca: 'Marca '.repeat(30), lote: 'L'.repeat(60) }))), /grande/)
})

test('navegador gera uma página por cópia, mantém dados por etiqueta e escapa HTML', () => {
  const html = model.batchPrintHtml([{ ...label(1, 2), nome: '<script>alert(1)</script>', marca: '<img src=x>' }, label(2, 3)])
  assert.equal((html.match(/<section class="label">/g) || []).length, 5)
  assert.ok(html.includes('break-after:page'))
  assert.ok(html.includes('size:60mm 60mm'))
  assert.ok(html.includes('&lt;script&gt;'))
  assert.ok(!html.includes('<script>'))
  assert.equal((html.match(/Produto 2/g) || []).length, 3)
  assert.ok(html.includes('31/12/26'))
  assert.ok(html.includes('Lote: L2'))
})

test('modelo Frêneze imprime a validade ampliada, com ano e hora, e omite a categoria', () => {
  const rice = {
    ...label(1, 3), nome: 'PROD. ARROZ ARBOREO FRNZ - KG', layout: 'freneze',
    categoria: 'Arroz, massas e cereais cozidos', categoria_anvisa: 'arroz_massas_cereais',
    metodo: 'Refrigerado até 4°C',
  }
  const command = tspl.buildTSPL(rice)
  assert.doesNotMatch(command, /massas e cereais/i)
  assert.match(command, /"Refrigerado ate 4 C"/)
  assert.match(command, /"2",0,1,1,"01\/12\/2026"/)
  assert.match(command, /"2",0,2,2,"31\/12\/2026"/)
  assert.match(command, /"ate 10:00"/)
  assert.match(command, /"Marca: Marca \/ Lote: L1 \/ SIF 123"/)
  assert.match(command, /PRINT 1,3\r\n$/)
  const batch = model.batchBluetoothUrl([rice, { ...rice, id: id(2), quantidade: 2 }])
  const decoded = Buffer.from(new URL(batch).searchParams.get('data'), 'base64').toString()
  assert.equal(decoded, command + tspl.buildTSPL({ ...rice, id: id(2), quantidade: 2 }))
  assert.deepEqual(decoded.match(/^PRINT .+/gm), ['PRINT 1,3', 'PRINT 1,2'])
  assert.doesNotMatch(decoded, /^(FEED|FORMFEED|GAPDETECT)\b/m)
  const html = model.batchPrintHtml([rice])
  assert.doesNotMatch(html, /massas e cereais/i)
  assert.match(html, /<strong>31\/12\/2026<\/strong>/)
  assert.match(html, /até 10:00/)
  assert.equal((html.match(/class="label label-freneze"/g) ?? []).length, 3)
})

test('Frêneze reserva espaço para o nome do arroz, conservação, datas e rodapé em células de 12 × 24 pontos', () => {
  const rice = { ...label(1), layout: 'freneze', nome: 'ARROZ BRANCO TP1 - KG', validade: '2027-01-18T17:32:00Z' }
  const command = tspl.buildTSPL(rice)
  assert.match(command, /TEXT 32,24,"2",0,2,2,"ARROZ BRANCO"/)
  assert.match(command, /TEXT 32,76,"2",0,2,2,"TP1 - KG"/)
  assert.match(command, /TEXT 32,172,"2",0,1,1,"Temperatura ambiente"/)
  assert.match(command, /TEXT 32,420,"2",0,1,1,"Resp. Ana"/)
  assert.match(command, /TEXT 364,420,"2",0,1,1,"#111111"/)
  assert.match(tspl.buildTSPL({ ...rice, nome: 'LEITE', metodo: 'Refrigerado até 4°C' }), /TEXT 32,120,"2",0,1,1,"Refrigerado ate 4 C"/)
  assert.match(command, /"2",0,2,2,"18\/01\/2027"/)
  assert.match(command, /"ate 14:32"/)
  for (const data of [
    { ...rice, marca: null, lote: null, sif: null },
    rice,
    { ...rice, nome: 'AB'.repeat(40), metodo: 'Congelado abaixo de -18°C', marca: 'M'.repeat(120), lote: 'L'.repeat(80), sif: '123456' },
    { ...rice, nome: 'PRODUTO '.repeat(30), metodo: 'Refrigerado até 4°C', respNome: 'Responsável '.repeat(10) },
  ]) {
    const boxes = []
    for (const line of tspl.buildTSPL(data).split('\r\n')) {
      if (line.startsWith('TEXT ')) {
        const [, x, y, scaleX, scaleY, value] = line.match(/^TEXT (\d+),(\d+),"2",0,(\d+),(\d+),"(.*)"$/)
        boxes.push({ x: +x, y: +y, right: +x + 12 * scaleX * value.length, bottom: +y + 24 * scaleY })
      } else if (line.startsWith('BAR ')) {
        const [x, y, width, height] = line.slice(4).split(',').map(Number)
        boxes.push({ x, y, right: x + width, bottom: y + height })
      }
    }
    for (const [index, box] of boxes.entries()) {
      assert.ok(box.x >= 32 && box.right <= 448 && box.y >= 24 && box.bottom <= 448)
      for (const other of boxes.slice(index + 1)) {
        assert.ok(box.bottom + 4 <= other.y || other.bottom + 4 <= box.y || box.right + 4 <= other.x || other.right + 4 <= box.x)
      }
    }
  }
})

test('Frêneze envia somente o desenho e as cópias, deixando o controle do papel com a impressora', () => {
  const item = { ...label(1), layout: 'freneze' }
  const single = tspl.buildTSPL(item)
  assert.match(single, /^CLS\r\nTEXT /)
  assert.deepEqual(single.match(/^PRINT .+/gm), ['PRINT 1,1'])
  const labels = [item, { ...label(2, 4), layout: 'freneze' }]
  const url = model.batchBluetoothUrl(labels)
  const batch = Buffer.from(new URL(url).searchParams.get('data'), 'base64').toString()
  for (const line of batch.trim().split('\r\n')) assert.match(line, /^(CLS|TEXT|BAR|PRINT)\b/)
  assert.deepEqual(batch.match(/^PRINT .+/gm), ['PRINT 1,1', 'PRINT 1,4'])
  assert.doesNotMatch(batch, /^(?:FEED|FORMFEED|BACKFEED|HOME|GAPDETECT|AUTODETECT)\b/m)
  assert.throws(() => tspl.buildTSPL({ ...item, quantidade: 0 }))
  assert.throws(() => tspl.buildTSPL({ ...item, nome: ' ' }))
})

function harness({ role = 'cozinheiro', rows, products = [], failure = false } = {}) {
  let calls = 0
  const db = { schema() { return this }, from(table) { return { select(fields) { if (table === 'labels' && fields.includes('ingredients(')) throw new Error('PGRST200: relação entre schemas indisponível'); return this }, in(key, ids) { return Promise.resolve({ data: table === 'labels' ? (rows ?? [{ ...label(1), status: 'ativa', metodo_conservacao: 'Refrigerado até 4°C', data_manipulacao: '2026-12-01T13:00:00Z', validade: new Date(Date.now() + 3600000).toISOString(), created_at: new Date().toISOString(), responsavel_nome: 'Nome salvo' }]).filter(row => ids.includes(row.id)) : products.filter(product => ids.includes(product.id)), error: failure ? { message: 'db error' } : null }) } } } }
  const api = loadTs('src/app/api/labels/print-batch/route.ts', {
    '@/lib/session': { getMiseSession: async () => role ? { role } : null },
    '@/lib/supabase/server': { createServiceClient: () => { calls++; return db } },
    '@/lib/label-print-cart': model, '@/lib/label-expiry': expiry,
    'next/server': { NextResponse: { json: (body, options) => ({ body, status: options.status, headers: options.headers }) } },
  })
  return { calls: () => calls, post: (items = [label(1)]) => api.POST({ nextUrl: new URL('http://localhost/api/labels/print-batch'), json: async () => ({ items }) }) }
}

test('lote exige sessão e valida todo o pedido antes de consultar o banco', async () => {
  const guest = harness({ role: null })
  assert.equal((await guest.post()).status, 401)
  assert.equal(guest.calls(), 0)
  const app = harness()
  for (const items of [[], [{ ...label(1), quantidade: 0 }], [label(1), label(1)]]) assert.equal((await app.post(items)).status, 400)
  assert.equal(app.calls(), 0)
})

test('servidor ignora nome e datas enviados e usa os dados atuais sem criar novas etiquetas', async () => {
  const result = await harness().post([{ ...label(1, 2), nome: 'Falso', validade: '2099-01-01' }])
  assert.equal(result.status, 200)
  assert.equal(result.body.labels[0].nome, 'Produto 1')
  assert.equal(result.body.labels[0].respNome, 'Nome salvo')
  assert.equal(result.body.labels[0].metodo, 'Refrigerado até 4°C')
  assert.notEqual(result.body.labels[0].validade, '2099-01-01')
  assert.equal(result.body.labels[0].quantidade, 2)
  assert.equal(result.headers['Cache-Control'], 'no-store')
})

test('uma etiqueta apagada impede lote parcial e informa o ID bloqueado', async () => {
  const result = await harness().post([label(1), label(2)])
  assert.equal(result.status, 409)
  assert.equal(result.body.blockedIds[0], id(2))
  assert.equal(result.body.labels, undefined)
  assert.equal((await harness({ failure: true }).post()).status, 500)
})

test('não admins mantêm janela de três horas e não imprimem etiquetas finalizadas ou vencidas', async () => {
  const row = { ...label(1), status: 'ativa', metodo_conservacao: 'Temperatura ambiente', data_manipulacao: '2026-12-01T13:00:00Z', created_at: new Date().toISOString(), validade: new Date(Date.now() + 86400000).toISOString() }
  for (const change of [{ created_at: new Date(Date.now() - 3 * 3600000).toISOString() }, { status: 'consumida' }, { status: 'descartada' }, { validade: new Date(Date.now() - 1).toISOString() }]) {
    for (const role of ['gerente', 'cozinheiro']) assert.equal((await harness({ role, rows: [{ ...row, ...change }] }).post()).status, 409)
    assert.equal((await harness({ role: 'admin', rows: [{ ...row, ...change }] }).post()).status, 200)
  }
})

test('checkout mostra produtos de grupos diferentes, quantidades e os dois modos de impressão', async () => {
  const icons = await import('lucide-react')
  const { PrintCartCheckout } = loadTs('src/app/(dashboard)/etiquetas/carrinho/print-cart-checkout.tsx', {
    react: React, 'react/jsx-runtime': jsx, 'lucide-react': icons,
    'next/link': { default: props => React.createElement('a', props) },
    '@/components/labels/print-cart': { usePrintCart: () => ({ items: [label(1, 2), label(2, 3)], ready: true, error: '' }) },
    '@/lib/label-print-cart': model,
    '@/lib/mise-print': loadTs('src/lib/mise-print.ts'),
    '@/lib/label-print-browser': {},
    '@/components/labels/print-quantity': loadTs('src/components/labels/print-quantity.tsx', {
      'react/jsx-runtime': jsx, 'lucide-react': icons, '@/lib/label-print-cart': model,
    }),
  })
  const html = renderToStaticMarkup(React.createElement(PrintCartCheckout))
  assert.match(html, /Produto 1/); assert.match(html, /Produto 2/)
  assert.match(html, /5 cópia/); assert.match(html, /value="2"/); assert.match(html, /value="3"/)
  assert.match(html, /Imprimir tudo \(Bluetooth\)/); assert.match(html, /Imprimir pelo navegador/)
  const embedded = renderToStaticMarkup(React.createElement(PrintCartCheckout, {
    embedded: { bluetooth: true, printerReady: false },
  }))
  assert.match(embedded, /Aumentar cópias/)
  assert.match(embedded, /Selecione a impressora Bluetooth/)
  assert.match(embedded, /aria-label="Cópias de Produto 1".*value="2"/)
  assert.doesNotMatch(embedded, /Imprimir pelo navegador|href=/)
})


test('carrinho encontra categoria na consulta pública sem depender de relação entre schemas', async () => {
  const row = { ...label(1), nome: 'Arroz japonês', ingredient_id: id(20), status: 'ativa', metodo_conservacao: 'Temperatura ambiente', data_manipulacao: new Date().toISOString(), validade: new Date(Date.now() + 8 * 3600000).toISOString(), created_at: new Date().toISOString(), responsavel_nome: 'Ana' }
  const result = await harness({ rows: [row], products: [{ id: id(20), categoria_anvisa: 'shari' }] }).post()
  assert.equal(result.status, 200)
  assert.equal(result.body.labels[0].categoria_anvisa, 'shari')
  assert.equal(result.body.labels[0].expiryFormat, 'datetime')
})
