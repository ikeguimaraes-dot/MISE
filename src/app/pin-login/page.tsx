import { createServiceClient } from '@/lib/supabase/server'
import { PinLoginClient } from './_components/pin-login-client'
import { MISE_PRINT_PATH, MISE_PRINT_UNIT, misePrintReturnPath } from '@/lib/mise-print'

// Employee/PIN availability changes independently of application deployments.
export const dynamic = 'force-dynamic'

export default async function PinLoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const supabase = createServiceClient()
  const returnPath = misePrintReturnPath((await searchParams).next)

  let employeeQuery = supabase
    .from('employees')
    .select('id, nome')
    .eq('ativo', true)
    .eq('mise_ativo', true)
    .order('nome')
  if (returnPath === MISE_PRINT_PATH) {
    const { data: unit } = await supabase.from('units').select('id').eq('name', MISE_PRINT_UNIT).eq('active', true).maybeSingle()
    if (!unit) return <PinLoginClient employees={[]} returnPath={returnPath} />
    employeeQuery = employeeQuery.eq('unit_id', unit.id)
  }
  const { data: employees } = await employeeQuery

  const { data: pinsData } = await supabase
    .schema('mise')
    .from('user_pins')
    .select('employee_id')

  const employeesWithPin = new Set(pinsData?.map(p => p.employee_id) ?? [])
  const filtered = (employees ?? []).filter(e => employeesWithPin.has(e.id))

  return <PinLoginClient employees={filtered} returnPath={returnPath} />
}
