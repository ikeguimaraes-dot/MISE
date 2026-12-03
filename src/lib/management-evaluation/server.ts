import 'server-only'
import { getMiseSession } from '@/lib/session'
import { createServiceClient } from '@/lib/supabase/server'
import type { Site } from './model'

export async function evaluationAccess() {
  const session = await getMiseSession()
  if (!session || session.role === 'cozinheiro') return null
  const db = createServiceClient()
  const { data: employee, error } = await db.from('employees').select('unit_id, ativo, mise_ativo').eq('id', session.employeeId).single()
  if (error || !employee?.ativo || !employee.mise_ativo) return null
  return { session, db, canWrite: session.role === 'admin', unitId: employee.unit_id as string | null }
}
export type EvaluationAccess = NonNullable<Awaited<ReturnType<typeof evaluationAccess>>>
export function canReadSite(access: EvaluationAccess, site: Site) {
  return access.canWrite || (!!site.unit_id && site.unit_id === access.unitId)
}
export async function accessibleSites(access: EvaluationAccess) {
  let query = access.db.schema('mise').from('management_evaluation_sites').select('id,name,template_key,unit_id').order('sort_order')
  if (!access.canWrite) query = query.eq('unit_id', access.unitId ?? '00000000-0000-0000-0000-000000000000')
  const { data, error } = await query
  if (error) throw new Error('Não foi possível carregar os locais de avaliação.')
  return (data ?? []) as Site[]
}
