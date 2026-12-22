import { NextResponse } from 'next/server'
import { resolveShelfLifeRule, resolveMeetLabelUnit } from '@/lib/shelf-life-server'
import { IS_MAZA_WORKSPACE } from '@/lib/shelf-life'
import { getMiseSession } from '@/lib/session'

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  try {
    const meetUnit = await resolveMeetLabelUnit(searchParams.get('unit_id'))
    const canSetProductRules = !IS_MAZA_WORKSPACE || (await getMiseSession())?.role === 'admin'
    const rule = await resolveShelfLifeRule({
      meetUnit,
      useMazaSelectedMethod: IS_MAZA_WORKSPACE,
      method: searchParams.get('metodo') ?? '',
      category: canSetProductRules ? searchParams.get('categoria') : null,
      ingredientId: searchParams.get('ingredient_id'),
      manufacturerHours: canSetProductRules && searchParams.has('prazo_fabricante_horas') ? Number(searchParams.get('prazo_fabricante_horas')) : null,
    })
    return NextResponse.json(rule)
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Não foi possível calcular a validade.' }, { status: 422 })
  }
}
