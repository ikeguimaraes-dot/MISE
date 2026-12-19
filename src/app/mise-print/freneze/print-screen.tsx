'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { Bluetooth, Printer, ShoppingCart, X } from 'lucide-react'
import { usePrintCart } from '@/components/labels/print-cart'
import { PrintCartCheckout } from '@/app/(dashboard)/etiquetas/carrinho/print-cart-checkout'
import { buildTSPL, tsplToBase64, type EtiquetaTsplData } from '@/lib/etiqueta-tspl'
import { inspectionText } from '@/lib/label-expiry'
import { categoryForPrintProduct } from '@/lib/mise-print-category'
import { MISE_PRINT_API, MISE_PRINT_NAME, MISE_PRINT_UNIT, misePrintLoginPath, type PrintDates, type PrintProduct, type PrintResponsavel } from '@/lib/mise-print'
import { calculateExpiry, CONSERVATION_METHODS, FOOD_CATEGORIES, getDefaultConservationMethod, getShelfLifeRule } from '@/lib/shelf-life'
import { ProductPicker } from './product-picker'

const AMBIENT = 'Temperatura ambiente'
const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeZone: 'America/Sao_Paulo' })
const time = new Intl.DateTimeFormat('pt-BR', { timeStyle: 'short', timeZone: 'America/Sao_Paulo' })

type LabelMetadata = Pick<EtiquetaTsplData, 'marca' | 'lote' | 'sif' | 'selo'>
type LabelPreview = PrintDates & LabelMetadata
type SavedLabel = LabelPreview & { id: string; responsavel: string }
type Rule = { key: string; dates?: LabelPreview; error?: string }
type IOSLabel = {
  product: string; category: string; method: string; responsible: string
  manipulation: string; expiry: string; time: string; id: string
}

type NativePrintWindow = Window & {
  MisePrint?: { postMessage: (data: string) => void }
  MisePrinter?: { postMessage: (action: 'status' | 'configure') => void }
  __miseBluetoothPrinter?: { name: string | null; busy: boolean }
  webkit?: { messageHandlers?: { misePrint?: { postMessage: (data: IOSLabel) => void } } }
}

