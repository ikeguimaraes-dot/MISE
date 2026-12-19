'use client'

import { useState, useRef, type FormEvent } from 'react'
import { Bluetooth, FolderTree, Printer, ShoppingCart, X } from 'lucide-react'
import { usePrintCart } from '@/components/labels/print-cart'
import { PrintQuantity } from '@/components/labels/print-quantity'
import type { GroupLabelItem } from '@/lib/group-labels'
import { openLabelPrintWindow, printLabelsInWindow } from '@/lib/label-print-browser'
import { batchBluetoothUrl, MAX_CART_COPIES, MAX_CART_ITEMS, type PrintableLabel } from '@/lib/label-print-cart'
import { MISE_PRINT_API, misePrintLoginPath, type PrintGroup, type PrintProduct, type PrintResponsavel } from '@/lib/mise-print'
import { ProductPicker } from './product-picker'

const GROUPS_API = `${MISE_PRINT_API}/groups`

async function groupRequest<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(path, {
    method, signal: AbortSignal.timeout(45000),
    ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
  })
  if (response.redirected || response.status === 401) {
    window.location.assign(misePrintLoginPath())
    throw new Error('Sua sessão expirou. Entre novamente.')
  }
  const result = await response.json().catch(() => null)
  if (!response.ok || !result) throw new Error(result?.error || 'Não foi possível concluir a operação. Tente novamente.')
  return result
}

