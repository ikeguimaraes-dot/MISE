import { isUuid } from '@/lib/business-registration'
import { groupSlug } from '@/lib/group-folders'
import { MisePrintError, misePrintContext } from '@/lib/mise-print-server'

const fields = 'id, name, parent_id'

async function handle(action: () => Promise<unknown>) {
  const headers = { 'Cache-Control': 'no-store' }
  try {
    return Response.json(await action(), { headers })
  } catch (error) {
    if (error instanceof MisePrintError) {
      return Response.json({ error: error.message }, { status: error.status, headers })
    }
    return Response.json({ error: 'Não foi possível atualizar os grupos. Tente novamente.' }, { status: 500, headers })
  }
}

async function groupManager() {
  const context = await misePrintContext()
  if (context.session.role === 'cozinheiro') throw new MisePrintError('Somente administradores e gerentes podem alterar o cadastro de grupos.', 403)
  return context.db
}

export async function GET() {
  return handle(async () => {
    const { db, unitId } = await misePrintContext()
    const { data, error } = await db.from('groups').select(fields).order('name')
    if (error) throw new MisePrintError('Não foi possível carregar os grupos.', 503)
    return { groups: data, unitId }
  })
}

export async function POST(request: Request) {
  return handle(async () => {
    const db = await groupManager()
    const body = await request.json().catch(() => null)
    const name = typeof body?.name === 'string' ? body.name.trim().replace(/\s+/g, ' ') : ''
    const slug = groupSlug(name)
    const parentId = body?.parentId ?? null
    if (!slug || name.length > 100 || (parentId !== null && !isUuid(parentId))) {
      throw new MisePrintError('Informe um nome e um grupo pai válidos.', 422)
    }
    const { data, error } = await db.from('groups').insert({ name, slug, parent_id: parentId }).select(fields).single()
    if (error?.code === '23505') throw new MisePrintError('Já existe um grupo com esse nome.', 409)
    if (error?.code === '23503') throw new MisePrintError('O grupo pai não está mais disponível.', 409)
    if (error) throw new MisePrintError('Não foi possível criar o grupo.', 503)
    return { group: data }
  })
}

export async function PATCH(request: Request) {
  return handle(async () => {
    const db = await groupManager()
    const body = await request.json().catch(() => null)
    const { groupId, productId, currentGroupId } = body ?? {}
    if (!isUuid(groupId) || !isUuid(productId) || (currentGroupId !== null && !isUuid(currentGroupId))) {
      throw new MisePrintError('Escolha um grupo e um produto do catálogo.', 422)
    }
    const group = await db.from('groups').select('id').eq('id', groupId).maybeSingle()
    if (group.error) throw new MisePrintError('Não foi possível consultar o grupo.', 503)
    if (!group.data) throw new MisePrintError('Grupo não encontrado.', 404)
    const update = db.from('ingredients').update({ group_id: groupId }).eq('id', productId).eq('ativo', true)
    const { data, error } = await (currentGroupId === null ? update.is('group_id', null) : update.eq('group_id', currentGroupId))
      .select('id').maybeSingle()
    if (error) throw new MisePrintError('Não foi possível adicionar o produto ao grupo.', 503)
    if (!data) {
      const current = await db.from('ingredients').select('id, group_id').eq('id', productId).eq('ativo', true).maybeSingle()
      if (current.error) throw new MisePrintError('Não foi possível consultar o produto.', 503)
      if (current.data?.group_id !== groupId) throw new MisePrintError('O vínculo do produto mudou. Reabra o app e confira o cadastro.', 409)
    }
    return { ok: true }
  })
}
