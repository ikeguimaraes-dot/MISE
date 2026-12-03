import { notFound, redirect } from 'next/navigation'
import { randomUUID } from 'node:crypto'
import { accessibleSites, evaluationAccess } from '@/lib/management-evaluation/server'
import { newVisit, VERSION, calculate, type Evaluation } from '@/lib/management-evaluation/model'
import { EvaluationForm } from '@/components/management-evaluation/evaluation-form'
import '@/components/management-evaluation/evaluation.css'

export default async function VisitPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ site?: string }> }) {
  const access = await evaluationAccess()
  if (!access) redirect('/login')
  const sites = await accessibleSites(access)
  const { id } = await params
  if (id === 'nova') {
    if (!access.canWrite) redirect('/avaliacao-gestao')
    const { site: siteId } = await searchParams
    const site = sites.find(s => s.id === siteId)
    if (!site) notFound()
    const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())
    const data = newVisit(date)
    const visit: Evaluation = { id: randomUUID(), site_id: site.id, template_key: site.template_key, template_version: VERSION, visitor_id: access.session.employeeId, visitor_name: access.session.employeeName, status: 'draft', version: 1, data, summary: calculate(site.template_key, {}), created_at: '', updated_at: '', completed_at: null }
    return <EvaluationForm site={site} initial={visit} isNew canEdit />
  }
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const { data, error } = await access.db.schema('mise').from('management_evaluations').select('*').eq('id', id).in('site_id', sites.map(s => s.id)).maybeSingle()
  if (error) throw new Error('Não foi possível carregar esta visita.')
  if (!data) notFound()
  const visit = data as Evaluation
  const site = sites.find(s => s.id === visit.site_id)!
  return <EvaluationForm site={site} initial={visit} canEdit={access.canWrite && visit.visitor_id === access.session.employeeId && visit.status === 'draft' && visit.template_version === VERSION} />
}
