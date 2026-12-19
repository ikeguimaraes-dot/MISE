import { getMiseSession } from '@/lib/session'
import { createServiceClient } from '@/lib/supabase/server'
import { MISE_PRINT_UNIT, type PrintProduct, type PrintResponsavel } from '@/lib/mise-print'

export class MisePrintError extends Error {
  constructor(message: string, public status: number) {
    super(message)
  }
}

export async function misePrintContext() {
  const session = await getMiseSession()
  if (!session) throw new MisePrintError('Entre no MISE para imprimir.', 401)

  const db = createServiceClient()
  const [unit, employee] = await Promise.all([
    db.from('units').select('id').eq('name', MISE_PRINT_UNIT).eq('active', true).single(),
    db.from('employees').select('ativo, unit_id').eq('id', session.employeeId).single(),
  ])

  if (unit.error) throw new MisePrintError('Unidade Frêneze indisponível. Tente novamente.', 503)
  if (!employee.data?.ativo || (session.role !== 'admin' && employee.data.unit_id !== unit.data.id)) {
    throw new MisePrintError('Seu acesso não está vinculado à unidade Frêneze.', 403)
  }

  return { db, unitId: unit.data.id as string, employeeId: session.employeeId, session }
}

export async function misePrintResponsaveis(
  { db, unitId }: Awaited<ReturnType<typeof misePrintContext>>,
  id?: string,
): Promise<PrintResponsavel[]> {
  let query = db.schema('mise').from('responsaveis')
    .select('id, nome, responsavel_unidades!inner(unit_id)')
    .eq('ativo', true)
    .eq('responsavel_unidades.unit_id', unitId)
    .order('nome')
  if (id) query = query.eq('id', id)

  const { data, error } = await query
  if (error) throw new MisePrintError('Não foi possível carregar os responsáveis da unidade.', 503)
  return data.map(({ id, nome }) => ({ id, nome }))
}

export async function misePrintProducts(
  { db }: Awaited<ReturnType<typeof misePrintContext>>,
): Promise<PrintProduct[] | null> {
  const products: PrintProduct[] = []
  const pageSize = 500
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await db.from('ingredients')
      .select('id, nome, codigo, marca, lote, sif, categoria_anvisa, metodo_conservacao, group_id')
      .eq('ativo', true)
      .order('nome')
      .order('id')
      .range(offset, offset + pageSize - 1)
    if (error) return null
    products.push(...data)
    if (data.length < pageSize) return products
  }
}

export async function misePrintRecentLabels({ db, unitId, session }: Awaited<ReturnType<typeof misePrintContext>>) {
  let query = db.schema('mise').from('labels')
    .select('id, nome, created_at')
    .eq('unit_id', unitId)
    .order('created_at', { ascending: false })
    .limit(12)
  if (session.role !== 'admin') {
    const now = new Date()
    query = query.eq('status', 'ativa').gt('validade', now.toISOString())
      .gt('created_at', new Date(now.getTime() - 3 * 3600000).toISOString())
  }
  const { data, error } = await query
  return error ? null : data
}
