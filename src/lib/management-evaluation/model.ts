import source from './checklist.json'

export type TemplateKey = 'restaurant' | 'support'
export type Answer = '' | 'C' | 'PC' | 'NC' | 'NA' | 'NV'
export const ANSWERS: { value: Answer; label: string; points: number | null }[] = [
  { value: 'C', label: 'Conforme', points: 2 },
  { value: 'PC', label: 'Parcialmente Conforme', points: 1 },
  { value: 'NC', label: 'Não Conforme', points: 0 },
  { value: 'NA', label: 'Não Aplicável', points: null },
  { value: 'NV', label: 'Não Verificado', points: null },
]
export const AREAS = ['Operação', 'RH / DHO', 'Compras', 'Estoque', 'Manutenção', 'Qualidade', 'Controladoria / Financeiro', 'Chefs Executivos', 'Diretoria']
export const ACTION_STATUSES = ['Aberto', 'Em andamento', 'Concluído', 'Reincidente']
export const MODALITIES = ['Rápida', 'Completa', 'Follow-up']
export const VERSION = source.version
export type ItemResponse = { answer: Answer; critical: boolean; evidence: string; area: string; action: string; deadline: string; status: string }
export type VisitData = {
  date: string; time: string; shift: string; manager: string; modality: string; returnDate: string; followUp: string; visitNumber: string
  responses: Record<string, ItemResponse>; indicators: Record<string, string>; samples: Record<string, string>
  strengths: string[]; priorities: string[]; notes: string
}
export type Site = { id: string; name: string; template_key: TemplateKey; unit_id: string | null }
export type Evaluation = { id: string; site_id: string; template_key: TemplateKey; template_version: string; visitor_id: string; visitor_name: string; status: 'draft' | 'completed'; version: number; data: VisitData; summary: ReturnType<typeof calculate>; created_at: string; updated_at: string; completed_at: string | null }
export const emptyResponse = (): ItemResponse => ({ answer: '', critical: false, evidence: '', area: '', action: '', deadline: '', status: 'Aberto' })
export function template(key: TemplateKey) { return source[key] }
export function newVisit(date: string): VisitData {
  return { date, time: '', shift: '', manager: '', modality: 'Completa', returnDate: '', followUp: '', visitNumber: '', responses: {}, indicators: {}, samples: {}, strengths: ['', '', ''], priorities: ['', '', ''], notes: '' }
}
export function indicatorLabels(key: TemplateKey) {
  return key === 'support'
    ? ['HC aprovado', 'HC disponível', 'Escalados', 'Presentes', 'Extras', 'Demandas produção', 'Demandas atendidas', 'Rupturas', 'Próximos vencimentos', 'Refeições servidas', 'Refeições lançadas', 'Manutenções', 'Ocorrências']
    : ['HC aprovado', 'HC disponível', 'Escalados', 'Presentes', 'Extras', 'Meta semanal', 'Realizado semanal', 'Ticket médio', 'Itens 85', 'Itens 86', 'Reservas pax', 'Reclamações', 'Manutenções']
}
export function calculate(key: TemplateKey, responses: Record<string, ItemResponse>) {
  const pillars = template(key).pillars.map(p => {
    let applicable = 0, verified = 0, points = 0, critical = 0, pending = 0
    for (const item of p.items) {
      const r = responses[item.id]
      if (r?.answer !== 'NA') applicable++
      if (r?.answer === 'C' || r?.answer === 'PC' || r?.answer === 'NC') {
        verified++; points += r.answer === 'C' ? 2 : r.answer === 'PC' ? 1 : 0
      }
      if (r?.critical) critical++
      if ((r?.answer === 'PC' || r?.answer === 'NC') && r.status !== 'Concluído') pending++
    }
    return { id: p.id, name: p.name, weight: p.weight, applicable, verified, points, critical, pending, score: verified ? points / (2 * verified) : null, coverage: applicable ? verified / applicable : null }
  })
  const main = pillars.filter(p => p.weight > 0)
  const validWeight = main.reduce((n, p) => n + (p.verified ? p.weight : 0), 0)
  const score = validWeight ? main.reduce((n, p) => n + (p.score ?? 0) * p.weight, 0) / validWeight : null
  const applicable = main.reduce((n, p) => n + p.applicable, 0)
  const verified = main.reduce((n, p) => n + p.verified, 0)
  const coverage = applicable ? verified / applicable : 0
  const critical = pillars.reduce((n, p) => n + p.critical, 0)
  const classification = critical ? 'CRÍTICO' : score === null || coverage < .7 ? 'AVALIAÇÃO INSUFICIENTE' : score >= .9 - 1e-10 ? 'EXCELENTE' : score >= .75 - 1e-10 ? 'BOM' : score >= .6 - 1e-10 ? 'ATENÇÃO' : 'CRÍTICO'
  return { score, coverage, critical, classification, verified, totalVerified: pillars.reduce((n, p) => n + p.verified, 0), applicable, pending: pillars.reduce((n, p) => n + p.pending, 0), eventScore: pillars.find(p => p.weight === 0)?.score ?? null, pillars }
}
export const percentage = (value: number | null) => value === null ? '—' : `${(value * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`

