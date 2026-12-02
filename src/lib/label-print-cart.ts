import { isUuid } from '@/lib/business-registration'
import { buildTSPL, tsplToBase64, type EtiquetaTsplData } from '@/lib/etiqueta-tspl'
import { escapeLabelHtml, inspectionText, formatLabelExpiry } from '@/lib/label-expiry'

export const MAX_CART_ITEMS = 50
export const MAX_CART_COPIES = 500
export type PrintCartItem = { id: string; nome: string; quantidade: number }
export type PrintableLabel = Omit<EtiquetaTsplData, 'dataManipulacao' | 'validade'> & { dataManipulacao: string; validade: string; quantidade: number }

export function validatePrintCart(value: unknown): PrintCartItem[] {
  if (!Array.isArray(value) || value.length > MAX_CART_ITEMS) throw new Error(`O carrinho aceita até ${MAX_CART_ITEMS} etiquetas diferentes.`)
  const ids = new Set<string>()
  let copies = 0
  return value.map(item => {
    if (!item || typeof item !== 'object' || !isUuid(item.id) || ids.has(item.id)) throw new Error('O carrinho contém uma etiqueta inválida ou repetida.')
    if (!Number.isSafeInteger(item.quantidade) || item.quantidade < 1 || item.quantidade > MAX_CART_COPIES) throw new Error('Informe uma quantidade inteira de 1 a 500.')
    copies += item.quantidade
    if (copies > MAX_CART_COPIES) throw new Error(`Imprima até ${MAX_CART_COPIES} cópias por lote.`)
    ids.add(item.id)
    return { id: item.id, nome: typeof item.nome === 'string' ? item.nome.slice(0, 250) : 'Etiqueta', quantidade: item.quantidade }
  })
}

export function addPrintCartItem(items: PrintCartItem[], item: PrintCartItem): PrintCartItem[] {
  const previous = items.find(entry => entry.id === item.id)
  return validatePrintCart(previous ? items.map(entry => entry.id === item.id ? { ...entry, quantidade: entry.quantidade + item.quantidade } : entry) : [...items, item])
}

export function batchBluetoothUrl(labels: PrintableLabel[]): string {
  if (!labels.length) throw new Error('Adicione etiquetas ao carrinho.')
  validatePrintCart(labels)
  const tspl = labels.map(label => buildTSPL(label)).join('')
  const url = `miseprint://print?data=${encodeURIComponent(tsplToBase64(tspl))}`
  if (url.length > 60000) throw new Error('Este lote está grande para o Bluetooth. Reduza os itens ou use a impressão pelo navegador.')
  return url
}

export function batchPrintHtml(labels: PrintableLabel[]): string {
  if (!labels.length) throw new Error('Adicione etiquetas ao carrinho.')
  validatePrintCart(labels)
  const fmt = (date: string) => new Date(date).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })
  const pages = labels.flatMap(label => Array.from({ length: label.quantidade }, () => `<section class="label">
    <header><h1>${escapeLabelHtml(label.nome)}</h1><p>${escapeLabelHtml(label.metodo ?? '')}</p></header>
    <div class="metadata">${[label.marca ? `Marca: ${label.marca}` : '', label.lote ? `Lote: ${label.lote}` : '', inspectionText(label.sif, label.selo)].filter(Boolean).map(text => `<p>${escapeLabelHtml(text)}</p>`).join('')}</div>
    <div class="dates"><p><b>MANIPULAÇÃO</b><span>${fmt(label.dataManipulacao)}</span></p><p><b>VALIDADE</b><strong>${formatLabelExpiry(label.validade, label.expiryFormat)}</strong></p></div>
    <footer><p><b>RESP.:</b> ${escapeLabelHtml(label.respNome)}</p><small>#${escapeLabelHtml(label.id.slice(0, 6).toUpperCase())}</small></footer>
  </section>`)).join('')
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>MISE · Carrinho de impressão</title><style>
  @page{size:60mm 60mm;margin:0}*{box-sizing:border-box}html,body{margin:0;padding:0;font-family:monospace;color:#000;background:#fff}
  .label{width:60mm;height:60mm;padding:4mm;display:flex;flex-direction:column;justify-content:space-between;overflow:hidden;break-inside:avoid;break-after:page}.label:last-child{break-after:auto}
  h1{font-size:13pt;line-height:1.1;margin:0;overflow-wrap:anywhere;max-height:20mm;overflow:hidden}header{min-height:0;overflow:hidden}p{margin:0;overflow-wrap:anywhere}header p,.metadata{font-size:7pt;line-height:1.25}.metadata p{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.dates,footer{flex-shrink:0}.dates{border-top:1px solid;border-bottom:1px solid;padding:2mm 0;font-size:8pt}.dates p{display:flex;justify-content:space-between;gap:1mm;line-height:1.5}.dates strong{font-size:9pt}footer{font-size:8pt}small{font-size:7pt}
  </style></head><body>${pages}</body></html>`
}
