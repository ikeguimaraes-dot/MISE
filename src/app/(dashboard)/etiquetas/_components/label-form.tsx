'use client'

import { requestedLabelExpiry, saoPauloIso, inspectionText, escapeLabelHtml, labelExpiryFormat, formatLabelExpiry } from '@/lib/label-expiry'
import { useState, useEffect, useRef } from 'react'
import { Printer, AlertTriangle, CheckCircle, Bluetooth, Minus, Plus, Trash2 } from 'lucide-react'
import { buildTSPL, tsplToBase64 } from '@/lib/etiqueta-tspl'
import { DatePicker } from '@/components/ui/date-picker'
import { AddLabelToCart, usePrintCart } from '@/components/labels/print-cart'
import { FOOD_CATEGORIES, CONSERVATION_METHODS, getDefaultConservationMethod, requiresManufacturerShelfLife, usesAmbientFallback, MEET_POLICY_ENABLED, expiryToLocalInput, type ShelfLifeRule } from '@/lib/shelf-life'

type Ingredient = { id: string; nome: string; categoria_anvisa: string | null; sif?: string | null; marca?: string | null; lote?: string | null; metodo_conservacao?: string | null; prazo_validade_horas?: number | null }
type MenuItem = { id: string; nome: string }
type Responsavel = { id: string; nome: string; unit_ids: string[] }
type Unit = { id: string; name: string; cnpj?: string | null; address?: string | null }
type PrintPoint = { id: string; name: string; icone: string | null }

const CATEGORIA_ANVISA_OPTIONS = FOOD_CATEGORIES
const METODOS = CONSERVATION_METHODS.map(method => method.value)

const SELOS = ['Nenhum', 'SIF', 'SISP', 'SIM'] as const

const SETORES = [
  'Cozinha Produção',
  'Cozinha Garde',
  'Cozinha Fogão',
  'Confeitaria',
  'Parrilha',
  'Bar 1',
  'Bar 2',
  'Bar 3',
  'Salão 1',
  'Salão 2',
  'Salão 3',
  'Câmara Refrigerada',
  'Câmara Congelada',
] as const

const AVATAR_COLORS = [
  'bg-fresh', 'bg-info', 'bg-purple-600', 'bg-orange-600',
  'bg-alert', 'bg-cyan-600', 'bg-pink-600', 'bg-yellow-600',
]

function getColor(id: string) {
  let h = 0
  for (let i = 0; i < id.length; i++) h = id.charCodeAt(i) + ((h << 5) - h)
  return AVATAR_COLORS[Math.abs(h) % AVATAR_COLORS.length]
}

function getInitials(nome: string) {
  const p = nome.trim().split(' ')
  if (p.length === 1) return p[0].slice(0, 2).toUpperCase()
  return (p[0][0] + p[p.length - 1][0]).toUpperCase()
}

function nowLocalISO(): string {
  const sp = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }))
  const p = (n: number) => String(n).padStart(2, '0')
  return `${sp.getFullYear()}-${p(sp.getMonth() + 1)}-${p(sp.getDate())}T${p(sp.getHours())}:${p(sp.getMinutes())}`
}

