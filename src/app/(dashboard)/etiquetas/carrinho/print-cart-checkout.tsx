'use client'

import Link from 'next/link'
import { useRef, useState } from 'react'
import { Bluetooth, Minus, Plus, Printer, ShoppingCart, Trash2 } from 'lucide-react'
import { usePrintCart } from '@/components/labels/print-cart'
import { batchBluetoothUrl, batchPrintHtml, MAX_CART_COPIES, type PrintableLabel } from '@/lib/label-print-cart'
import { misePrintLoginPath } from '@/lib/mise-print'

export function PrintCartCheckout({ embedded }: {
  embedded?: { bluetooth: boolean; printerReady: boolean }
} = {}) {
  const cart = usePrintCart()
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [blockedIds, setBlockedIds] = useState<string[]>([])
  const busy = useRef(false)
  if (!cart) return null
  const total = cart.items.reduce((sum, item) => sum + item.quantidade, 0)

  async function print(mode: 'browser' | 'bluetooth') {
    if (!cart || busy.current || !cart.items.length) return
    // Abrir durante o clique evita bloqueio de popup após a consulta assíncrona.
    const printWindow = mode === 'browser' ? window.open('', '_blank') : null
    if (mode === 'browser' && !printWindow) { setError('Permita a abertura da janela de impressão neste navegador.'); return }
    if (printWindow) { printWindow.opener = null; printWindow.document.title = 'MISE · Preparando impressão'; printWindow.document.body.textContent = 'Conferindo as etiquetas do carrinho…' }
    busy.current = true
    setSending(true); setError(''); setNotice(''); setBlockedIds([])
    try {
      const endpoint = embedded ? '/api/labels/print-batch?workspace=freneze' : '/api/labels/print-batch'
      const controller = new AbortController()
      const timeout = window.setTimeout(() => controller.abort(), 30000)
      const response = await fetch(endpoint, { method: 'POST', signal: controller.signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: cart.items.map(({ id, quantidade }) => ({ id, quantidade })) }) })
        .finally(() => window.clearTimeout(timeout))
      if (embedded && (response.redirected || response.status === 401)) {
        printWindow?.close()
        window.location.assign(misePrintLoginPath())
        return
      }
      const result = await response.json().catch(() => null)
      if (!response.ok || !result) { setBlockedIds(result?.blockedIds ?? []); throw new Error(result?.error || 'Não foi possível preparar a impressão. Tente novamente.') }
      const labels: PrintableLabel[] = result.labels
      if (!Array.isArray(labels) || labels.length !== cart.items.length) throw new Error('Não foi possível confirmar todas as etiquetas do lote.')
      if (mode === 'bluetooth') {
        window.location.href = batchBluetoothUrl(labels)
        setNotice('Lote enviado para abrir no MISE Print. Confira a impressão antes de limpar o carrinho.')
      } else if (printWindow && !printWindow.closed) {
        printWindow.document.open(); printWindow.document.write(batchPrintHtml(labels)); printWindow.document.close()
        printWindow.focus()
        setTimeout(() => { if (!printWindow.closed) printWindow.print() }, 250)
        setNotice('Janela de impressão aberta. O carrinho será mantido até você limpá-lo.')
      } else throw new Error('A janela de impressão foi fechada. Tente novamente.')
    } catch (error) { printWindow?.close(); setError(error instanceof Error ? error.message : 'Falha de conexão. Nenhum item foi removido do carrinho.') }
    finally { busy.current = false; setSending(false) }
  }

  return <div className={embedded ? 'mp-cart-content space-y-3' : 'mx-auto max-w-5xl space-y-6 p-6 pb-32'}>
    {!embedded && <>
      <Link href="/etiquetas" className="text-sm text-ink-muted hover:text-ember">← Voltar para Etiquetas</Link>
      <div className="flex flex-wrap items-start justify-between gap-4"><div><h1 className="flex items-center gap-3 text-2xl font-bold text-ink"><ShoppingCart size={24} />Carrinho de impressão</h1><p className="mt-2 text-sm text-ink-muted">Reúna etiquetas de vários produtos e grupos e imprima tudo em um único lote.</p></div><Link href="/etiquetas/grupos" className="rounded-lg border border-edge-strong px-4 py-2 text-sm text-ember">Adicionar de outros grupos</Link></div>
    </>}
    {!cart.ready ? <p role="status" className="text-ink-muted">Carregando carrinho…</p> : !cart.items.length ? <div className="rounded-xl border border-edge bg-surface p-8 text-center"><p className="text-ink">Seu carrinho está vazio.</p>{!embedded && <><p className="mt-2 text-sm text-ink-muted">Escolha um produto nos grupos e use “Gerar e adicionar ao carrinho” na emissão.</p><Link href="/etiquetas/grupos" className="mt-5 inline-block rounded-lg bg-ember px-4 py-2 text-sm font-semibold text-ember-ink">Escolher produtos</Link></>}</div> : <section className="overflow-hidden rounded-xl border border-edge bg-surface" aria-busy={sending}>
      <div className="border-b border-edge p-5"><h2 className="font-semibold text-ink">{cart.items.length} etiqueta{cart.items.length !== 1 ? 's' : ''} diferente{cart.items.length !== 1 ? 's' : ''} · {total} cópia{total !== 1 ? 's' : ''}</h2><p className="mt-1 text-xs text-ink-muted">As datas e as informações salvas serão conferidas novamente antes de imprimir.</p></div>
      <ul className="divide-y divide-edge">{cart.items.map(item => <li key={item.id} className="flex flex-wrap items-center gap-4 p-5">
        <div className="min-w-0 flex-1 basis-40"><p className="font-medium text-ink">{item.nome}</p><p className="mt-1 text-xs text-ink-subtle">#{item.id.slice(0, 6).toUpperCase()}</p>{blockedIds.includes(item.id) && <p className="mt-2 text-xs text-alert-bright">Esta etiqueta não pode ser impressa neste lote. Remova-a ou consulte a operação.</p>}</div>
        {embedded ? <div className="flex items-center gap-2" role="group" aria-label={`Cópias de ${item.nome}`}>
          <button type="button" className="mp-cart-step" aria-label="Diminuir cópias" disabled={sending || item.quantidade <= 1} onClick={() => { setNotice(''); cart.quantity(item.id, item.quantidade - 1) }}><Minus size={17} /></button>
          <span>{item.quantidade}</span>
          <button type="button" className="mp-cart-step" aria-label="Aumentar cópias" disabled={sending || total >= MAX_CART_COPIES} onClick={() => { setNotice(''); cart.quantity(item.id, item.quantidade + 1) }}><Plus size={17} /></button>
        </div> : <label className="text-xs text-ink-muted">Cópias<input type="number" min={1} max={500} step={1} value={item.quantidade} disabled={sending} onChange={event => { setNotice(''); cart.quantity(item.id, Number(event.target.value)) }} className="ml-3 w-20 rounded-lg border border-edge-strong bg-surface-raised px-3 py-2 text-sm text-ink disabled:opacity-40" /></label>}
        <button type="button" disabled={sending} aria-label={`Remover ${item.nome} do carrinho`} onClick={() => { setNotice(''); cart.remove(item.id) }} className="flex min-h-10 items-center gap-2 px-2 text-xs text-alert-bright disabled:opacity-40"><Trash2 size={16} />Remover</button>
      </li>)}</ul>
      <div className="flex flex-wrap items-center gap-3 border-t border-edge p-5">
        {(!embedded || embedded.bluetooth) && <button type="button" disabled={sending || embedded?.printerReady === false} onClick={() => void print('bluetooth')} className="flex min-h-11 items-center gap-2 rounded-lg bg-ember px-4 py-2 text-sm font-semibold text-ember-ink disabled:opacity-40"><Bluetooth size={18} />{sending ? 'Preparando lote…' : 'Imprimir tudo (Bluetooth)'}</button>}
        {(!embedded || !embedded.bluetooth) && <button type="button" disabled={sending} onClick={() => void print('browser')} className="flex min-h-11 items-center gap-2 rounded-lg border border-edge-strong px-4 py-2 text-sm text-ink disabled:opacity-40"><Printer size={18} />{embedded ? 'Imprimir tudo' : 'Imprimir pelo navegador'}</button>}
        {embedded?.printerReady === false && <p className="text-sm text-warn">Selecione a impressora Bluetooth no cabeçalho.</p>}
        <button type="button" disabled={sending} onClick={() => { if (window.confirm('Remover todos os itens do carrinho? As etiquetas salvas continuarão no sistema.')) { cart.clear(); setNotice(''); setError('') } }} className="min-h-11 px-3 text-sm text-ink-muted disabled:opacity-40">Limpar carrinho</button>
      </div>
    </section>}
    {(error || cart.error) && <p role="alert" className="rounded-lg border border-alert/30 bg-alert-soft p-3 text-sm text-alert-bright">{error || cart.error}</p>}
    {notice && <p role="status" className="rounded-lg border border-fresh/30 bg-fresh-soft p-3 text-sm text-fresh-bright">{notice}</p>}
  </div>
}
