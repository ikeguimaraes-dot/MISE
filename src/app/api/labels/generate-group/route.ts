import { NextResponse, type NextRequest } from 'next/server'
import { MisePrintError, misePrintContext } from '@/lib/mise-print-server'
import { getMiseSession } from '@/lib/session'
import { createServiceClient } from '@/lib/supabase/server'
import { resolveShelfLifeRule } from '@/lib/shelf-life-server'
import { calculateExpiry, MEET_POLICY_ENABLED } from '@/lib/shelf-life'
import { requestedLabelExpiry, saoPauloIso } from '@/lib/label-expiry'
import { recoverGroupLabels, validateGroupLabelRequest, type GeneratedGroupRow } from '@/lib/group-labels'

const FIELDS = 'id,ingredient_id,unit_id,employee_id,responsavel_id,nome,marca,lote,sif,selo,metodo_conservacao,data_manipulacao,validade,responsavel_nome,status'

export async function POST(request: NextRequest) {
  const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
  const isFreneze = request.nextUrl.searchParams.get('workspace') === 'freneze'
  let context
  let actor
  try {
    if (isFreneze) context = await misePrintContext()
    actor = context?.session ?? await getMiseSession()
  } catch (error) {
    if (error instanceof MisePrintError) return json({ error: error.message }, error.status)
    return json({ error: 'Não foi possível conferir sua sessão.' }, 503)
  }
  if (!actor) return json({ error: 'Sua sessão expirou. Entre novamente.' }, 401)
  let input
  try { input = validateGroupLabelRequest(await request.json()) }
  catch (error) { return json({ error: error instanceof Error ? error.message : 'Seleção inválida.' }, 400) }
  if (context && input.unit_id !== context.unitId) return json({ error: 'Selecione a unidade Frêneze.' }, 403)
  if (actor.role !== 'admin' && input.items.some(item => item.data_manipulacao || item.validade_manual)) return json({ error: 'Somente administradores podem alterar as datas das etiquetas.' }, 403)
  const db = context?.db ?? createServiceClient()
  const ids = input.items.map(item => item.id)
  // IDs estáveis por tentativa permitem retomar após perda da resposta, sem duplicar etiquetas.
  const existing = await db.schema('mise').from('labels').select(FIELDS).in('id', ids)
  if (existing.error) return json({ error: 'Não foi possível conferir se este lote já foi gerado. Tente novamente.' }, 500)
  let categories: Record<string, string | null> = {}
  if (existing.data?.length) {
    const products = await db.from('ingredients').select('id,categoria_anvisa').in('id', [...new Set(existing.data.map(row => row.ingredient_id))])
    if (products.error) return json({ error: 'Não foi possível consultar as categorias das etiquetas. Tente novamente.' }, 500)
    categories = Object.fromEntries((products.data ?? []).map(product => [product.id, product.categoria_anvisa]))
  }
  try {
    const labels = recoverGroupLabels(existing.data ?? [], input, actor.employeeId, actor.role === 'admin', categories)
    if (labels) return json({ labels, recovered: true })
  } catch (error) { return json({ error: error instanceof Error ? error.message : 'Lote inválido.' }, 409) }

  const [group, unit, responsible, products] = await Promise.all([
    db.from('groups').select('id').eq('id', input.group_id).maybeSingle(),
    db.from('units').select('id').eq('id', input.unit_id).eq('active', true).maybeSingle(),
    db.schema('mise').from('responsaveis').select('id,nome,responsavel_unidades(unit_id)').eq('id', input.responsavel_id).eq('ativo', true).maybeSingle(),
    db.from('ingredients').select('id,nome,marca,lote,sif,categoria_anvisa,metodo_conservacao,prazo_validade_horas').eq('group_id', input.group_id).eq('ativo', true).in('id', input.items.map(item => item.ingredient_id)),
  ])
  if (group.error || unit.error || responsible.error || products.error) return json({ error: 'Não foi possível consultar os cadastros do grupo. Tente novamente.' }, 500)
  if (!group.data || !unit.data || !responsible.data?.responsavel_unidades?.some((link: { unit_id: string }) => link.unit_id === input.unit_id)) return json({ error: 'Confira o grupo, a unidade ativa e o responsável vinculado a ela.' }, 422)
  categories = Object.fromEntries((products.data ?? []).map(product => [product.id, product.categoria_anvisa]))
  const person = responsible.data!
  const manipulation = new Date().toISOString()
  const rows: GeneratedGroupRow[] = []
  const problems: { ingredient_id: string; error: string }[] = []
  for (let index = 0; index < input.items.length; index += 5) {
    await Promise.all(input.items.slice(index, index + 5).map(async item => {
      const product = products.data?.find(product => product.id === item.ingredient_id)
      try {
        if (!product) throw new Error('Produto inativo ou que não pertence mais a este grupo.')
        if (!product.metodo_conservacao) throw new Error('Padronize a conservação e a validade no cadastro antes de gerar em grupo.')
        const rule = await resolveShelfLifeRule({ ingredientId: product.id, method: product.metodo_conservacao, productSettings: product, meetUnit: MEET_POLICY_ENABLED })
        const itemManipulation = item.data_manipulacao ? saoPauloIso(item.data_manipulacao) : manipulation
        const expiry = requestedLabelExpiry({ manipulation: itemManipulation, baseHours: rule.prazo_horas, manualExpiry: item.validade_manual, admin: actor.role === 'admin' })
        if (new Date(expiry).getTime() <= Date.now()) throw new Error('A validade informada já venceu. Escolha uma data futura.')
        const audit = item.data_manipulacao || item.validade_manual ? { validade_original: calculateExpiry(manipulation, rule.prazo_horas), validade_alterada_por: actor.employeeId, validade_alterada_em: manipulation } : {}
        rows.push({ id: item.id, ingredient_id: product.id, unit_id: input.unit_id, employee_id: actor.employeeId, responsavel_id: person.id, responsavel_nome: person.nome, nome: product.nome, marca: product.marca || null, lote: product.lote || null, sif: product.sif || null, selo: product.sif ? 'SIF' : null, metodo_conservacao: product.metodo_conservacao, data_manipulacao: itemManipulation, validade: expiry, status: 'ativa', ...audit })
      } catch (error) { problems.push({ ingredient_id: item.ingredient_id, error: error instanceof Error ? error.message : 'Não foi possível calcular a validade.' }) }
    }))
  }
  if (problems.length) return json({ error: 'Confira os produtos indicados. Nenhuma etiqueta deste lote foi gerada.', problems }, 422)
  // Um único INSERT: ou todos os produtos são salvos, ou nenhum deles.
  const inserted = await db.schema('mise').from('labels').insert(rows.map(row => ({ ...row, tipo: 'ingrediente' }))).select(FIELDS)
  if (inserted.error) {
    if (inserted.error.code === '23505') {
      const retry = await db.schema('mise').from('labels').select(FIELDS).in('id', ids)
      try {
        const labels = !retry.error && recoverGroupLabels(retry.data ?? [], input, actor.employeeId, actor.role === 'admin', categories)
        if (labels) return json({ labels, recovered: true })
      } catch { /* Um ID de outra seleção nunca autoriza impressão. */ }
    }
    return json({ error: 'Não foi possível confirmar a geração. Tente novamente com a mesma seleção.' }, 500)
  }
  try {
    const labels = recoverGroupLabels(inserted.data ?? [], input, actor.employeeId, actor.role === 'admin', categories)
    if (!labels) throw new Error('Lote sem confirmação')
    return json({ labels }, 201)
  }
  catch { return json({ error: 'Não foi possível confirmar o lote completo. Tente novamente com a mesma seleção.' }, 500) }
}
