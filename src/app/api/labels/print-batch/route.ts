import { NextResponse, type NextRequest } from 'next/server'
import { getMiseSession } from '@/lib/session'
import { createServiceClient } from '@/lib/supabase/server'
import { labelExpiryFormat } from '@/lib/label-expiry'
import { validatePrintCart, type PrintableLabel } from '@/lib/label-print-cart'

export async function POST(request: NextRequest) {
  const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
  const isFreneze = request.nextUrl.searchParams.get('workspace') === 'freneze'
  let actor
  let unitId: string | undefined
  try {
    if (isFreneze) {
      const { MisePrintError, misePrintContext } = await import('@/lib/mise-print-server')
      const context = await misePrintContext().catch(error => {
        if (error instanceof MisePrintError) return error
        throw error
      })
      if (context instanceof MisePrintError) return json({ error: context.message }, context.status)
      actor = context.session
      unitId = context.unitId
    } else actor = await getMiseSession()
  } catch { return json({ error: 'Não foi possível conferir sua sessão. Tente novamente.' }, 503) }
  if (!actor) return json({ error: 'Sua sessão expirou. Entre novamente.' }, 401)
  let items
  try {
    const body = await request.json()
    items = validatePrintCart(body?.items)
    if (!items.length) throw new Error('Adicione etiquetas ao carrinho.')
  } catch (error) { return json({ error: error instanceof Error ? error.message : 'Carrinho inválido.' }, 400) }
  const db = createServiceClient()
  let query = db.schema('mise').from('labels')
    .select('ingredient_id,id,nome,marca,lote,sif,selo,metodo_conservacao,data_manipulacao,validade,responsavel_nome,employee_id,status,created_at')
  if (unitId) query = query.eq('unit_id', unitId)
  const { data: rows, error } = await query.in('id', items.map(item => item.id))
  if (error) return json({ error: 'Não foi possível consultar as etiquetas. Tente novamente.' }, 500)
  const now = Date.now()
  const blocked = items.filter(item => {
    const row = rows?.find(label => label.id === item.id)
    if (!row) return true
    if (actor.role === 'admin') return false
    const age = now - new Date(row.created_at).getTime()
    return !Number.isFinite(age) || age < 0 || age >= 3 * 3600000 || row.status !== 'ativa' || !(new Date(row.validade).getTime() > now)
  })
  if (blocked.length) return json({ error: 'Há etiquetas removidas, finalizadas, vencidas ou fora do prazo de reimpressão. Remova os itens indicados e tente novamente.', blockedIds: blocked.map(item => item.id) }, 409)
  const ingredientIds = [...new Set((rows ?? []).map(row => row.ingredient_id).filter(Boolean))]
  const products = ingredientIds.length ? await db.from('ingredients').select('id,categoria_anvisa').in('id', ingredientIds) : { data: [], error: null }
  if (products.error) return json({ error: 'Não foi possível consultar as categorias das etiquetas.' }, 500)
  const categories = new Map((products.data ?? []).map(product => [product.id, product.categoria_anvisa]))
  const employeeIds = [...new Set((rows ?? []).filter(row => !row.responsavel_nome && row.employee_id).map(row => row.employee_id))]
  const employees = employeeIds.length ? await db.from('employees').select('id,nome').in('id', employeeIds) : { data: [], error: null }
  if (employees.error) return json({ error: 'Não foi possível consultar os responsáveis.' }, 500)
  const labels: PrintableLabel[] = items.map(item => {
    const row = rows!.find(label => label.id === item.id)!
    const product = { nome: row.nome, categoria_anvisa: categories.get(row.ingredient_id) }
    return { id: row.id, ...product, marca: row.marca, lote: row.lote, sif: row.sif, selo: row.selo, metodo: row.metodo_conservacao, dataManipulacao: row.data_manipulacao, validade: row.validade, respNome: row.responsavel_nome || employees.data?.find(employee => employee.id === row.employee_id)?.nome || '', quantidade: item.quantidade, expiryFormat: labelExpiryFormat(row.data_manipulacao, row.validade, actor.role === 'admin', product) }
  })
  return json({ labels })
}