// Treat browser payloads as untrusted. Only known fields and checklist IDs are persisted.
export function validateVisit(input: unknown, key: TemplateKey): VisitData {
  function record(v: unknown): Record<string, unknown> {
    if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('Dados da visita inválidos.')
    return v as Record<string, unknown>
  }
  function str(v: unknown, max = 4000) {
    if (typeof v !== 'string' || v.length > max) throw new Error('Campo inválido ou muito longo.')
    return v.trim()
  }
  function date(v: unknown, required = false) {
    const s = str(v, 10)
    if (!s && !required) return s
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || !Number.isFinite(Date.parse(s)) || new Date(s).toISOString().slice(0, 10) !== s) throw new Error('Data inválida.')
    return s
  }
  const v = record(input), data = newVisit(date(v.date, true))
  data.time = str(v.time, 5)
  if (data.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(data.time)) throw new Error('Hora inválida.')
  for (const field of ['shift', 'manager', 'followUp', 'visitNumber', 'notes'] as const) data[field] = str(v[field])
  data.modality = str(v.modality, 30)
  if (!MODALITIES.includes(data.modality)) throw new Error('Modalidade inválida.')
  data.returnDate = date(v.returnDate)
  const responses = record(v.responses)
  const allowedIds = new Set(template(key).pillars.flatMap(p => p.items.map(i => i.id)))
  for (const [id, raw] of Object.entries(responses)) {
    if (!allowedIds.has(id)) throw new Error('Critério não pertence a este checklist.')
    const r = record(raw), answer = str(r.answer, 2) as Answer
    if (answer !== '' && !ANSWERS.some(a => a.value === answer)) throw new Error('Resposta inválida.')
    if (typeof r.critical !== 'boolean') throw new Error('Marcação crítica inválida.')
    const area = str(r.area, 60), status = str(r.status, 30)
    if ((area && !AREAS.includes(area)) || !ACTION_STATUSES.includes(status)) throw new Error('Área ou status inválido.')
    data.responses[id] = { answer, critical: r.critical, evidence: str(r.evidence), area, status, action: str(r.action), deadline: date(r.deadline) }
  }
  const indicators = record(v.indicators), samples = record(v.samples)
  for (const label of indicatorLabels(key)) if (indicators[label] !== undefined) data.indicators[label] = str(indicators[label], 100)
  for (const label of template(key).samples) if (samples[label] !== undefined) data.samples[label] = str(samples[label])
  for (const field of ['strengths', 'priorities'] as const) {
    if (!Array.isArray(v[field]) || v[field].length !== 3) throw new Error('Fechamento inválido.')
    data[field] = v[field].map(x => str(x))
  }
  return data
}
