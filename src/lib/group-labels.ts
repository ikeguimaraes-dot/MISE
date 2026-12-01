import { isUuid } from '@/lib/business-registration'
import { MAX_CART_COPIES, MAX_CART_ITEMS, type PrintableLabel } from '@/lib/label-print-cart'

export type GroupLabelItem = { id: string; ingredient_id: string; quantidade: number }
export type GroupLabelRequest = { group_id: string; unit_id: string; responsavel_id: string; items: GroupLabelItem[] }
export type GeneratedGroupRow = {
  id: string; ingredient_id: string; unit_id: string; employee_id: string; responsavel_id: string
  nome: string; marca: string | null; lote: string | null; sif: string | null; selo: string | null
  metodo_conservacao: string; data_manipulacao: string; validade: string; responsavel_nome: string; status: string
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
    return { id: item.id, ingredient_id: item.ingredient_id, quantidade: item.quantidade }
  })
  return { group_id: body.group_id as string, unit_id: body.unit_id as string, responsavel_id: body.responsavel_id as string, items }
}

export function recoverGroupLabels(rows: GeneratedGroupRow[], request: GroupLabelRequest, employeeId: string, admin = false): PrintableLabel[] | null {
  if (!rows.length) return null
  if (rows.length !== request.items.length) throw new Error('Não foi possível confirmar o lote completo. Consulte as etiquetas antes de gerar outra seleção.')
  return request.items.map(item => {
    const row = rows.find(row => row.id === item.id)
    if (!row || row.ingredient_id !== item.ingredient_id || row.unit_id !== request.unit_id || row.responsavel_id !== request.responsavel_id || row.employee_id !== employeeId) throw new Error('Este lote não corresponde à seleção ou ao usuário atual.')
    if (row.status !== 'ativa' || !(new Date(row.validade).getTime() > Date.now())) throw new Error('O lote já contém etiquetas vencidas ou finalizadas. Consulte as etiquetas salvas.')
    const age = Date.now() - new Date(row.data_manipulacao).getTime()
    if (!admin && (!Number.isFinite(age) || age < 0 || age >= 3 * 3600000)) throw new Error('O lote passou do prazo de reimpressão. Peça ajuda a um administrador.')
    return { id: row.id, nome: row.nome, marca: row.marca, lote: row.lote, sif: row.sif, selo: row.selo, metodo: row.metodo_conservacao, dataManipulacao: row.data_manipulacao, validade: row.validade, respNome: row.responsavel_nome, quantidade: item.quantidade }
  })
}
