'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Check, ClipboardCheck, Save, Printer, AlertTriangle } from 'lucide-react'
import { ACTION_STATUSES, ANSWERS, AREAS, MODALITIES, calculate, emptyResponse, indicatorLabels, percentage, template, type Evaluation, type ItemResponse, type Site, type VisitData } from '@/lib/management-evaluation/model'

type Props = { site: Site; initial: Evaluation; canEdit: boolean; isNew?: boolean; preview?: boolean }
export function EvaluationForm({ site, initial, canEdit, isNew = false, preview = false }: Props) {
  const [visit, setVisit] = useState(initial)
  const [data, setData] = useState(initial.data)
  const [created, setCreated] = useState(!isNew)
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [confirmComplete, setConfirmComplete] = useState(false)
  const [filter, setFilter] = useState('all')
  const saveLock = useRef(false)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const editable = canEdit && visit.status === 'draft'
  const checklist = template(site.template_key)
  const summary = calculate(site.template_key, data.responses)
  useEffect(() => {
    if (!dirty) return
    const guard = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', guard)
    return () => window.removeEventListener('beforeunload', guard)
  }, [dirty])
  useEffect(() => {
    const dialog = dialogRef.current
    if (confirmComplete) dialog?.showModal()
    else dialog?.close()
  }, [confirmComplete])
  function change<K extends keyof VisitData>(key: K, value: VisitData[K]) {
    setData(current => ({ ...current, [key]: value })); setDirty(true); setMessage('')
  }
  function item(id: string, patch: Partial<ItemResponse>) {
    setData(current => ({ ...current, responses: { ...current.responses, [id]: { ...(current.responses[id] ?? emptyResponse()), ...patch } } })); setDirty(true); setMessage('')
  }
  async function save(complete = false) {
    if (saveLock.current) return
    if (preview) { setMessage('Prévia: nenhuma informação foi gravada.'); setConfirmComplete(false); return }
    saveLock.current = true; setSaving(true); setError(''); setMessage('')
    try {
      let current = visit
      if (!created) {
        const response = await fetch('/api/avaliacao-gestao', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: visit.id, siteId: site.id, data }) })
        const result = await response.json()
        if (!response.ok) throw new Error(result.error ?? 'Não foi possível criar a visita.')
        current = result.visit; setVisit(current); setCreated(true)
        // The same document remains mounted, including unsaved field state.
        window.history.replaceState(null, '', `/avaliacao-gestao/${current.id}`)
      }
      // Also write after create: safely handles a retry whose initial POST was already saved.
      const response = await fetch(`/api/avaliacao-gestao/${current.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ version: current.version, status: complete ? 'completed' : 'draft', data }) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Não foi possível salvar a visita.')
      setVisit(result.visit); setData(result.visit.data); setDirty(false); setConfirmComplete(false)
      setMessage(complete ? 'Visita concluída e preservada no histórico.' : 'Rascunho salvo. Você pode continuar esta visita pelo histórico.')
    } catch (e) { setError(e instanceof Error ? e.message : 'Falha ao salvar. Tente novamente.') }
    finally { setSaving(false); saveLock.current = false }
  }
  function visible(r: ItemResponse) { return filter === 'all' || (filter === 'pending' && (r.answer === 'PC' || r.answer === 'NC') && r.status !== 'Concluído') || (filter === 'unverified' && (!r.answer || r.answer === 'NV')) || (filter === 'critical' && r.critical) }
  const numeric = (key: string) => { const raw = data.indicators[key]?.trim(); if (!raw) return null; const n = Number(raw.replace(',', '.')); return Number.isFinite(n) ? n : null }
  const hc = numeric('HC disponível'), approved = numeric('HC aprovado')
  const actual = numeric(site.template_key === 'support' ? 'Demandas atendidas' : 'Realizado semanal'), target = numeric(site.template_key === 'support' ? 'Demandas produção' : 'Meta semanal')
  return <div className="evaluation-page">
    <Link href="/avaliacao-gestao" className="evaluation-back no-print" onClick={e => { if (dirty && !window.confirm('Há alterações não salvas. Deseja sair desta visita?')) e.preventDefault() }}><ArrowLeft size={16} /> Histórico de avaliações</Link>
    {preview && <p className="evaluation-notice">PRÉVIA INTERATIVA · sem gravação de dados</p>}
    <header className="evaluation-heading"><div><p className="section-eyebrow">AVALIAÇÃO GESTÃO · {visit.status === 'draft' ? 'RASCUNHO' : 'CONCLUÍDA'}</p><h1>{site.name}</h1><p>Visita de {visit.visitor_name} · {site.template_key === 'support' ? 'Checklist específico da Casa de Apoio' : 'Check-up executivo operacional'}</p></div><button type="button" className="evaluation-button no-print" onClick={() => window.print()}><Printer size={16} /> Imprimir</button></header>
    <div className="evaluation-score-grid" aria-live="polite">
      <div className="evaluation-score"><span>Nota geral</span><strong>{percentage(summary.score)}</strong><small>{summary.classification}</small></div>
      <div className="evaluation-score"><span>Cobertura</span><strong>{percentage(summary.coverage)}</strong><small>{summary.verified} de {summary.applicable} critérios aplicáveis</small></div>
      <div className="evaluation-score"><span>Ocorrências críticas</span><strong>{summary.critical}</strong><small>Prevalecem sobre a nota</small></div>
      <div className="evaluation-score"><span>Pendências</span><strong>{summary.pending}</strong><small>PC e NC ainda não concluídos</small></div>
    </div>
    <details className="evaluation-panel evaluation-rules"><summary>Legenda e cálculo da avaliação</summary><div className="evaluation-legend">{ANSWERS.map(a => <span key={a.value}><b>{a.value}</b> {a.label}{a.points !== null ? ` · ${a.points} pontos` : ''}</span>)}</div><p>NA exclui o item. NV e campos vazios reduzem a cobertura. A nota geral pondera os pilares verificados pelos seus pesos. Cobertura inferior a 70% indica avaliação insuficiente. Excelente ≥ 90%; bom ≥ 75%; atenção ≥ 60%; crítico abaixo de 60% ou com qualquer ocorrência crítica.</p>{site.template_key === 'restaurant' ? <p>Eventos têm nota complementar: <strong>{percentage(summary.eventScore)}</strong>. Seus itens não entram na nota geral nem na cobertura geral; críticos e pendências continuam sendo sinalizados.</p> : <p>Pesos específicos da Casa de Apoio conforme a proposta inicial da planilha HOS.</p>}</details>
    <fieldset disabled={!editable || saving} className="evaluation-fieldset">
      <section className="evaluation-panel"><h2>Dados da visita</h2><div className="evaluation-fields">
        <Field label="Data"><input required type="date" value={data.date} onChange={e => change('date', e.target.value)} /></Field>
        <Field label="Hora"><input type="time" value={data.time} onChange={e => change('time', e.target.value)} /></Field>
        <Field label="Turno"><input value={data.shift} onChange={e => change('shift', e.target.value)} placeholder="Ex.: almoço" /></Field>
        <Field label="Gerente / responsável da casa"><input value={data.manager} onChange={e => change('manager', e.target.value)} /></Field>
        <Field label="Modalidade"><select value={data.modality} onChange={e => change('modality', e.target.value)}>{MODALITIES.map(m => <option key={m}>{m}</option>)}</select></Field>
        <Field label="Retorno previsto"><input type="date" value={data.returnDate} onChange={e => change('returnDate', e.target.value)} /></Field>
        <Field label="Follow-up"><input value={data.followUp} onChange={e => change('followUp', e.target.value)} placeholder="Referência da visita anterior" /></Field>
        <Field label="Visita nº"><input value={data.visitNumber} onChange={e => change('visitNumber', e.target.value)} /></Field>
      </div></section>
      <details className="evaluation-panel"><summary>Fotografia operacional</summary><p className="evaluation-help">Preencha os indicadores disponíveis no momento da visita.</p><div className="evaluation-fields">{indicatorLabels(site.template_key).map(label => <Field key={label} label={label}><input value={data.indicators[label] ?? ''} onChange={e => change('indicators', { ...data.indicators, [label]: e.target.value })} /></Field>)}</div><p className="evaluation-help">GAP HC: {hc !== null && approved !== null ? hc - approved : '—'} · {site.template_key === 'support' ? 'Atendimento' : 'Atingimento'}: {percentage(actual !== null && target !== null && target > 0 ? actual / target : null)}</p></details>
    </fieldset>
    <section className="evaluation-panel"><h2>Resultado por pilar</h2><div className="evaluation-table-wrap"><table><thead><tr><th>Pilar</th><th>Peso</th><th>Nota</th><th>Cobertura</th></tr></thead><tbody>{summary.pillars.map(p => <tr key={p.id}><th scope="row">{p.name}</th><td>{p.weight ? percentage(p.weight) : 'Complementar'}</td><td>{percentage(p.score)}</td><td>{percentage(p.coverage)}</td></tr>)}</tbody></table></div></section>
    <div className="evaluation-heading no-print"><h2>Checklist da visita</h2><label className="evaluation-filter">Exibir<select value={filter} onChange={e => setFilter(e.target.value)}><option value="all">Todos os critérios</option><option value="pending">Pendências</option><option value="unverified">Não verificados</option><option value="critical">Críticos</option></select></label></div>
    {checklist.pillars.map((pillar, index) => <details key={pillar.id} className="evaluation-panel evaluation-pillar" open={index === 0 || filter !== 'all'}><summary><span>{pillar.id} · {pillar.name}</span><span className="evaluation-pillar-note">{percentage(summary.pillars[index].score)} · {summary.pillars[index].verified}/{summary.pillars[index].applicable} verificados</span></summary><fieldset disabled={!editable || saving} className="evaluation-fieldset">{pillar.items.filter(i => visible(data.responses[i.id] ?? emptyResponse())).map(i => {
      const r = data.responses[i.id] ?? emptyResponse()
      return <article key={i.id} className={`evaluation-item ${r.critical ? 'is-critical' : ''}`}><div className="evaluation-item-heading"><h3><span>{i.id}</span> {i.text}</h3><label className="evaluation-critical"><input type="checkbox" checked={r.critical} onChange={e => item(i.id, { critical: e.target.checked })} /><AlertTriangle size={14} /> Ocorrência crítica</label></div><label className="evaluation-answer">Resposta<select aria-label={`Resposta ${i.id}: ${i.text}`} value={r.answer} onChange={e => item(i.id, { answer: e.target.value as ItemResponse['answer'] })}><option value="">Selecionar resposta</option>{ANSWERS.map(a => <option key={a.value} value={a.value}>{a.value} — {a.label}{a.points !== null ? ` (${a.points})` : ''}</option>)}</select></label><div className="evaluation-item-fields"><Field label="Evidência / observação"><textarea rows={2} value={r.evidence} onChange={e => item(i.id, { evidence: e.target.value })} /></Field><Field label="Ação corretiva"><textarea rows={2} value={r.action} onChange={e => item(i.id, { action: e.target.value })} /></Field></div><div className="evaluation-fields"><Field label="Área responsável"><select value={r.area} onChange={e => item(i.id, { area: e.target.value })}><option value="">Selecionar área</option>{AREAS.map(a => <option key={a}>{a}</option>)}</select></Field><Field label="Prazo"><input type="date" value={r.deadline} onChange={e => item(i.id, { deadline: e.target.value })} /></Field><Field label="Status da ação"><select value={r.status} onChange={e => item(i.id, { status: e.target.value })}>{ACTION_STATUSES.map(s => <option key={s}>{s}</option>)}</select></Field></div></article>
    })}{!pillar.items.some(i => visible(data.responses[i.id] ?? emptyResponse())) && <p className="evaluation-help">Nenhum critério neste filtro.</p>}</fieldset></details>)}
    <fieldset disabled={!editable || saving} className="evaluation-fieldset"><details className="evaluation-panel"><summary>Testes por amostragem</summary><div className="evaluation-fields">{checklist.samples.map(label => <Field key={label} label={label}><textarea rows={2} value={data.samples[label] ?? ''} onChange={e => change('samples', { ...data.samples, [label]: e.target.value })} placeholder="Evidência e resultado" /></Field>)}</div></details><section className="evaluation-panel"><h2>Fechamento da visita</h2><div className="evaluation-item-fields">{(['strengths', 'priorities'] as const).map(key => <div key={key}>{data[key].map((value, i) => <Field key={i} label={`${key === 'strengths' ? 'Ponto forte' : 'Prioridade'} ${i + 1}`}><textarea rows={2} value={value} onChange={e => change(key, data[key].map((v, n) => n === i ? e.target.value : v))} /></Field>)}</div>)}</div><Field label="Observações finais"><textarea rows={3} value={data.notes} onChange={e => change('notes', e.target.value)} /></Field></section></fieldset>
    {editable && <div className="evaluation-savebar no-print"><div><strong>{saving ? 'Salvando…' : dirty ? 'Alterações não salvas' : created ? 'Visita salva' : 'Nova visita'}</strong><p>Salve o rascunho para retomar pelo histórico.</p></div><div className="evaluation-site-actions"><button type="button" disabled={saving} className="evaluation-button" onClick={() => save()}><Save size={16} /> Salvar rascunho</button><button type="button" disabled={saving || summary.totalVerified === 0} className="evaluation-button primary" onClick={() => setConfirmComplete(true)}><ClipboardCheck size={16} /> Concluir visita</button></div></div>}
    {error && <p role="alert" className="evaluation-error">{error}</p>}{message && <p role="status" className="evaluation-success"><Check size={16} /> {message}</p>}
    {!editable && <p className="evaluation-notice">{visit.status === 'completed' ? 'Visita concluída. Este registro preserva as condições observadas nesta data.' : 'Somente o autor pode editar este rascunho.'}</p>}
    {confirmComplete && <dialog ref={dialogRef} className="evaluation-confirm no-print" aria-labelledby="complete-title" onCancel={() => setConfirmComplete(false)}><div className="evaluation-panel"><h2 id="complete-title">Concluir esta visita?</h2><p>Nota {percentage(summary.score)} · cobertura {percentage(summary.coverage)} · {summary.classification}.</p>{summary.coverage < .7 && <p>A cobertura está abaixo de 70%. A classificação permanecerá insuficiente, salvo ocorrência crítica.</p>}<p>O registro será preservado no histórico e não poderá ser editado. Uma próxima visita terá seu próprio checklist.</p><div className="evaluation-site-actions"><button autoFocus type="button" disabled={saving} className="evaluation-button" onClick={() => setConfirmComplete(false)}>Continuar preenchendo</button><button type="button" disabled={saving} className="evaluation-button primary" onClick={() => save(true)}>Confirmar conclusão</button></div></div></dialog>}
  </div>
}
function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label className="evaluation-field"><span>{label}</span>{children}</label> }
