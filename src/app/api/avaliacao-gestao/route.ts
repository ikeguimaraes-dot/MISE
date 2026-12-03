import { NextResponse } from 'next/server'
import { evaluationAccess, canReadSite } from '@/lib/management-evaluation/server'
import { calculate, validateVisit, VERSION, type Site } from '@/lib/management-evaluation/model'

export async function POST(request: Request) {
  const access = await evaluationAccess()
  if (!access) return NextResponse.json({ error: 'Acesso não autorizado.' }, { status: 401 })
  if (!access.canWrite) return NextResponse.json({ error: 'Somente a fiscalização pode registrar visitas.' }, { status: 403 })
  if (request.headers.get('origin') !== new URL(request.url).origin) return NextResponse.json({ error: 'Origem inválida.' }, { status: 403 })
  let body
  try {
    const text = await request.text()
    if (text.length > 250000) throw new Error('Visita muito grande.')
    body = JSON.parse(text)
    if (!body || typeof body !== 'object' || typeof body.siteId !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.id)) throw new Error('Visita inválida.')
  } catch { return NextResponse.json({ error: 'Dados da visita inválidos.' }, { status: 400 }) }
  const { data: site } = await access.db.schema('mise').from('management_evaluation_sites').select('*').eq('id', body.siteId).single()
  if (!site || !canReadSite(access, site as Site)) return NextResponse.json({ error: 'Local não autorizado.' }, { status: 403 })
  let data
  try { data = validateVisit(body.data, site.template_key) } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 400 }) }
  const { data: saved, error } = await access.db.schema('mise').from('management_evaluations').insert({
    id: body.id, site_id: site.id, template_key: site.template_key, template_version: VERSION,
    visitor_id: access.session.employeeId, visitor_name: access.session.employeeName,
    data, summary: calculate(site.template_key, data.responses),
  }).select('*').single()
  if (error?.code === '23505') {
    // A retry after a lost response returns the original visit, never creates a duplicate.
    const { data: existing } = await access.db.schema('mise').from('management_evaluations').select('*').eq('id', body.id).eq('visitor_id', access.session.employeeId).eq('site_id', site.id).maybeSingle()
    if (existing) return NextResponse.json({ visit: existing })
  }
  if (error) return NextResponse.json({ error: 'Não foi possível salvar. Suas respostas continuam nesta tela; tente novamente.' }, { status: 500 })
  return NextResponse.json({ visit: saved }, { status: 201 })
}
