import { createServiceClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { getMiseSession } from '@/lib/session'
import { isUuid } from '@/lib/business-registration'

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getMiseSession()
  if (!actor) return NextResponse.json({ error: 'Sua sessão expirou. Entre novamente.' }, { status: 401 })
  if (actor.role !== 'admin') return NextResponse.json({ error: 'Somente administradores podem apagar grupos.' }, { status: 403 })
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: 'Grupo inválido.' }, { status: 400 })
  const db = createServiceClient()
  const [products, children] = await Promise.all([
    db.from('ingredients').select('id', { count: 'exact', head: true }).eq('group_id', id),
    db.from('groups').select('id', { count: 'exact', head: true }).eq('parent_id', id),
  ])
  if (products.error || children.error) return NextResponse.json({ error: 'Não foi possível consultar os vínculos do grupo.' }, { status: 500 })
  if (products.count || children.count) return NextResponse.json({ error: 'Mova os produtos e subgrupos para outro grupo antes de apagar este grupo.' }, { status: 409 })
  const result = await db.from('groups').delete().eq('id', id).select('id').maybeSingle()
  if (result.error) return NextResponse.json({ error: result.error.code === '23503' ? 'O grupo possui vínculos. Mova os produtos e subgrupos antes de apagar.' : 'Não foi possível apagar o grupo.' }, { status: result.error.code === '23503' ? 409 : 500 })
  if (!result.data) return NextResponse.json({ error: 'Grupo não encontrado.' }, { status: 404 })
  return NextResponse.json({ id: result.data.id, deleted: true })
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body = await request.json()
  const supabase = createServiceClient()

  const { error } = await supabase.from('groups').update(body).eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ ok: true })
}
