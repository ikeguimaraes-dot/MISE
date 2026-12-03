import { NextResponse } from 'next/server'
import { evaluationAccess, canReadSite } from '@/lib/management-evaluation/server'
import { calculate, validateVisit, VERSION, type Site } from '@/lib/management-evaluation/model'

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const access = await evaluationAccess()
  if (!access) return NextResponse.json({ error: 'Acesso não autorizado.' }, { status: 401 })
  if (!access.canWrite) return NextResponse.json({ error: 'Somente a fiscalização pode alterar visitas.' }, { status: 403 })
  if (request.headers.get('origin') !== new URL(request.url).origin) return NextResponse.json({ error: 'Origem inválida.' }, { status: 403 })
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Visita inválida.' }, { status: 400 })
  let body
  try {
    const text = await request.text()
    if (text.length > 250000) throw new Error('Visita muito grande.')
    body = JSON.parse(text)
    if (!body || !Number.isInteger(body.version) || !['draft', 'completed'].includes(body.status)) throw new Error('Dados inválidos.')
  } catch { return NextResponse.json({ error: 'Dados da visita inválidos.' }, { status: 400 }) }
  const db = access.db.schema('mise')
  const { data: current } = await db.from('management_evaluations').select('*').eq('id', id).single()
  if (!current) return NextResponse.json({ error: 'Visita não encontrada.' }, { status: 404 })
  const { data: site } = await db.from('management_evaluation_sites').select('*').eq('id', current.site_id).single()
  if (!site || !canReadSite(access, site as Site) || current.visitor_id !== access.session.employeeId) return NextResponse.json({ error: 'Somente o autor pode editar esta visita.' }, { status: 403 })
  if (current.status !== 'draft' || current.version !== body.version || current.template_version !== VERSION) return NextResponse.json({ error: 'Esta visita foi atualizada ou concluída. Recarregue antes de editar.' }, { status: 409 })
  let data
  try { data = validateVisit(body.data, current.template_key) } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 400 }) }
  const summary = calculate(current.template_key, data.responses)
  if (body.status === 'completed' && summary.totalVerified === 0) return NextResponse.json({ error: 'Verifique ao menos um critério antes de concluir a visita.' }, { status: 400 })
  const now = new Date().toISOString()
  const { data: saved, error } = await db.from('management_evaluations').update({ data, summary, status: body.status, version: current.version + 1, updated_at: now, completed_at: body.status === 'completed' ? now : null }).eq('id', id).eq('version', body.version).eq('status', 'draft').select('*').maybeSingle()
  if (error) return NextResponse.json({ error: 'Não foi possível salvar. Tente novamente.' }, { status: 500 })
  if (!saved) return NextResponse.json({ error: 'Outra edição foi salva. Recarregue antes de continuar.' }, { status: 409 })
  return NextResponse.json({ visit: saved })
}