export function PrintGroups({ products, responsaveis, defaultResponsible, canManage, bluetooth, paperPitchMm, printerReady, printerBusy, choosePrinter }: {
  products: PrintProduct[] | null
  responsaveis: PrintResponsavel[]
  defaultResponsible: string
  canManage: boolean
  bluetooth: boolean
  paperPitchMm: number
  printerReady: boolean
  printerBusy?: boolean
  choosePrinter: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const cart = usePrintCart()
  const [groups, setGroups] = useState<PrintGroup[]>([])
  const [unitId, setUnitId] = useState('')
  const [groupId, setGroupId] = useState('')
  const [responsible, setResponsible] = useState('')
  const [selection, setSelection] = useState<Record<string, number>>({})
  const [membership, setMembership] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [newName, setNewName] = useState('')
  const [parentId, setParentId] = useState('')
  const [productQuery, setProductQuery] = useState('')
  const [picked, setPicked] = useState<PrintProduct | null>(null)
  const attempt = useRef<{ key: string; ids: Record<string, string> } | null>(null)
  const active = useRef(false)

  const members = (products ?? []).filter(product => (membership[product.id] ?? product.group_id) === groupId)
  const selected = members.filter(product => selection[product.id] != null)
  const total = selected.reduce((sum, product) => sum + selection[product.id], 0)
  const names = new Map(groups.map(group => [group.id, group.name]))
  const currentPickedGroup = picked ? membership[picked.id] ?? picked.group_id ?? null : null
  const overLimit = total > MAX_CART_COPIES || selected.length > MAX_CART_ITEMS
  const canSubmit = Boolean(unitId && groupId && responsible && selected.length && !overLimit)

  async function perform<T>(action: () => Promise<T>) {
    if (active.current) return
    active.current = true
    setBusy(true)
    setError('')
    setNotice('')
    try { return await action() }
    catch (error) { setError(error instanceof Error ? error.message : 'Não foi possível concluir a operação.') }
    finally { active.current = false; setBusy(false) }
  }

  function load() {
    return perform(async () => {
      const data = await groupRequest<{ groups: PrintGroup[]; unitId: string }>(GROUPS_API)
      setGroups(data.groups)
      setUnitId(data.unitId)
      if (!data.groups.some(group => group.id === groupId)) selectGroup('')
    })
  }

  function selectGroup(id: string) {
    setGroupId(id)
    setSelection({})
    setPicked(null)
    setProductQuery('')
    setError('')
    setNotice('')
    attempt.current = null
  }

  function createGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void perform(async () => {
      const { group } = await groupRequest<{ group: PrintGroup }>(GROUPS_API, 'POST', { name: newName, parentId: parentId || null })
      setGroups(current => [...current, group].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')))
      selectGroup(group.id)
      setNewName('')
      setParentId('')
      setNotice(`Grupo “${group.name}” criado.`)
    })
  }

  function addProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!picked || !groupId || currentPickedGroup === groupId) return
    void perform(async () => {
      await groupRequest(GROUPS_API, 'PATCH', { groupId, productId: picked.id, currentGroupId: currentPickedGroup })
      setMembership(current => ({ ...current, [picked.id]: groupId }))
      setPicked(null)
      setProductQuery('')
      setNotice(`${picked.nome} adicionado ao grupo.`)
    })
  }

  function toggle(id: string, checked: boolean) {
    setSelection(current => {
      if (checked) return { ...current, [id]: 1 }
      const next = { ...current }
      delete next[id]
      return next
    })
  }

  function submit(toCart: boolean) {
    if (!canSubmit || active.current || (toCart && !cart?.ready)) return
    if (!toCart && !printerReady) { if (!printerBusy) choosePrinter(); return }
    void perform(async () => {
      const popup = !toCart && !bluetooth ? openLabelPrintWindow() : null
      try {
        const key = JSON.stringify([groupId, responsible, selected.map(product => product.id)])
        if (attempt.current?.key !== key) {
          attempt.current = { key, ids: Object.fromEntries(selected.map(product => [product.id, crypto.randomUUID()])) }
        }
        const items: GroupLabelItem[] = selected.map(product => ({
          id: attempt.current!.ids[product.id], ingredient_id: product.id, quantidade: selection[product.id],
        }))
        const response = await fetch('/api/labels/generate-group?workspace=freneze', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(45000),
          body: JSON.stringify({ group_id: groupId, unit_id: unitId, responsavel_id: responsible, items }),
        })
        if (response.redirected || response.status === 401) {
          window.location.assign(misePrintLoginPath())
          throw new Error('Sua sessão expirou. Entre novamente.')
        }
        const result = await response.json().catch(() => null)
        if (!response.ok || !Array.isArray(result?.labels) || result.labels.length !== selected.length) {
          const problems = (result?.problems ?? []).map((problem: { ingredient_id: string; error: string }) =>
            `${selected.find(product => product.id === problem.ingredient_id)?.nome ?? 'Produto'} — ${problem.error}`).join(' ')
          throw new Error(problems || result?.error || 'Não foi possível preparar todas as etiquetas do grupo.')
        }
        const labels: PrintableLabel[] = result.labels.map((label: PrintableLabel) => ({ ...label, layout: 'freneze', paperPitchMm }))
        if (toCart) {
          if (cart?.addMany(labels.map(({ id, nome, quantidade }) => ({ id, nome, quantidade })))) {
            attempt.current = null
            setSelection({})
            setNotice(`${total} ${total === 1 ? 'cópia adicionada' : 'cópias adicionadas'} ao carrinho.`)
          }
        } else if (bluetooth) {
          window.location.href = batchBluetoothUrl(labels)
          setNotice('Lote enviado. Confira a impressão na impressora Bluetooth.')
        } else if (popup) printLabelsInWindow(popup, labels)
      } catch (error) {
        popup?.close()
        throw error
      }
    })
  }

  return <>
    <button className="mp-groups-trigger" type="button" aria-haspopup="dialog" onClick={() => {
      dialog.current?.showModal()
      if (!responsible) setResponsible(defaultResponsible)
      void load()
    }}><FolderTree size={18} aria-hidden="true" /> Grupos</button>
    <dialog className="mp-cart-dialog mp-groups-dialog" ref={dialog} aria-labelledby="mp-groups-title">
      <header><h2 id="mp-groups-title">Grupos de etiquetas</h2><button type="button" aria-label="Fechar grupos" onClick={() => dialog.current?.close()}><X size={22} aria-hidden="true" /></button></header>
      {busy && !unitId && <p role="status">Carregando grupos…</p>}
      {!busy && !unitId && <button className="mp-group-button" type="button" onClick={() => void load()}>Recarregar grupos</button>}
      {unitId && <div className="mp-group-fields">
        <label htmlFor="mp-group-select">Grupo</label>
        <select id="mp-group-select" disabled={busy} value={groupId} onChange={event => selectGroup(event.target.value)}>
          <option value="">{groups.length ? 'Escolha um grupo' : 'Nenhum grupo cadastrado'}</option>
          {groups.map(group => <option key={group.id} value={group.id}>{group.name}{group.parent_id && names.has(group.parent_id) ? ` · ${names.get(group.parent_id)}` : ''}</option>)}
        </select>
        {canManage && <details className="mp-group-manage">
          <summary>Gerenciar grupos</summary>
          <form onSubmit={createGroup}>
            <label htmlFor="mp-group-new">Nome do novo grupo</label>
            <input id="mp-group-new" required maxLength={100} value={newName} disabled={busy} onChange={event => setNewName(event.target.value)} />
            <label htmlFor="mp-group-parent">Grupo pai (opcional)</label>
            <select id="mp-group-parent" value={parentId} disabled={busy} onChange={event => setParentId(event.target.value)}>
              <option value="">Sem grupo pai</option>
              {groups.map(group => <option key={group.id} value={group.id}>{group.name}</option>)}
            </select>
            <button className="mp-group-button" type="submit" disabled={busy || !newName.trim()}>Criar grupo</button>
          </form>
          {groupId && <form key={groupId} onSubmit={addProduct}>
            <fieldset className="mp-group-fields" disabled={busy}>
              <label htmlFor="mp-group-product">Produto do catálogo para adicionar</label>
              <ProductPicker id="mp-group-product" required={false} products={products} value={productQuery}
                onChange={value => { setProductQuery(value); setPicked(null) }}
                onSelect={product => { setPicked(product); setProductQuery(product.nome) }} />
              {picked && currentPickedGroup && <p>{currentPickedGroup === groupId ? 'Este produto já está no grupo.' : `O produto será movido de “${names.get(currentPickedGroup) ?? 'outro grupo'}” para este grupo.`}</p>}
              <button className="mp-group-button" type="submit" disabled={!picked || currentPickedGroup === groupId}>Adicionar produto ao grupo</button>
            </fieldset>
          </form>}
        </details>}
        {groupId && <>
          <label htmlFor="mp-group-responsible">Quem está imprimindo?</label>
          <select id="mp-group-responsible" value={responsible} disabled={busy} onChange={event => setResponsible(event.target.value)}>
            <option value="">Selecione seu nome</option>
            {responsaveis.map(person => <option key={person.id} value={person.id}>{person.nome}</option>)}
          </select>
          {!members.length && <p>{products ? 'Este grupo ainda não tem produtos ativos.' : 'Não foi possível carregar o catálogo.'}</p>}
          {members.length > 0 && <button className="mp-group-button" type="button" disabled={busy} onClick={() => {
            setSelection(selected.length === members.length ? {} : Object.fromEntries(members.map(product => [product.id, selection[product.id] ?? 1])))
          }}>{selected.length === members.length ? 'Desmarcar todos' : 'Selecionar todos'}</button>}
          {members.length > 0 && <ul className="mp-group-list" aria-label="Produtos do grupo">{members.map(product => {
            const quantity = selection[product.id]
            return <li key={product.id}>
              <label><input type="checkbox" checked={quantity != null} disabled={busy} onChange={event => toggle(product.id, event.target.checked)} />
                <span>{product.nome}{product.codigo && <small>{product.codigo}</small>}</span>
              </label>
              {quantity != null && <PrintQuantity label={`Cópias de ${product.nome}`} value={quantity} disabled={busy}
                onChange={value => setSelection(current => ({ ...current, [product.id]: value }))} />}
            </li>
          })}</ul>}
          {overLimit && <p role="alert" className="mp-error">Use até {MAX_CART_ITEMS} produtos e {MAX_CART_COPIES} cópias por lote.</p>}
          {selected.length > 0 && <p>{selected.length} {selected.length === 1 ? 'produto' : 'produtos'} · {total} {total === 1 ? 'cópia' : 'cópias'}</p>}
          <div className="mp-group-actions">
            <button className="mp-group-button mp-group-primary" type="button" disabled={busy || !canSubmit || printerBusy} onClick={() => submit(false)}>
              {!printerReady ? <Bluetooth size={18} /> : <Printer size={18} />}
              {busy ? 'Preparando…' : printerBusy ? 'Enviando…' : !printerReady ? 'Selecionar impressora' : 'Imprimir selecionadas'}
            </button>
            <button className="mp-group-button" type="button" disabled={busy || !canSubmit || !cart?.ready} onClick={() => submit(true)}>
              <ShoppingCart size={18} /> Adicionar selecionadas ao carrinho
            </button>
          </div>
        </>}
      </div>}
      {(error || cart?.error) && <p role="alert" className="mp-error">{error || cart?.error}</p>}
      {notice && <p role="status" className="mp-notice">{notice}</p>}
    </dialog>
  </>
}
