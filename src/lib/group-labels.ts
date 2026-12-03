import { isUuid } from '@/lib/business-registration'
import { MAX_CART_COPIES, MAX_CART_ITEMS, type PrintableLabel } from '@/lib/label-print-cart'
import { labelExpiryFormat, saoPauloIso } from '@/lib/label-expiry'

export type GroupLabelItem = { id: string; ingredient_id: string; quantidade: number; data_manipulacao?: string; validade_manual?: string }
export type GroupLabelRequest = { group_id: string; unit_id: string; responsavel_id: string; items: GroupLabelItem[] }
export type GeneratedGroupRow = {
  id: string; ingredient_id: string; unit_id: string; employee_id: string; responsavel_id: string
  nome: string; marca: string | null; lote: string | null; sif: string | null; selo: string | null
  metodo_conservacao: string; data_manipulacao: string; validade: string; responsavel_nome: string; status: string
  validade_original?: string; validade_alterada_por?: string; validade_alterada_em?: string
  ingredient?: { categoria_anvisa: string | null } | { categoria_anvisa: string | null }[] | null
}

export function changeGroupManipulation(productId: string, value: string, selectedIds: string[], manipulations: Record<string, string>, expiries: Record<string, string>) {
  const affected = selectedIds[0] === productId ? selectedIds : [productId]
  const nextManipulations = { ...manipulations }, nextExpiries = { ...expiries }
  for (const id of affected) { nextManipulations[id] = value; delete nextExpiries[id] }
  return { manipulations: nextManipulations, expiries: nextExpiries }
}

export function validateGroupLabelRequest(input: unknown): GroupLabelRequest {
  if (!input || typeof input !== 'object') throw new Error('Seleção inválida.')
  const body = input as Record<string, unknown>
  for (const field of ['group_id', 'unit_id', 'responsavel_id']) if (!isUuid(body[field])) throw new Error('Selecione um grupo, uma unidade e um responsável válidos.')
  if (!Array.isArray(body.items) || !body.items.length || body.items.length > MAX_CART_ITEMS) throw new Error(`Selecione de 1 a ${MAX_CART_ITEMS} produtos por lote.`)
  const ids = new Set<string>(), products = new Set<string>()
  let total = 0
  const items = body.items.map(item => {
    if (!item || !isUuid(item.id) || !isUuid(item.ingredient_id) || ids.has(item.id) || products.has(item.ingredient_id)) throw new Error('A seleção contém produtos inválidos ou repetidos.')
    if (!Number.isSafeInteger(item.quantidade) || item.quantidade < 1 || item.quantidade > MAX_CART_COPIES) throw new Error('Informe quantidades inteiras de 1 a 500.')
    total += item.quantidade
    if (total > MAX_CART_COPIES) throw new Error('O lote aceita até 500 cópias.')
    ids.add(item.id); products.add(item.ingredient_id)
    for (const field of ['data_manipulacao', 'validade_manual']) if (item[field] != null && (typeof item[field] !== 'string' || item[field].length > 64)) throw new Error('Data inválida na seleção.')
    return { id: item.id, ingredient_id: item.ingredient_id, quantidade: item.quantidade, ...(item.data_manipulacao ? { data_manipulacao: item.data_manipulacao } : {}), ...(item.validade_manual ? { validade_manual: item.validade_manual } : {}) }
  })
  return { group_id: body.group_id as string, unit_id: body.unit_id as string, responsavel_id: body.responsavel_id as string, items }
}

export function recoverGroupLabels(rows: GeneratedGroupRow[], request: GroupLabelRequest, employeeId: string, admin = false): PrintableLabel[] | null {
  if (!rows.length) return null
  if (rows.length !== request.items.length) throw new Error('Não foi possível confirmar o lote completo. Consulte as etiquetas antes de gerar outra seleção.')
  return request.items.map(item => {
    const row = rows.find(row => row.id === item.id)
    if (!row || row.ingredient_id !== item.ingredient_id || row.unit_id !== request.unit_id || row.responsavel_id !== request.responsavel_id || row.employee_id !== employeeId) throw new Error('Este lote não corresponde à seleção ou ao usuário atual.')
    // Postgres pode devolver offsets diferentes para o mesmo instante.
    if ((item.data_manipulacao && new Date(saoPauloIso(item.data_manipulacao)).getTime() !== new Date(row.data_manipulacao).getTime()) || (item.validade_manual && new Date(saoPauloIso(item.validade_manual)).getTime() !== new Date(row.validade).getTime())) throw new Error('As datas deste lote foram alteradas. Consulte as etiquetas salvas antes de imprimir.')
    if (row.status !== 'ativa' || !(new Date(row.validade).getTime() > Date.now())) throw new Error('O lote já contém etiquetas vencidas ou finalizadas. Consulte as etiquetas salvas.')
    const age = Date.now() - new Date(row.data_manipulacao).getTime()
    if (!admin && (!Number.isFinite(age) || age < 0 || age >= 3 * 3600000)) throw new Error('O lote passou do prazo de reimpressão. Peça ajuda a um administrador.')
    const ingredient = Array.isArray(row.ingredient) ? row.ingredient[0] : row.ingredient
    const product = { nome: row.nome, categoria_anvisa: ingredient?.categoria_anvisa }
    return { id: row.id, ...product, marca: row.marca, lote: row.lote, sif: row.sif, selo: row.selo, metodo: row.metodo_conservacao, dataManipulacao: row.data_manipulacao, validade: row.validade, respNome: row.responsavel_nome, quantidade: item.quantidade, expiryFormat: labelExpiryFormat(row.data_manipulacao, row.validade, admin, product) }
  })
}
