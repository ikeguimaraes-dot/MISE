'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { Printer } from 'lucide-react'
import { buildTSPL, tsplToBase64 } from '@/lib/etiqueta-tspl'
import { MISE_PRINT_API, MISE_PRINT_NAME, MISE_PRINT_UNIT, misePrintLoginPath, type PrintDates, type PrintProduct, type PrintResponsavel } from '@/lib/mise-print'
import { calculateExpiry, CONSERVATION_METHODS, FOOD_CATEGORIES, getDefaultConservationMethod, getShelfLifeRule } from '@/lib/shelf-life'
import { ProductPicker } from './product-picker'

const AMBIENT = 'Temperatura ambiente'
const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeZone: 'America/Sao_Paulo' })
const time = new Intl.DateTimeFormat('pt-BR', { timeStyle: 'short', timeZone: 'America/Sao_Paulo' })

type SavedLabel = PrintDates & { id: string; responsavel: string }
type Rule = { key: string; dates?: PrintDates; error?: string }
type IOSLabel = {
  product: string; category: string; method: string; responsible: string
  manipulation: string; expiry: string; time: string; id: string
}

type NativePrintWindow = Window & {
  MisePrint?: { postMessage: (data: string) => void }
  webkit?: { messageHandlers?: { misePrint?: { postMessage: (data: IOSLabel) => void } } }
}

export function PrintScreen({ responsaveis, products, demo = false }: {
  responsaveis: PrintResponsavel[]
  products: PrintProduct[] | null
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
  const requestId = useRef<string | undefined>(undefined)
  const inFlight = useRef(false)

  const product = nome.trim().replace(/\s+/g, ' ')
  const productId = selectedProduct?.id
  const categoria = categoryChoice === 'sem_categoria' ? '' : categoryChoice
  const categoryLabel = FOOD_CATEGORIES.find(food => food.value === categoria)?.label
  const responsavel = responsaveis.find(person => person.id === responsavelId)
  const key = JSON.stringify([productId, product, categoryChoice, metodo])
  const currentRule = rule?.key === key ? rule : null
  const readyForRule = Boolean(product && categoryChoice && metodo)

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
  }

  function chooseProduct(item: PrintProduct) {
    changeField()
    setSelectedProduct(item)
    setNome(item.nome)
    const method = item.metodo_conservacao || getDefaultConservationMethod(item.categoria_anvisa)
    setCategoryChoice(item.categoria_anvisa || (method === AMBIENT ? 'sem_categoria' : ''))
    setMetodo(method)
  }

  function sendToPrinter(label: SavedLabel) {
    const device = window as NativePrintWindow
    const category = categoryLabel ?? 'Sem categoria'
    if (device.MisePrint) {
      const tspl = tsplToBase64(buildTSPL({
        nome: product, categoria: category, metodo,
        ...label, respNome: label.responsavel, expiryFormat: 'datetime',
      }))
      device.MisePrint.postMessage(tspl)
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
    inFlight.current = true
    setSubmitting(true)
    setSubmitError('')
    try {
      if (saved) {
        sendToPrinter(saved)
        return
      }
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
      flushSync(() => setSaved(data))
      sendToPrinter(data)
    } catch {
      setSubmitError('Não foi possível enviar a etiqueta. Tente novamente.')
    } finally {
      inFlight.current = false
      setSubmitting(false)
    }
  }

  const dates = saved ?? currentRule?.dates
  const responsibleName = saved?.responsavel ?? responsavel?.nome
  const methods = CONSERVATION_METHODS.filter(method => categoryChoice !== 'sem_categoria' || method.value === AMBIENT)

  return (
    <main className="mp-shell">
      <header className="mp-header">
        <img src="/icons/mise-mark.svg?v=4.4" alt="" width={36} height={36} />
        <div><h1>MISE Print</h1><p>{MISE_PRINT_UNIT}</p></div>
      </header>
      <div className="mp-workspace">
        <section className="mp-preview" aria-label="Prévia da etiqueta">
          <div className="mp-preview-heading"><span>Etiqueta</span><span>60 × 60 mm</span></div>
          <article className="mp-label" aria-label={`Etiqueta de ${product || 'produto'}`}>
            <header>
              <p className="mp-product">{product || 'Nome do produto'}</p>
              <p className="mp-category">{categoryLabel ?? (categoryChoice ? 'Sem categoria' : 'Categoria')}</p>
              <p className="mp-method">{metodo || 'Método de conservação'}</p>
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
          {(submitError || currentRule?.error) && <p role="alert" className="mp-error">{submitError || currentRule?.error}</p>}
          <button type="submit" disabled={!dates || !responsavel || submitting || demo}>
            <Printer aria-hidden="true" size={20} />
            {submitting ? 'Preparando…' : saved ? 'Imprimir novamente' : 'Imprimir etiqueta'}
          </button>
          {saved && <button className="mp-reset" type="button" disabled={submitting} onClick={() => {
            changeField(); setNome(''); setSelectedProduct(null); setCategoryChoice(''); setMetodo(''); setResponsavel('')
            document.getElementById('mp-product')?.focus()
          }}>Nova etiqueta</button>}
        </form>
      </div>
    </main>
  )
}