export function LabelForm({
  ingredients,
  isAdmin = false,
  initialProductId,
  menuItems,
  responsaveis,
  units,
}: {
  isAdmin?: boolean
  initialProductId?: string
  ingredients: Ingredient[]
  menuItems: MenuItem[]
  responsaveis: Responsavel[]
  units: Unit[]
}) {
  const cart = usePrintCart()
  const submitBusy = useRef(false)
  const [cartNotice, setCartNotice] = useState('')
  const initialProduct = ingredients.find(product => product.id === initialProductId)
  const [search, setSearch] = useState(initialProduct?.nome ?? '')
  const [activeIndex, setActiveIndex] = useState(-1)
  const [selectedProduct, setSelectedProduct] = useState<{ id: string; nome: string; tipo: 'ingrediente' | 'preparacao'; categoria_anvisa?: string | null; sif?: string | null; marca?: string | null; lote?: string | null; metodo_conservacao?: string | null; prazo_validade_horas?: number | null } | null>(initialProduct ? { ...initialProduct, tipo: 'ingrediente' } : null)
  const [tipo, setTipo] = useState<'ingrediente' | 'preparacao' | 'porcao'>('ingrediente')
  const [categoria, setCategoria] = useState(initialProduct?.categoria_anvisa ?? '')
  const [categoriaFromCadastro, setCategoriaFromCadastro] = useState(Boolean(initialProduct?.categoria_anvisa))
  const [prazoHoras, setPrazoHoras] = useState('')
  const [validadeManual, setValidadeManual] = useState('')
  const [pesoKg, setPesoKg] = useState('')
  const [selectedResponsavel, setSelectedResponsavel] = useState<string>('')
  const [empSearch, setEmpSearch] = useState('')
  const [selectedUnit, setSelectedUnit] = useState<string>('')
  const meetUnit = MEET_POLICY_ENABLED
  const faltaPadronizacao = !meetUnit && !isAdmin && !selectedProduct?.metodo_conservacao
  const [setor, setSetor] = useState('')
  const [lote, setLote] = useState(initialProduct?.lote ?? '')
  const [selo, setSelo] = useState<'Nenhum' | 'SIF' | 'SISP' | 'SIM'>(initialProduct?.sif ? 'SIF' : 'Nenhum')
  const [validadeFornecedor, setValidadeFornecedor] = useState('')
  const [metodo, setMetodo] = useState(() => initialProduct?.metodo_conservacao || getDefaultConservationMethod(initialProduct?.categoria_anvisa))
  const exigePrazoFabricante = !meetUnit && (categoria === 'bebidas' || requiresManufacturerShelfLife(categoria, metodo)) && !selectedProduct?.prazo_validade_horas
  const [dataManual, setDataManual] = useState(false)
  const [dataManipulacao, setDataManipulacao] = useState(nowLocalISO)
  const [ruleResult, setRuleResult] = useState<{ key: string; rule?: ShelfLifeRule; error?: string } | null>(null)
  const [printPoints, setPrintPoints] = useState<PrintPoint[]>([])
  const [printPointId, setPrintPointId] = useState('')
  const [savedLabel, setSavedLabel] = useState<{ categoria_anvisa?: string | null; id: string; nome: string; sif?: string | null; marca?: string | null; lote?: string | null; selo?: string | null; unit?: Unit; validade: string; dataManipulacao: string; metodo: string; respNome: string } | null>(null)
  const [quantidade, setQuantidade] = useState(1)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [conflictLabel, setConflictLabel] = useState<{ id: string; nome: string; data_manipulacao: string; validade: string; responsavel_nome: string } | null>(null)
  const [showConflictModal, setShowConflictModal] = useState(false)
  const [conflictResolution, setConflictResolution] = useState<'none' | 'overwrite' | 'keep'>('none')

  useEffect(() => {
    if (dataManual) return
    const timer = setInterval(() => setDataManipulacao(nowLocalISO()), 30_000)
    return () => clearInterval(timer)
  }, [dataManual])

  const searchResults = search.length >= 2
    ? [
        ...ingredients.filter(i => i.nome.toLowerCase().includes(search.toLowerCase())).map(i => ({ ...i, tipo: 'ingrediente' as const })),
        ...(isAdmin ? menuItems : []).filter(m => m.nome.toLowerCase().includes(search.toLowerCase())).map(m => ({ id: m.id, nome: m.nome, tipo: 'preparacao' as const, categoria_anvisa: null })),
      ].slice(0, 8)
    : []

  const unitResponsaveis = selectedUnit
    ? responsaveis.filter(r => r.unit_ids.includes(selectedUnit))
    : []

  const filteredResponsaveis = empSearch
    ? unitResponsaveis.filter(r => r.nome.toLowerCase().includes(empSearch.toLowerCase()))
    : unitResponsaveis

  const selectedResponsavelNome = responsaveis.find(r => r.id === selectedResponsavel)?.nome ?? ''

  useEffect(() => {
    if (!selectedProduct || !selectedUnit) return
    const ingredientId = selectedProduct.tipo === 'ingrediente' ? selectedProduct.id : undefined
    if (!ingredientId) return
    let cancelled = false
    fetch(`/api/labels/check-conflict?ingredient_id=${ingredientId}&unit_id=${selectedUnit}`)
      .then(r => r.json())
      .then(data => {
        if (!cancelled && data.conflict) {
          setConflictLabel(data.conflict)
          setShowConflictModal(true)
          setConflictResolution('none')
        }
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [selectedProduct, selectedUnit])

  const ruleKey = JSON.stringify([selectedUnit, selectedProduct?.id, categoria, metodo, exigePrazoFabricante ? prazoHoras : null])
  const currentRule = ruleResult?.key === ruleKey ? ruleResult : null
  const shelfRule = currentRule?.rule
  const podeCalcularSemCategoria = meetUnit || usesAmbientFallback(categoria, metodo)
  const loadingRule = Boolean(selectedProduct && (categoria || podeCalcularSemCategoria) && metodo && !currentRule)
  let validade = ''
  let validityError = currentRule?.error ?? ''
  if (shelfRule) {
    try {
      validade = expiryToLocalInput(requestedLabelExpiry({ manipulation: dataManipulacao, baseHours: shelfRule.prazo_horas, hours: prazoHoras === '' ? null : Number(prazoHoras), manualExpiry: validadeManual, admin: isAdmin, supplierExpiry: validadeFornecedor }))
    } catch (error) {
      validityError = error instanceof Error ? error.message : 'Data inválida.'
    }
  }

  useEffect(() => {
    if (faltaPadronizacao || !selectedProduct || (!categoria && !podeCalcularSemCategoria) || !metodo) return
    const controller = new AbortController()
    const params = new URLSearchParams({ metodo, categoria, unit_id: selectedUnit })
    if (exigePrazoFabricante) params.set('prazo_fabricante_horas', prazoHoras)
    if (selectedProduct.tipo === 'ingrediente') params.set('ingredient_id', selectedProduct.id)
    fetch(`/api/shelf-life-rule?${params}`, { signal: controller.signal })
      .then(async response => {
        const data = await response.json()
        if (!controller.signal.aborted) setRuleResult({ key: ruleKey, ...(response.ok ? { rule: data } : { error: data.error || 'Não foi possível calcular a validade.' }) })
      })
      .catch(() => {
        if (!controller.signal.aborted) setRuleResult({ key: ruleKey, error: 'Falha ao consultar a validade. Selecione o método novamente para tentar.' })
      })
    return () => controller.abort()
  }, [categoria, metodo, selectedProduct, ruleKey, exigePrazoFabricante, prazoHoras, podeCalcularSemCategoria, faltaPadronizacao, selectedUnit])

  useEffect(() => {
    if (!selectedUnit) { setPrintPoints([]); setPrintPointId(''); return }
    fetch(`/api/print-points?unit_id=${selectedUnit}`)
      .then(r => r.json())
      .then(data => { setPrintPoints(data.print_points ?? []); setPrintPointId('') })
      .catch(() => {})
  }, [selectedUnit])

  function handleSelectProduct(p: { id: string; nome: string; tipo: 'ingrediente' | 'preparacao'; categoria_anvisa?: string | null; sif?: string | null; marca?: string | null; lote?: string | null; metodo_conservacao?: string | null; prazo_validade_horas?: number | null }) {
    setPrazoHoras('')
    setLote(p.lote ?? '')
    setDataManipulacao(nowLocalISO())
    setDataManual(false)
    setValidadeManual('')
    setSelo(p.sif ? 'SIF' : 'Nenhum')
    setSelectedProduct(p)
    setSearch(p.nome)
    setTipo(p.tipo === 'ingrediente' ? 'ingrediente' : 'preparacao')
    setCategoria('')
    setCategoriaFromCadastro(false)
    setMetodo(p.metodo_conservacao || getDefaultConservationMethod(p.tipo === 'ingrediente' ? p.categoria_anvisa : null))
    setRuleResult(null)
    if (p.tipo === 'ingrediente' && p.categoria_anvisa) {
      setCategoria(p.categoria_anvisa)
      setCategoriaFromCadastro(true)
    }
    setConflictLabel(null)
    setConflictResolution('none')
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (submitBusy.current) return
    const addToCart = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('data-action') === 'cart'
    if (addToCart && !cart?.ready) return
    if (!selectedProduct || !selectedUnit || !dataManipulacao || !validade || !shelfRule || validityError || loadingRule) return
    if (conflictLabel && conflictResolution === 'none') {
      setShowConflictModal(true)
      return
    }

    submitBusy.current = true
    setSaving(true)
    setError('')
    setCartNotice('')

    try {

      const validadeEfetiva = requestedLabelExpiry({ manipulation: dataManipulacao, baseHours: shelfRule.prazo_horas, hours: prazoHoras === '' ? null : Number(prazoHoras), manualExpiry: validadeManual, admin: isAdmin, supplierExpiry: validadeFornecedor })

      if (conflictLabel && conflictResolution === 'overwrite') {
        const discard = await fetch(`/api/labels/${conflictLabel.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'descartada' }),
        })
        if (!discard.ok) throw new Error('Não foi possível descartar a etiqueta anterior. Tente novamente.')
      }

      const payload = {
        categoria_anvisa: categoria,
        prazo_horas: isAdmin && prazoHoras !== '' ? Number(prazoHoras) : null,
        validade_manual: isAdmin && validadeManual ? saoPauloIso(validadeManual) : null,
        prazo_fabricante_horas: isAdmin && exigePrazoFabricante ? Number(prazoHoras) : null,
        unit_id: selectedUnit,
        responsavel_id: selectedResponsavel || null,
        responsavel_nome: selectedResponsavelNome || null,
        ingredient_id: selectedProduct.tipo === 'ingrediente' ? selectedProduct.id : null,
        menu_item_id: selectedProduct.tipo === 'preparacao' ? selectedProduct.id : null,
        tipo,
        nome: selectedProduct.nome,
        peso_kg: pesoKg ? Number(pesoKg) : null,
        setor: setor || null,
        lote: lote || null,
        selo: selo !== 'Nenhum' ? selo : null,
        validade_fornecedor: validadeFornecedor || null,
        metodo_conservacao: metodo || null,
        data_manipulacao: isAdmin && dataManual ? saoPauloIso(dataManipulacao) : null,
        validade: new Date(validadeEfetiva).toISOString(),
        print_point_id: printPointId || null,
        status: 'ativa',
      }

      const res = await fetch('/api/labels', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      if (!res.ok) {
        const data = await res.json()
        setError(data.error || 'Erro ao salvar etiqueta.')
        setSaving(false)
        return
      }

      const { id, categoria_anvisa: savedCategory, validade: savedExpiry, sif: savedSif, selo: savedSelo, marca: savedMarca, lote: savedLote, nome: savedNome, data_manipulacao: savedManipulation, metodo_conservacao: savedMethod } = await res.json()
      const unitObj = units.find(u => u.id === selectedUnit)
      setSavedLabel({ id, categoria_anvisa: savedCategory ?? categoria, sif: savedSif, selo: savedSelo, marca: savedMarca, lote: savedLote, nome: savedNome, unit: unitObj, validade: savedExpiry, dataManipulacao: savedManipulation, metodo: savedMethod, respNome: selectedResponsavelNome.split(' ')[0] })
      if (addToCart && cart?.add({ id, nome: savedNome, quantidade: 1 })) setCartNotice('Etiqueta salva e adicionada ao carrinho. Você já pode escolher um produto de outro grupo.')
    } catch (error) { setError(error instanceof Error ? error.message : 'Falha ao salvar a etiqueta. Confira a lista antes de tentar novamente.') }
    finally { submitBusy.current = false; setSaving(false) }
  }

  function handlePrint() {
    if (!savedLabel) return
    const fmtDate = (v: string) => formatLabelExpiry(v, labelExpiryFormat(savedLabel.dataManipulacao, savedLabel.validade, isAdmin, savedLabel))
    const respNome = savedLabel.respNome
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>Etiqueta</title>
<style>@page{size:60mm 60mm;margin:0}
html,body{margin:0;padding:0;width:60mm;height:60mm;overflow:hidden;font-family:monospace}
.label{width:60mm;height:60mm;padding:4mm;box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between;background:#fff;color:#000;overflow:hidden;page-break-inside:avoid;page-break-after:avoid}
.nome{font-size:13pt;font-weight:bold;line-height:1.1;overflow-wrap:anywhere;word-break:break-word}
.metodo{font-size:8pt;line-height:1.2;margin-top:0.5mm;text-transform:uppercase}
.dates{border-top:1px solid #000;border-bottom:1px solid #000;padding:3mm 0;margin:3mm 0}
.row{display:flex;justify-content:space-between;align-items:baseline;font-size:9.5pt;line-height:1.4}
.row .lbl{font-weight:bold}
.row .validade-valor{font-size:10pt;font-weight:bold}
.resp{font-size:9pt}
.resp b{font-weight:bold}
.id{font-size:7pt}
</style></head><body>
<div class="label">
  <div>
    <div class="nome">${escapeLabelHtml(savedLabel.nome)}</div>
    ${savedLabel.metodo ? `<div class="metodo">${escapeLabelHtml(savedLabel.metodo)}</div>` : ''}
  </div>
  ${savedLabel.marca ? `<div class="metodo">Marca: ${escapeLabelHtml(savedLabel.marca)}</div>` : ''}
  ${savedLabel.lote ? `<div class="metodo">Lote: ${escapeLabelHtml(savedLabel.lote)}</div>` : ''}
  ${inspectionText(savedLabel.sif, savedLabel.selo) ? `<div class="metodo">${escapeLabelHtml(inspectionText(savedLabel.sif, savedLabel.selo))}</div>` : ''}
  <div class="dates">
    <div class="row"><span class="lbl">MANIPULAÇÃO:</span><span>${fmtDate(savedLabel.dataManipulacao)}</span></div>
    <div class="row"><span class="lbl">VALIDADE:</span><span class="validade-valor">${formatLabelExpiry(savedLabel.validade, labelExpiryFormat(savedLabel.dataManipulacao, savedLabel.validade, isAdmin, savedLabel))}</span></div>
  </div>
  <div class="resp"><b>RESP.:</b> ${escapeLabelHtml(respNome)}</div>
  <div class="id">#${savedLabel.id.slice(0, 6).toUpperCase()}</div>
</div>
</body></html>`
    const w = window.open('', '_blank')
    if (!w) return
    w.document.write(html)
    w.document.close()
    setTimeout(() => w.print(), 250)
  }

  // Envia os comandos TSPL crus para o app dedicado MISE Print via deep link,
  // que escreve os bytes diretamente no socket Bluetooth SPP da impressora.
  function handlePrintBluetooth() {
    if (!savedLabel) return
    const respNome = savedLabel.respNome
    const tspl = buildTSPL({
      nome: savedLabel.nome,
      categoria_anvisa: savedLabel.categoria_anvisa,
      marca: savedLabel.marca,
      lote: savedLabel.lote,
      sif: savedLabel.sif,
      selo: savedLabel.selo,
      metodo: savedLabel.metodo,
      dataManipulacao: savedLabel.dataManipulacao,
      validade: savedLabel.validade,
      respNome,
      id: savedLabel.id,
      quantidade,
      expiryFormat: labelExpiryFormat(savedLabel.dataManipulacao, savedLabel.validade, isAdmin, savedLabel),
    })
    const b64 = tsplToBase64(tspl)
    const url = `miseprint://print?data=${encodeURIComponent(b64)}`
    window.location.href = url
  }

  // O app MISE Print deve tratar este deep link cancelando os trabalhos
  // pendentes antes de aceitar novas etiquetas.
  function handleClearBluetoothQueue() {
    if (!window.confirm('Limpar todos os trabalhos pendentes da impressora Bluetooth?')) return
    window.location.href = 'miseprint://clear-queue'
  }

  return (
    <div className="rounded-xl border border-edge bg-surface">
      <div className="border-b border-edge px-5 py-4">
        <p className="text-sm font-semibold text-ink">Nova Etiqueta</p>
      </div>

      <form onSubmit={handleSubmit} className="p-5 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          {/* Produto */}
          <div className="relative">
            <label className="block text-xs font-medium text-ink-muted mb-1">Produto *</label>
            <input
              value={search}
              onChange={e => { setSearch(e.target.value); setActiveIndex(-1); setSelectedProduct(null); setCategoria(''); setCategoriaFromCadastro(false) }}
              onKeyDown={e => {
                if (!searchResults.length || selectedProduct) return
                if (e.key === 'ArrowDown') { e.preventDefault(); setActiveIndex(i => (i + 1) % searchResults.length) }
                else if (e.key === 'ArrowUp') { e.preventDefault(); setActiveIndex(i => (i - 1 + searchResults.length) % searchResults.length) }
                else if (e.key === 'Enter' && activeIndex >= 0) { e.preventDefault(); handleSelectProduct(searchResults[activeIndex]) }
                else if (e.key === 'Escape') { setSearch(''); setActiveIndex(-1); setSelectedProduct(null) }
              }}
              placeholder="Buscar produto (mín. 2 letras)"
              className="w-full rounded-lg border border-edge-strong bg-surface-raised px-3 py-2 text-sm text-ink placeholder-ink-subtle focus:border-ink-subtle focus:outline-none"
            />
            {searchResults.length > 0 && !selectedProduct && (
              <div className="absolute z-10 mt-1 w-full rounded-lg border border-edge-strong bg-surface shadow-lg">
                {searchResults.map((r, i) => (
                  <button key={r.id} type="button"
                    onClick={() => handleSelectProduct(r)}
                    onMouseEnter={() => setActiveIndex(i)}
                    className={`flex w-full items-center justify-between px-3 py-2 text-sm text-ink transition-colors ${i === activeIndex ? 'bg-surface-raised' : 'hover:bg-surface-raised'}`}>
                    <span>{r.nome}</span>
                    <span className="text-xs text-ink-subtle capitalize">{r.tipo}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Unidade */}
          <div>
            <label className="block text-xs font-medium text-ink-muted mb-1">Unidade *</label>
            <select value={selectedUnit} onChange={e => { setSelectedUnit(e.target.value); setSelectedResponsavel('') }} required
              className="w-full rounded-lg border border-edge-strong bg-surface-raised px-3 py-2 text-sm text-ink focus:outline-none">
              <option value="">Selecionar unidade</option>
              {units.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </div>

        </div>

        {/* Categoria ANVISA — fora da grid para não deslocar os campos abaixo ao aparecer/sumir */}
        {selectedProduct && (
          <div>
            <label htmlFor={categoriaFromCadastro ? undefined : 'label-food-category'} className="block text-xs font-medium text-ink-muted mb-1">Categoria sanitária (CVS / ANVISA)</label>
            {categoriaFromCadastro ? (
              <div className="flex items-center gap-2 rounded-lg border border-fresh/40 bg-fresh-soft px-3 py-2">
                <CheckCircle className="h-4 w-4 text-fresh-bright shrink-0" />
                <span className="text-sm text-fresh-bright">
                  {CATEGORIA_ANVISA_OPTIONS.find(o => o.value === categoria)?.label ?? categoria}
                </span>
                <span className="ml-auto text-xs text-fresh">Do cadastro do produto</span>
              </div>
            ) : (
              <>
                <select disabled={!isAdmin} id="label-food-category" value={categoria} onChange={e => { setCategoria(e.target.value); setPrazoHoras(''); setValidadeManual(''); setMetodo(getDefaultConservationMethod(e.target.value)); setRuleResult(null) }}
                  className="w-full rounded-lg border border-edge-strong bg-surface-raised px-3 py-2 text-sm text-ink focus:outline-none">
                  <option value="">Selecionar categoria</option>
                  {CATEGORIA_ANVISA_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
                {selectedProduct.tipo === 'ingrediente' && !categoria && (
                  <div className="mt-1 flex items-center gap-1.5 text-xs text-warn">
                    <AlertTriangle className="h-3 w-3" />
                    <span>{meetUnit ? 'Regra operacional Meet. ' : podeCalcularSemCategoria ? 'Sem categoria — validade automática de 168 horas em temperatura ambiente. ' : 'Sem categoria — '}<a href={`/cadastros/produtos/${selectedProduct.id}`} className="underline">preencher no cadastro</a></span>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          {/* Método de conservação */}
          <div>
            <label htmlFor="label-conservation-method" className="block text-xs font-medium text-ink-muted mb-1">Método de conservação *</label>
            <select disabled={!meetUnit && (!isAdmin || Boolean(selectedProduct?.metodo_conservacao))} id="label-conservation-method" value={metodo} onChange={e => { setMetodo(e.target.value); setPrazoHoras(''); setValidadeManual(''); setRuleResult(null) }}
              className="w-full rounded-lg border border-edge-strong bg-surface-raised px-3 py-2 text-sm text-ink focus:outline-none">
              <option value="">Selecionar método</option>
              {METODOS.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
            <p className="mt-1 text-xs text-ink-subtle">{meetUnit ? 'Grupo Meet: escolha livre da conservação. Temperatura ambiente: 30 dias (1 mês).' : 'Conservação definida pela administração no cadastro do produto.'}</p>
            {isAdmin && selectedProduct?.tipo === 'ingrediente' && <a href={`/cadastros/produtos/${selectedProduct.id}`} className="mt-1 inline-block text-xs text-fresh-bright underline">Editar padrão no cadastro</a>}
          </div>

          {/* Peso */}
          <div>
            <label className="block text-xs font-medium text-ink-muted mb-1">Peso (kg)</label>
            <input type="number" value={pesoKg} onChange={e => setPesoKg(e.target.value)} min="0.010" step="0.001"
              placeholder="ex: 0.300"
              className="w-full rounded-lg border border-edge-strong bg-surface-raised px-3 py-2 text-sm text-ink placeholder-ink-subtle focus:outline-none" />
          </div>

          {/* Setor */}
          <div>
            <label className="block text-xs font-medium text-ink-muted mb-1">Setor</label>
            <select value={setor} onChange={e => setSetor(e.target.value)}
              className="w-full rounded-lg border border-edge-strong bg-surface-raised px-3 py-2 text-sm text-ink focus:outline-none">
              <option value="">Selecionar setor</option>
              {SETORES.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>

          {/* Lote */}
          <div>
            <label className="block text-xs font-medium text-ink-muted mb-1">Lote</label>
            <input maxLength={80} value={lote} onChange={e => setLote(e.target.value)} placeholder="ex: L2024001"
              className="w-full rounded-lg border border-edge-strong bg-surface-raised px-3 py-2 text-sm text-ink placeholder-ink-subtle focus:outline-none" />
          </div>

          {/* Validade fornecedor */}
          <div>
            <label className="block text-xs font-medium text-ink-muted mb-1">Validade original (fornecedor)</label>
            <DatePicker value={validadeFornecedor} onChange={setValidadeFornecedor} placeholder="dd/mm/aaaa" />
          </div>

          {/* Data manipulação */}
          <div>
            <label className="block text-xs font-medium text-ink-muted mb-1">Data de manipulação *</label>
            {isAdmin ? <DatePicker value={dataManipulacao} onChange={value => { setDataManipulacao(value); setDataManual(true) }} withTime placeholder="Selecionar data e hora" /> : <p className="rounded-lg border border-edge px-3 py-2 text-sm text-ink-muted">Automática: data e hora da emissão</p>}
          </div>

          {isAdmin && <div>
            <label htmlFor="label-duration-hours" className="block text-xs font-medium text-ink-muted mb-1">Prazo de validade (horas)</label>
            <input id="label-duration-hours" type="number" min="0.01" step="any" value={prazoHoras} placeholder={shelfRule ? String(shelfRule.prazo_horas) : 'Ex.: 8'} onChange={e => { setPrazoHoras(e.target.value); setValidadeManual('') }} className="w-full rounded-lg border border-edge-strong bg-surface-raised px-3 py-2 text-sm text-ink" />
            <p className="mt-1 text-xs text-ink-muted">{exigePrazoFabricante && (categoria === 'bebidas' ? 'Prazo livre, definido exclusivamente pelo administrador. ' : 'Informe o prazo após abertura indicado pelo fabricante. ')}Contado a partir da data e hora de manipulação. Vazio: usa o prazo sugerido.{!isAdmin && ' Somente admin pode ampliar o prazo.'}</p>
          </div>}
          {isAdmin && <div>
            <label htmlFor="label-manual-expiry" className="block text-xs font-medium text-ink-muted mb-1">Ajustar vencimento (admin · horário de São Paulo)</label>
            <input id="label-manual-expiry" type="datetime-local" value={validadeManual} onChange={e => setValidadeManual(e.target.value)} className="w-full rounded-lg border border-edge-strong bg-surface-raised px-3 py-2 text-sm text-ink" />
          </div>}

          {/* Validade */}
          <div>
            <label className="block text-xs font-medium text-ink-muted mb-1">Validade *</label>
            <div aria-live="polite" className={`rounded-lg border px-3 py-2 ${validade ? 'border-fresh/40 bg-fresh-soft' : 'border-edge-strong bg-surface-raised'}`}>
              <p className="text-sm text-ink">{loadingRule ? 'Calculando validade…' : validade ? new Date(`${validade}-03:00`).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'Selecione a categoria e o método de conservação.'}</p>
              {shelfRule && validade && <p className="mt-1 text-xs text-fresh-bright">{isAdmin && (validadeManual || (prazoHoras !== '' && Number(prazoHoras) > shelfRule.prazo_horas)) ? 'Validade definida pelo administrador' : shelfRule.source === 'custom' ? 'Prazo definido no cadastro do produto' : shelfRule.reference} · {validade ? Math.round((new Date(saoPauloIso(validade)).getTime() - new Date(saoPauloIso(dataManipulacao)).getTime()) / 3_600_000 * 100) / 100 : shelfRule.prazo_horas}h{validadeFornecedor ? ' · respeita a validade do fornecedor' : ''}</p>}
            </div>
            {validityError && <p role="alert" className="mt-2 text-xs text-alert-bright">{validityError}</p>}
          </div>
        </div>

        {/* Selo */}
        <div>
          <label className="block text-xs font-medium text-ink-muted mb-2">Selo de inspeção</label>
          <div className="flex gap-2">
            {selectedProduct?.sif && <span className="text-sm text-ink-muted">SIF {selectedProduct.sif} · do cadastro</span>}
            {SELOS.map(s => (
              <button key={s} type="button" disabled={!isAdmin || Boolean(selectedProduct?.sif)} onClick={() => setSelo(s)}
                className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors ${
                  selo === s ? 'border-ember bg-ember text-ember-ink' : 'border-edge-strong text-ink-muted hover:text-ink'
                }`}>
                {s}
              </button>
            ))}
          </div>
        </div>

        {/* Responsável */}
        <div>
          <label className="block text-xs font-medium text-ink-muted mb-2">Responsável</label>
          {!selectedUnit ? (
            <p className="text-sm text-ink-subtle">Selecione uma unidade para ver os responsáveis.</p>
          ) : unitResponsaveis.length === 0 ? (
            <p className="text-sm text-ink-subtle">
              Nenhum responsável cadastrado para esta unidade. Cadastre em{' '}
              <a href="/cadastros/responsaveis" className="underline">Cadastros → Responsáveis</a>.
            </p>
          ) : (
            <>
              {unitResponsaveis.length > 6 && (
                <input value={empSearch} onChange={e => setEmpSearch(e.target.value)} placeholder="Buscar responsável"
                  className="mb-2 w-full rounded-lg border border-edge-strong bg-surface-raised px-3 py-2 text-sm text-ink placeholder-ink-subtle focus:outline-none" />
              )}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                {filteredResponsaveis.map(r => (
                  <button key={r.id} type="button" onClick={() => setSelectedResponsavel(r.id)}
                    className={`flex flex-col items-center gap-1.5 rounded-xl border p-3 text-center transition-colors min-h-[80px] ${
                      selectedResponsavel === r.id ? 'border-ember bg-ember-soft' : 'border-edge bg-surface-raised/50 hover:border-edge-strong'
                    }`}>
                    <div className={`flex h-10 w-10 items-center justify-center rounded-full text-xs font-bold text-ink ${getColor(r.id)}`}>
                      {getInitials(r.nome)}
                    </div>
                    <span className="text-xs text-ink-muted leading-tight">{r.nome.split(' ')[0]}</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Ponto de impressão */}
        {printPoints.length > 0 && (
          <div>
            <label className="block text-xs font-medium text-ink-muted mb-1">Ponto de impressão</label>
            <select value={printPointId} onChange={e => setPrintPointId(e.target.value)}
              className="w-full rounded-lg border border-edge-strong bg-surface-raised px-3 py-2 text-sm text-ink focus:outline-none">
              <option value="">Sem ponto de impressão</option>
              {printPoints.map(p => <option key={p.id} value={p.id}>{p.icone ? `${p.icone} ` : ''}{p.name}</option>)}
            </select>
          </div>
        )}

        {faltaPadronizacao && selectedProduct && <p role="alert" className="text-sm text-warn">Peça a um administrador para padronizar conservação e validade no cadastro deste produto.</p>}
        {error && <p className="text-sm text-alert-bright">{error}</p>}

        {conflictLabel && conflictResolution === 'none' && (
          <div className="rounded-lg border border-warn/40 bg-warn-soft px-4 py-3 text-sm text-warn-bright">
            <AlertTriangle className="mb-1 h-4 w-4" />
            Etiqueta ativa para este produto nesta unidade.{' '}
            <a href="/validades" className="underline">Ver detalhes</a>
          </div>
        )}

        <button
          type="submit"
          disabled={saving || faltaPadronizacao || !selectedProduct || !selectedUnit || (!categoria && !podeCalcularSemCategoria) || !metodo || loadingRule || !validade || Boolean(validityError)}
          className="rounded-lg bg-ember px-4 py-2.5 text-sm font-semibold text-ember-ink hover:bg-ember-hover disabled:opacity-40 transition-colors"
        >
          {saving ? 'Salvando...' : 'Gerar Etiqueta'}
        </button>
        {cart && <button type="submit" data-action="cart" disabled={!cart.ready || saving || faltaPadronizacao || !selectedProduct || !selectedUnit || (!categoria && !podeCalcularSemCategoria) || !metodo || loadingRule || !validade || Boolean(validityError)} className="ml-2 rounded-lg border border-ember px-4 py-2.5 text-sm font-semibold text-ember hover:bg-ember-soft disabled:opacity-40">Gerar e adicionar ao carrinho</button>}
        {cartNotice && <div role="status" className="rounded-lg border border-fresh/30 bg-fresh-soft p-3 text-sm text-fresh-bright">{cartNotice}<div className="mt-2 flex flex-wrap gap-4"><a href="/etiquetas/grupos" className="underline">Escolher em outro grupo</a><a href="/etiquetas/carrinho" className="underline">Ver carrinho</a></div></div>}
        {cart?.error && <p role="alert" className="text-sm text-alert-bright">{cart.error}</p>}
      </form>

      {/* Conflito Modal */}
      {showConflictModal && conflictLabel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-xl border border-edge bg-surface p-6 space-y-4">
            <h2 className="font-semibold text-ink">Etiqueta ativa encontrada</h2>
            <div className="rounded-lg border border-edge bg-base p-3 text-sm space-y-1">
              <p className="text-ink font-medium">{conflictLabel.nome}</p>
              <p className="text-ink-muted">Manipulação: {new Date(conflictLabel.data_manipulacao).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}</p>
              <p className="text-ink-muted">Validade: {new Date(conflictLabel.validade).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}</p>
              <p className="text-ink-muted">Responsável: {conflictLabel.responsavel_nome}</p>
            </div>
            <div className="flex flex-col gap-2">
              <button onClick={() => { setConflictResolution('overwrite'); setShowConflictModal(false) }}
                className="rounded-lg bg-alert px-4 py-2 text-sm font-medium text-alert-ink hover:bg-alert-bright transition-colors">
                Sobrepor (descartar a existente)
              </button>
              <button onClick={() => { setConflictResolution('keep'); setShowConflictModal(false) }}
                className="rounded-lg border border-edge-strong px-4 py-2 text-sm font-medium text-ink-muted hover:text-ink transition-colors">
                Gerar nova (manter a existente)
              </button>
              <button onClick={() => { setShowConflictModal(false) }}
                className="text-sm text-ink-subtle hover:text-ink-muted transition-colors">
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Preview */}
      {savedLabel && (
        <div className="border-t border-edge p-5 space-y-4">
          <p className="text-sm font-medium text-fresh-bright">Etiqueta gerada com sucesso!</p>
          <div
            style={{ width: '60mm', height: '60mm', background: '#fff', color: '#000', fontFamily: 'monospace', padding: '4mm', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}
            className="rounded border"
          >
            <div>
              <div style={{ fontWeight: 'bold', fontSize: '13pt', lineHeight: 1.1 }}>{savedLabel.nome}</div>
              {savedLabel.metodo && <div style={{ fontSize: '8pt', lineHeight: 1.2, marginTop: '0.5mm', textTransform: 'uppercase' }}>{savedLabel.metodo}</div>}
            </div>
            {(savedLabel.marca || savedLabel.lote) && <div style={{ fontSize: '7pt' }}>{savedLabel.marca && <div>Marca: {savedLabel.marca}</div>}{savedLabel.lote && <div>Lote: {savedLabel.lote}</div>}</div>}
            {inspectionText(savedLabel.sif, savedLabel.selo) && <div style={{ fontSize: '8pt' }}>{inspectionText(savedLabel.sif, savedLabel.selo)}</div>}
            <div style={{ borderTop: '1px solid #000', borderBottom: '1px solid #000', padding: '3mm 0', margin: '3mm 0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9.5pt', lineHeight: 1.4 }}>
                <span style={{ fontWeight: 'bold' }}>MANIPULAÇÃO:</span>
                <span>{formatLabelExpiry(savedLabel.dataManipulacao, labelExpiryFormat(savedLabel.dataManipulacao, savedLabel.validade, isAdmin, savedLabel))}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontSize: '9.5pt', lineHeight: 1.4 }}>
                <span style={{ fontWeight: 'bold' }}>VALIDADE:</span>
                <span style={{ fontSize: '10pt', fontWeight: 'bold' }}>{formatLabelExpiry(savedLabel.validade, labelExpiryFormat(savedLabel.dataManipulacao, savedLabel.validade, isAdmin, savedLabel))}</span>
              </div>
            </div>
            <div style={{ fontSize: '9pt' }}>
              <b>RESP.:</b> {savedLabel.respNome}
            </div>
            <div style={{ fontSize: '7pt' }}>#{savedLabel.id.slice(0, 6).toUpperCase()}</div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <AddLabelToCart id={savedLabel.id} nome={savedLabel.nome} quantidade={quantidade} />
            <button onClick={handlePrint}
              className="flex items-center gap-2 rounded-lg border border-edge-strong px-4 py-2 text-sm text-ink-muted hover:text-ink transition-colors">
              <Printer className="h-4 w-4" />
              Imprimir Etiqueta
            </button>
            <div className="flex items-center gap-1 rounded-lg border border-edge-strong px-1 py-1">
              <button type="button" onClick={() => setQuantidade(q => Math.max(1, q - 1))}
                className="flex h-7 w-7 items-center justify-center rounded-md text-ink-muted hover:bg-surface-raised hover:text-ink transition-colors">
                <Minus className="h-3.5 w-3.5" />
              </button>
              <input type="number" min={1} value={quantidade}
                onChange={e => setQuantidade(Math.max(1, Number(e.target.value) || 1))}
                className="w-10 bg-transparent text-center text-sm text-ink focus:outline-none" />
              <button type="button" onClick={() => setQuantidade(q => q + 1)}
                className="flex h-7 w-7 items-center justify-center rounded-md text-ink-muted hover:bg-surface-raised hover:text-ink transition-colors">
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
            <button onClick={handlePrintBluetooth}
              className="flex items-center gap-2 rounded-lg bg-ember px-4 py-2 text-sm font-semibold text-ember-ink hover:bg-ember-hover transition-colors">
              <Bluetooth className="h-4 w-4" />
              Imprimir (Bluetooth)
            </button>
            <button type="button" onClick={handleClearBluetoothQueue}
              title="Cancela os trabalhos pendentes no MISE Print"
              className="flex items-center gap-2 rounded-lg border border-alert/40 px-3 py-2 text-sm font-medium text-alert-bright hover:bg-alert/10 transition-colors">
              <Trash2 className="h-4 w-4" />
              Limpar fila
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