export function PrintScreen({ responsaveis, products, recent = [], demo = false }: {
  responsaveis: PrintResponsavel[]
  products: PrintProduct[] | null
  recent?: { id: string; nome: string; created_at: string }[] | null
  demo?: boolean
}) {
  const [nome, setNome] = useState('')
  const [selectedProduct, setSelectedProduct] = useState<PrintProduct | null>(null)
  const [categoryChoice, setCategoryChoice] = useState('')
  const [metodo, setMetodo] = useState('')
  const [responsavelId, setResponsavel] = useState('')
  const [rule, setRule] = useState<Rule | null>(null)
  const [saved, setSaved] = useState<SavedLabel | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [notice, setNotice] = useState('')
  const [nativeBluetooth, setNativeBluetooth] = useState(false)
  const [canChoosePrinter, setCanChoosePrinter] = useState(false)
  const [printer, setPrinter] = useState<NativePrintWindow['__miseBluetoothPrinter']>()
  const [issuedHere, setIssuedHere] = useState<{ id: string; nome: string; created_at: string }[]>([])
  const requestId = useRef<string | undefined>(undefined)
  const inFlight = useRef(false)
  const cartDialog = useRef<HTMLDialogElement>(null)
  const cart = usePrintCart()
  const cartCount = cart?.items.reduce((total, item) => total + item.quantidade, 0) ?? 0
  const printerReady = !canChoosePrinter || Boolean(printer?.name && !printer.busy)

  const product = nome.trim().replace(/\s+/g, ' ')
  const productId = selectedProduct?.id
  const categoria = categoryChoice === 'sem_categoria' ? '' : categoryChoice
  const categoryLabel = FOOD_CATEGORIES.find(food => food.value === categoria)?.label
  const responsavel = responsaveis.find(person => person.id === responsavelId)
  const key = JSON.stringify([productId, product, categoryChoice, metodo])
  const currentRule = rule?.key === key ? rule : null
  const readyForRule = Boolean(product && categoryChoice && metodo)

  useEffect(() => {
    const device = window as NativePrintWindow
    setNativeBluetooth(Boolean(device.MisePrint) || navigator.userAgent.includes('MISEPrintAndroid/'))
    if (!device.MisePrinter) return
    setCanChoosePrinter(true)
    const sync = () => setPrinter(device.__miseBluetoothPrinter)
    sync()
    window.addEventListener('mise:bluetooth-printer', sync)
    device.MisePrinter.postMessage('status')
    return () => window.removeEventListener('mise:bluetooth-printer', sync)
  }, [])

  useEffect(() => {
    if (!readyForRule) return
    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      try {
        if (demo) {
          const hours = getShelfLifeRule(categoria, metodo).prazo_horas
          const dataManipulacao = new Date().toISOString()
          setRule({ key, dates: { dataManipulacao, validade: calculateExpiry(dataManipulacao, hours) } })
          return
        }
        const response = await fetch(`${MISE_PRINT_API}?preview=1`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ nome: product, productId, categoria, metodo }),
          signal: controller.signal,
        })
        const data = await response.json()
        if (response.status === 401) window.location.assign(misePrintLoginPath())
        if (!controller.signal.aborted) {
          setRule(response.ok ? { key, dates: data } : { key, error: data.error })
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setRule({ key, error: demo && error instanceof Error ? error.message : 'Não foi possível calcular a validade. Confira a conexão.' })
        }
      }
    }, 220)
    return () => { window.clearTimeout(timer); controller.abort() }
  }, [readyForRule, key, product, productId, categoria, metodo, demo])

  function changeField() {
    requestId.current = undefined
    setSaved(null)
    setSubmitError('')
    setNotice('')
  }

  function chooseProduct(item: PrintProduct) {
    changeField()
    setSelectedProduct(item)
    setNome(item.nome)
    const category = categoryForPrintProduct(item, products ?? [])
    const method = item.metodo_conservacao || (item.categoria_anvisa ? getDefaultConservationMethod(category) : '')
    setCategoryChoice(category)
    setMetodo(method)
  }

  function sendToPrinter(label: SavedLabel) {
    const device = window as NativePrintWindow
    const category = categoryLabel ?? 'Sem categoria'
    if (nativeBluetooth) {
      const tspl = tsplToBase64(buildTSPL({
        nome: product, categoria: category, metodo,
        ...label, respNome: label.responsavel, expiryFormat: 'datetime',
      }))
      if (device.MisePrint) device.MisePrint.postMessage(tspl)
      else window.location.href = `miseprint://print?data=${encodeURIComponent(tspl)}`
    } else if (device.webkit?.messageHandlers?.misePrint) {
      device.webkit.messageHandlers.misePrint.postMessage({
        product, category, method: metodo, responsible: label.responsavel,
        manipulation: date.format(new Date(label.dataManipulacao)),
        expiry: date.format(new Date(label.validade)),
        time: time.format(new Date(label.validade)),
        id: label.id.slice(0, 6).toUpperCase(),
      })
    } else {
      window.print()
    }
  }

  async function handlePrint(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!currentRule?.dates || !responsavel || inFlight.current || demo) return
    const addToCart = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'cart'
    if (addToCart ? !cart?.ready : !printerReady) return
    inFlight.current = true
    setSubmitting(true)
    setSubmitError('')
    setNotice('')
    try {
      let label = saved
      if (!label) {
        requestId.current ??= crypto.randomUUID()
        const response = await fetch(MISE_PRINT_API, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ nome: product, productId, categoria, metodo, responsavelId, id: requestId.current }),
        })
        const data = await response.json()
        if (response.status === 401) {
          window.location.assign(misePrintLoginPath())
          return
        }
        if (!response.ok) {
          setSubmitError(data.error ?? 'Não foi possível preparar a etiqueta.')
          return
        }
        label = data as SavedLabel
        const issued = label
        setIssuedHere(items => [{ id: issued.id, nome: product, created_at: issued.dataManipulacao }, ...items.filter(item => item.id !== issued.id)].slice(0, 12))
        flushSync(() => setSaved(issued))
      }
      if (addToCart) {
        if (cart?.add({ id: label.id, nome: product, quantidade: 1 })) setNotice('Etiqueta adicionada ao carrinho.')
      } else sendToPrinter(label)
    } catch {
      setSubmitError('Não foi possível enviar a etiqueta. Tente novamente.')
    } finally {
      inFlight.current = false
      setSubmitting(false)
    }
  }

  const dates = saved ?? currentRule?.dates
  const metadata = dates ?? selectedProduct
  const traceability = [
    metadata?.marca && `Marca: ${metadata.marca}`,
    metadata?.lote && `Lote: ${metadata.lote}`,
    inspectionText(metadata?.sif),
  ].filter(Boolean)
  const responsibleName = saved?.responsavel ?? responsavel?.nome
  const methods = CONSERVATION_METHODS.filter(method => categoryChoice !== 'sem_categoria' || method.value === AMBIENT)
  const recentLabels = [...issuedHere, ...(recent ?? []).filter(item => !issuedHere.some(issued => issued.id === item.id))].slice(0, 12)

  return (
    <main className="mp-shell">
      <header className="mp-header">
        <img src="/icons/mise-mark.svg?v=4.4" alt="" width={36} height={36} />
        <div><h1>MISE Print</h1><p>{MISE_PRINT_UNIT}</p></div>
        <div className="mp-header-actions">
          {canChoosePrinter && (
            <button className="mp-printer" type="button" disabled={printer?.busy} onClick={() =>
              (window as NativePrintWindow).MisePrinter?.postMessage('configure')}>
              <Bluetooth size={18} aria-hidden="true" />
              <span>{printer?.busy ? 'Enviando…' : printer?.name ?? 'Selecionar impressora'}</span>
            </button>
          )}
          {cart && <button className="mp-cart-trigger" type="button" aria-haspopup="dialog" onClick={() => cartDialog.current?.showModal()}>
            <ShoppingCart size={18} aria-hidden="true" /> Carrinho <b>{cartCount}</b>
          </button>}
        </div>
      </header>
      <div className="mp-workspace">
        <section className="mp-preview" aria-label="Prévia da etiqueta">
          <div className="mp-preview-heading"><span>Etiqueta</span><span>60 × 60 mm</span></div>
          <article className="mp-label" aria-label={`Etiqueta de ${product || 'produto'}`}>
            <header>
              <p className="mp-product">{product || 'Nome do produto'}</p>
              <p className="mp-category">{categoryLabel ?? (categoryChoice ? 'Sem categoria' : 'Categoria')}</p>
              <p className="mp-method">{metodo || 'Método de conservação'}</p>
              {traceability.length > 0 && <p className="mp-traceability">{traceability.join(' · ')}</p>}
            </header>
            <div className="mp-dates">
              <div className="mp-row"><span>Manipulação</span><b>{dates ? date.format(new Date(dates.dataManipulacao)) : '—'}</b></div>
              <div className="mp-row mp-expiry"><span>Validade</span><strong>{dates ? date.format(new Date(dates.validade)) : '—'}</strong></div>
              <p className="mp-time">{dates && `até ${time.format(new Date(dates.validade))}`}</p>
            </div>
            <footer><p><b>Resp.</b> {responsibleName || '—'}</p>{saved && <p className="mp-label-id">#{saved.id.slice(0, 6).toUpperCase()}</p>}</footer>
          </article>
        </section>

        <form className="mp-form" aria-label={MISE_PRINT_NAME} onSubmit={handlePrint} aria-busy={submitting}>
          <fieldset disabled={submitting}>
            <label htmlFor="mp-product">Nome do produto</label>
            <ProductPicker products={products} value={nome} onSelect={chooseProduct} onChange={value => {
              changeField()
              setNome(value)
              if (selectedProduct) {
                setSelectedProduct(null)
                setCategoryChoice('')
                setMetodo('')
              }
            }} />

            <label htmlFor="mp-category">Categoria</label>
            <select id="mp-category" name="categoria" value={categoryChoice} required onChange={event => {
              changeField()
              const value = event.target.value
              setCategoryChoice(value)
              setMetodo(value === 'sem_categoria' ? AMBIENT : selectedProduct?.metodo_conservacao || getDefaultConservationMethod(value))
            }}>
              <option value="">Selecione a categoria</option>
              {FOOD_CATEGORIES.map(food => <option key={food.value} value={food.value}>{food.label}</option>)}
              <option value="sem_categoria">Sem categoria</option>
            </select>

            <label htmlFor="mp-method">Método de conservação</label>
            <select id="mp-method" name="metodo" value={metodo} required onChange={event => { changeField(); setMetodo(event.target.value) }}>
              <option value="">Selecione o método</option>
              {methods.map(method => <option key={method.value} value={method.value}>{method.value}</option>)}
            </select>

            <label htmlFor="mp-responsavel">Quem está imprimindo?</label>
            <select id="mp-responsavel" name="responsavel" value={responsavelId} required onChange={event => { changeField(); setResponsavel(event.target.value) }}>
              <option value="">Selecione seu nome</option>
              {responsaveis.map(person => <option key={person.id} value={person.id}>{person.nome}</option>)}
            </select>
          </fieldset>

          {!responsaveis.length && <p role="alert" className="mp-error">A unidade ainda não tem responsáveis ativos cadastrados.</p>}
          {(submitError || currentRule?.error || cart?.error) && <p role="alert" className="mp-error">{submitError || currentRule?.error || cart?.error}</p>}
          <div className="mp-form-actions">
            <button type="submit" disabled={!dates || !responsavel || submitting || demo || !printerReady}>
              <Printer aria-hidden="true" size={20} />
              {submitting ? 'Preparando…' : saved ? 'Imprimir novamente' : 'Imprimir etiqueta'}
            </button>
            {cart && <button className="mp-secondary" type="submit" value="cart" disabled={!dates || !responsavel || submitting || demo || !cart.ready}>
              <ShoppingCart aria-hidden="true" size={18} /> Adicionar ao carrinho
            </button>}
          </div>
          {notice && <p className="mp-notice" role="status">{notice}</p>}
          {saved && <button className="mp-reset" type="button" disabled={submitting} onClick={() => {
            changeField(); setNome(''); setSelectedProduct(null); setCategoryChoice(''); setMetodo(''); setResponsavel('')
            document.getElementById('mp-product')?.focus()
          }}>Nova etiqueta</button>}
        </form>
      </div>
      {cart && <dialog className="mp-cart-dialog" ref={cartDialog} aria-labelledby="mp-cart-title">
        <header><h2 id="mp-cart-title">Carrinho de impressão</h2><button type="button" aria-label="Fechar carrinho" onClick={() => cartDialog.current?.close()}><X size={22} aria-hidden="true" /></button></header>
        <PrintCartCheckout embedded={{ bluetooth: nativeBluetooth, printerReady }} />
        <details className="mp-recent">
          <summary>Etiquetas recentes</summary>
          {!recentLabels.length && <p>{recent === null ? 'Não foi possível carregar as etiquetas recentes.' : 'Nenhuma etiqueta disponível para reimpressão.'}</p>}
          <ul>{recentLabels.map(item => <li key={item.id}>
            <span>{item.nome} <small>{date.format(new Date(item.created_at))} · {time.format(new Date(item.created_at))}</small></span>
            <button type="button" disabled={!cart.ready} onClick={() => cart.add({ id: item.id, nome: item.nome, quantidade: 1 })}>Adicionar ao carrinho</button>
          </li>)}</ul>
        </details>
        {nativeBluetooth && <button className="mp-queue" type="button" disabled={printer?.busy} onClick={() => {
          if (window.confirm('Limpar os trabalhos pendentes da impressora Bluetooth?')) window.location.href = 'miseprint://clear-queue'
        }}>Limpar fila Bluetooth</button>}
      </dialog>}
    </main>
  )
}
