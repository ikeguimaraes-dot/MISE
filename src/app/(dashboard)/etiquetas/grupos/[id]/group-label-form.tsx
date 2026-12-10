'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { Printer, Tag } from 'lucide-react'
import { calculateExpiry, expiryToLocalInput, getProductShelfLifeRule, getMeetShelfLifeRule, MEET_POLICY_ENABLED } from '@/lib/shelf-life'
import { batchBluetoothUrl, batchPrintHtml, MAX_CART_COPIES, MAX_CART_ITEMS, type PrintableLabel } from '@/lib/label-print-cart'
import { changeGroupManipulation, validateGroupLabelRequest, type GroupLabelRequest } from '@/lib/group-labels'

type Product = { id: string; nome: string; categoria_anvisa: string | null; metodo_conservacao: string | null; prazo_validade_horas: number | null; prazo_horas_calculado?: number; erro_validade?: string }
type Responsible = { id: string; nome: string; unit_ids: string[] }

export function GroupLabelForm({ groupId, employeeId, products, units, responsaveis, isAdmin = false }: { groupId: string; employeeId: string; products: Product[]; units: { id: string; name: string }[]; responsaveis: Responsible[]; isAdmin?: boolean }) {
  const [selected, setSelected] = useState<Record<string, string>>({})
  const [unit, setUnit] = useState('')
  const meetUnit = MEET_POLICY_ENABLED
  function productRule(product: Product) {
    return meetUnit ? getMeetShelfLifeRule(product.categoria_anvisa, product.metodo_conservacao || '', product.prazo_validade_horas) : getProductShelfLifeRule(product.categoria_anvisa, product.metodo_conservacao || '', product.prazo_validade_horas, product.prazo_validade_horas)
  }
  const [responsible, setResponsible] = useState('')
  const [mode, setMode] = useState<'bluetooth' | 'browser'>('bluetooth')
  const [ready, setReady] = useState(false)
  const [locked, setLocked] = useState(false)
  const [generated, setGenerated] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [problems, setProblems] = useState<Record<string, string>>({})
  const [referenceTime, setReferenceTime] = useState('')
  const [manipulations, setManipulations] = useState<Record<string, string>>({})
  const [expiries, setExpiries] = useState<Record<string, string>>({})
  const attempt = useRef<GroupLabelRequest | null>(null)
  const sending = useRef(false)
  const errorNotice = useRef<HTMLParagraphElement>(null)
  const storageKey = `mise:group-labels:v1:${employeeId}:${groupId}`
  const selectedIds = products.filter(product => product.id in selected).map(product => product.id)

  function changeManipulation(productId: string, value: string) {
    const next = changeGroupManipulation(productId, value, selectedIds, manipulations, expiries)
    setManipulations(next.manipulations); setExpiries(next.expiries)
  }

  useEffect(() => {
    if (!error) return
    errorNotice.current?.focus({ preventScroll: true })
    errorNotice.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [error])
  const total = Object.values(selected).reduce((sum, quantity) => sum + (Number(quantity) || 0), 0)
  const count = Object.keys(selected).length
  const invalid = Object.values(selected).some(quantity => !Number.isSafeInteger(Number(quantity)) || Number(quantity) < 1 || Number(quantity) > MAX_CART_COPIES)
  const unitResponsibles = responsaveis.filter(person => person.unit_ids.includes(unit))
  const configuration = Object.fromEntries(products.map(product => {
    try {
      if (!meetUnit && product.erro_validade) throw new Error(product.erro_validade)
      if (!product.metodo_conservacao) throw new Error('Conservação pendente')
      productRule(product)
      return [product.id, '']
    } catch { return [product.id, 'Conservação ou validade pendente no cadastro.'] }
  }))

  useEffect(() => {
    setReferenceTime(new Date().toISOString())
    try {
      const saved = sessionStorage.getItem(storageKey)
      if (saved) {
        const parsed = JSON.parse(saved)
        const request = validateGroupLabelRequest(parsed.request)
        if (request.group_id !== groupId) throw new Error('Grupo inválido')
        attempt.current = request
        setSelected(Object.fromEntries(request.items.map(item => [item.ingredient_id, String(item.quantidade)])))
        setUnit(request.unit_id); setResponsible(request.responsavel_id)
        setLocked(true); setGenerated(parsed.generated === true)
        if (typeof parsed.referenceTime === 'string' && Number.isFinite(new Date(parsed.referenceTime).getTime())) setReferenceTime(parsed.referenceTime)
        if (isAdmin) {
          setManipulations(Object.fromEntries(request.items.filter(item => item.data_manipulacao).map(item => [item.ingredient_id, item.data_manipulacao!])))
          setExpiries(Object.fromEntries(request.items.filter(item => item.validade_manual).map(item => [item.ingredient_id, item.validade_manual!])))
          if (parsed.generated && parsed.dates) {
            const dates = request.items.flatMap(item => {
              const date = parsed.dates[item.ingredient_id]
              return date && typeof date.manipulation === 'string' && typeof date.expiry === 'string' && Number.isFinite(new Date(date.manipulation).getTime()) && Number.isFinite(new Date(date.expiry).getTime()) ? [{ ingredient_id: item.ingredient_id, ...date }] : []
            })
            setManipulations(Object.fromEntries(dates.map(date => [date.ingredient_id, expiryToLocalInput(date.manipulation)])))
            setExpiries(Object.fromEntries(dates.map(date => [date.ingredient_id, expiryToLocalInput(date.expiry)])))
          }
        }
        setNotice('Seleção recuperada. Você pode continuar a impressão ou iniciar outra seleção.')
      }
    } catch { setError('Não foi possível recuperar a seleção anterior. Confira as etiquetas já salvas antes de gerar novamente.') }
    setReady(true)
  }, [storageKey, groupId, isAdmin])

  useEffect(() => {
    if (!ready || locked) return
    const timer = setInterval(() => setReferenceTime(new Date().toISOString()), 30000)
    return () => clearInterval(timer)
  }, [ready, locked])

  function remember(request: GroupLabelRequest, completed: boolean, labels?: PrintableLabel[]) {
    const dates = labels ? Object.fromEntries(request.items.map(item => { const label = labels.find(label => label.id === item.id)!; return [item.ingredient_id, { manipulation: label.dataManipulacao, expiry: label.validade }] })) : undefined
    try { sessionStorage.setItem(storageKey, JSON.stringify({ request, generated: completed, referenceTime, dates })) }
    catch { setNotice('Mantenha esta página aberta até concluir a impressão; o navegador não permitiu guardar a seleção.') }
  }

  function newSelection() {
    if (locked && !window.confirm('Iniciar outra seleção? Etiquetas já geradas serão mantidas no sistema.')) return
    try { sessionStorage.removeItem(storageKey) } catch { setError('Não foi possível limpar a seleção salva. Tente novamente.'); return }
    attempt.current = null; setLocked(false); setGenerated(false); setSelected({}); setError(''); setNotice(''); setProblems({})
    setManipulations({}); setExpiries({}); setReferenceTime(new Date().toISOString())
  }

  async function generate(event: React.FormEvent) {
    event.preventDefault()
    if (sending.current || !ready || !count || invalid || total > MAX_CART_COPIES) return
    let request: GroupLabelRequest
    try {
      request = attempt.current ?? validateGroupLabelRequest({ group_id: groupId, unit_id: unit, responsavel_id: responsible, items: Object.entries(selected).map(([ingredient_id, quantity]) => ({ id: crypto.randomUUID(), ingredient_id, quantidade: Number(quantity), ...(isAdmin && manipulations[ingredient_id] ? { data_manipulacao: manipulations[ingredient_id] } : {}), ...(isAdmin && expiries[ingredient_id] ? { validade_manual: expiries[ingredient_id] } : {}) })) })
    } catch (error) { setError(error instanceof Error ? error.message : 'Confira a seleção.'); return }
    const printWindow = mode === 'browser' ? window.open('', '_blank') : null
    if (mode === 'browser' && !printWindow) { setError('Permita a abertura da janela de impressão neste navegador.'); return }
    if (printWindow) { printWindow.opener = null; printWindow.document.title = 'MISE · Gerando grupo'; printWindow.document.body.textContent = 'Gerando as etiquetas selecionadas…' }
    attempt.current = request; setLocked(true); remember(request, generated)
    sending.current = true; setBusy(true); setError(''); setNotice(''); setProblems({})
    try {
      const response = await fetch('/api/labels/generate-group', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(45000), body: JSON.stringify(request) })
      const result = await response.json().catch(() => null)
      if (!response.ok || !result) {
        if (Array.isArray(result?.problems)) setProblems(Object.fromEntries(result.problems.map((problem: { ingredient_id: string; error: string }) => [problem.ingredient_id, problem.error])))
        // 400/422 garantem que a validação recusou a tentativa antes do INSERT.
        if (response.status === 400 || response.status === 422) { attempt.current = null; setLocked(false); try { sessionStorage.removeItem(storageKey) } catch { /* A próxima tentativa usa novos IDs somente após falha de validação. */ } }
        throw new Error(result?.error || 'Não foi possível confirmar a geração. Tente novamente nesta mesma seleção.')
      }
      const labels: PrintableLabel[] = result.labels
      if (!Array.isArray(labels) || labels.length !== request.items.length || request.items.some(item => !labels.some(label => label.id === item.id && label.quantidade === item.quantidade))) throw new Error('Não foi possível confirmar o lote inteiro. Tente novamente com esta seleção.')
      setGenerated(true); remember(request, true, labels)
      if (isAdmin) {
        setManipulations(Object.fromEntries(request.items.map(item => [item.ingredient_id, expiryToLocalInput(labels.find(label => label.id === item.id)!.dataManipulacao)])))
        setExpiries(Object.fromEntries(request.items.map(item => [item.ingredient_id, expiryToLocalInput(labels.find(label => label.id === item.id)!.validade)])))
      }
      if (mode === 'bluetooth') {
        window.location.href = batchBluetoothUrl(labels)
        setNotice('Grupo gerado e enviado para abrir no MISE Print. Confira a saída na impressora. Repetir a impressão usa as mesmas etiquetas, sem gerar outras.')
      } else if (printWindow && !printWindow.closed) {
        printWindow.document.open(); printWindow.document.write(batchPrintHtml(labels)); printWindow.document.close(); printWindow.focus()
        setTimeout(() => { if (!printWindow.closed) printWindow.print() }, 250)
        setNotice('Grupo gerado. A janela reúne todas as cópias selecionadas. Cancelar a impressão mantém as etiquetas salvas para tentar novamente.')
      } else throw new Error('As etiquetas foram geradas, mas a janela foi fechada. Clique em imprimir novamente.')
    } catch (error) { printWindow?.close(); setError(error instanceof Error && error.name !== 'TimeoutError' ? error.message : 'A conexão demorou. Tente novamente com esta seleção; as etiquetas já salvas não serão duplicadas.') }
    finally { sending.current = false; setBusy(false) }
  }

  return <form onSubmit={generate} className="space-y-5 pb-24">
    <div className="grid gap-4 rounded-xl border border-edge bg-surface p-5 sm:grid-cols-2">
      <label className="text-sm text-ink">Unidade<select required disabled={!ready || locked || busy} value={unit} onChange={event => { setUnit(event.target.value); setResponsible('') }} className="mt-2 block w-full rounded-lg border border-edge-strong bg-surface-raised px-3 py-2.5 text-sm disabled:opacity-60"><option value="">Selecionar unidade</option>{units.map(unit => <option key={unit.id} value={unit.id}>{unit.name}</option>)}</select></label>
      <label className="text-sm text-ink">Responsável<select required disabled={!ready || !unit || locked || busy} value={responsible} onChange={event => setResponsible(event.target.value)} className="mt-2 block w-full rounded-lg border border-edge-strong bg-surface-raised px-3 py-2.5 text-sm disabled:opacity-60"><option value="">Selecionar responsável</option>{unitResponsibles.map(person => <option key={person.id} value={person.id}>{person.nome}</option>)}</select></label>
      <p className="text-xs text-ink-muted sm:col-span-2">Unidade e responsável serão usados em todas as etiquetas selecionadas. Cada produto mantém a conservação, o lote e a validade do seu cadastro. As etiquetas anteriores são mantidas.</p>
    </div>
    {isAdmin && <p className="text-sm text-ink-muted">Ao alterar a manipulação da primeira etiqueta selecionada, a data é aplicada às demais selecionadas. Cada produto mantém seu próprio prazo de validade.</p>}
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold text-ink">Produtos do grupo</h2><div className="flex gap-4 text-sm"><button type="button" disabled={!ready || locked || busy} onClick={() => { const eligible = products.filter(product => !configuration[product.id]); if (eligible.length > MAX_CART_ITEMS) { setError('Selecione até 50 produtos por lote.'); return } setSelected(Object.fromEntries(eligible.map(product => [product.id, selected[product.id] ?? '1']))); setError('') }} className="text-ember disabled:opacity-40">Selecionar todos disponíveis</button><button type="button" disabled={locked || busy} onClick={() => { setSelected({}); setProblems({}); setError('') }} className="text-ink-muted disabled:opacity-40">Desmarcar todos</button></div></div>
    <ul className="divide-y divide-edge overflow-hidden rounded-xl border border-edge bg-surface">{products.map(product => {
      const checked = product.id in selected
      const problem = problems[product.id] || configuration[product.id]
      const displayHours = meetUnit && !problem ? productRule(product).prazo_horas : product.prazo_horas_calculado
      const manipulation = manipulations[product.id] ?? (referenceTime ? expiryToLocalInput(referenceTime) : '')
      let predictedExpiry = ''
      try {
        const hours = meetUnit ? productRule(product).prazo_horas : product.prazo_horas_calculado ?? productRule(product).prazo_horas
        if (manipulation) predictedExpiry = expiryToLocalInput(calculateExpiry(manipulation, hours))
      } catch { /* Produtos sem padrão são indicados acima. */ }
      return <li key={product.id} className={`flex flex-wrap items-center gap-4 p-4 sm:p-5 ${checked ? 'bg-ember-soft/40' : ''}`}>
        <input id={`select-${product.id}`} aria-label={`Selecionar ${product.nome}`} type="checkbox" checked={checked} disabled={!ready || locked || busy || Boolean(configuration[product.id])} onChange={event => { setSelected(current => { const next = { ...current }; if (event.target.checked) next[product.id] = '1'; else delete next[product.id]; return next }); setError('') }} className="size-5 shrink-0 accent-ember" />
        <div className="min-w-0 flex-1 basis-36"><label htmlFor={`select-${product.id}`} className="cursor-pointer font-medium text-ink">{product.nome}</label><p className="mt-1 text-xs text-ink-muted">{product.metodo_conservacao || 'Conservação pendente'}{displayHours ? ` · ${displayHours % 24 === 0 ? `${displayHours / 24} dia(s)` : `${displayHours}h`}` : ''}</p>{problem && <p className="mt-2 text-xs text-warn-bright">{problem}</p>}<Link href={`/etiquetas/nova?ingredient=${encodeURIComponent(product.id)}`} className="mt-2 inline-flex items-center gap-1 text-xs text-ink-subtle underline"><Tag size={12} />Emitir individualmente</Link></div>
        <label className="text-xs text-ink-muted">Etiquetas<input aria-label={`Quantidade de etiquetas de ${product.nome}`} type="number" min={1} max={500} step={1} value={selected[product.id] ?? '1'} disabled={!checked || locked || busy} onChange={event => setSelected(current => ({ ...current, [product.id]: event.target.value }))} className="ml-3 w-20 rounded-lg border border-edge-strong bg-surface-raised px-3 py-2.5 text-sm text-ink disabled:opacity-40" /></label>
        {isAdmin && <div className="grid w-full gap-3 border-t border-edge pt-4 sm:grid-cols-2">
          <label className="text-xs text-ink-muted">Manipulação (admin)<input aria-label={`Data de manipulação de ${product.nome}`} type="datetime-local" value={manipulation} disabled={!checked || locked || busy} onChange={event => changeManipulation(product.id, event.target.value)} className="mt-2 block w-full rounded-lg border border-edge-strong bg-surface-raised px-3 py-2 text-sm text-ink disabled:opacity-40" /></label>
          <label className="text-xs text-ink-muted">Validade prevista / ajuste (admin)<input aria-label={`Data de validade de ${product.nome}`} type="datetime-local" value={expiries[product.id] ?? predictedExpiry} disabled={!checked || locked || busy} onChange={event => setExpiries(current => ({ ...current, [product.id]: event.target.value }))} className="mt-2 block w-full rounded-lg border border-edge-strong bg-surface-raised px-3 py-2 text-sm text-ink disabled:opacity-40" /></label>
          <p className="text-xs text-ink-subtle sm:col-span-2">Horário de São Paulo. Apenas Shari imprime data e hora; os demais produtos imprimem somente as datas.</p>
        </div>}
      </li>
    })}</ul>
    {!products.length && <p className="text-sm text-ink-muted">Nenhum produto ativo neste grupo. Escolha um subgrupo acima para consultar outros produtos.</p>}
    {error && <p ref={errorNotice} tabIndex={-1} role="alert" className="scroll-m-8 rounded-lg border border-alert/30 bg-alert-soft p-4 text-sm text-alert-bright">{error}</p>}
    {notice && <p role="status" className="rounded-lg border border-fresh/30 bg-fresh-soft p-4 text-sm text-fresh-bright">{notice}</p>}
    <div className="sticky bottom-20 z-20 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-ember/30 bg-surface p-5 shadow-xl">
      <div><p className="font-semibold text-ink">{count} produto{count !== 1 ? 's' : ''} · {total} etiqueta{total !== 1 ? 's' : ''}</p><p className="mt-1 text-xs text-ink-muted">{generated ? 'Lote já salvo. Reimprimir não gera duplicatas.' : 'Marque os produtos e defina as quantidades antes de gerar.'}</p>{(invalid || count > MAX_CART_ITEMS || total > MAX_CART_COPIES) && <p role="alert" className="mt-2 text-xs text-alert-bright">Use quantidades inteiras: até 50 produtos e 500 etiquetas por lote.</p>}</div>
      <div className="flex flex-wrap items-center gap-3"><label className="text-xs text-ink-muted">Impressão<select value={mode} disabled={busy} onChange={event => setMode(event.target.value as 'bluetooth' | 'browser')} className="ml-2 rounded-lg border border-edge-strong bg-surface-raised px-3 py-2.5 text-sm text-ink"><option value="bluetooth">Bluetooth · MISE Print</option><option value="browser">Navegador</option></select></label>
        <button type="submit" disabled={!ready || busy || !count || !unit || !responsible || invalid || count > MAX_CART_ITEMS || total > MAX_CART_COPIES} className="flex min-h-11 items-center gap-2 rounded-lg bg-ember px-4 py-2.5 text-sm font-semibold text-ember-ink disabled:opacity-40"><Printer size={17} />{busy ? 'Gerando grupo…' : generated ? 'Imprimir grupo novamente' : locked ? 'Tentar gerar grupo novamente' : 'Gerar grupo'}</button>
        {locked && <button type="button" disabled={busy} onClick={newSelection} className="min-h-11 px-2 text-sm text-ink-muted disabled:opacity-40">Nova seleção</button>}
      </div>
    </div>
  </form>
}
