import { NextResponse } from 'next/server'
import { resolveShelfLifeRule, resolveMeetLabelUnit } from '@/lib/shelf-life-server'

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  try {
    const meetUnit = await resolveMeetLabelUnit(searchParams.get('unit_id'))
    const rule = await resolveShelfLifeRule({ meetUnit, method: searchParams.get('metodo') ?? '', category: searchParams.get('categoria'), ingredientId: searchParams.get('ingredient_id'), manufacturerHours: searchParams.has('prazo_fabricante_horas') ? Number(searchParams.get('prazo_fabricante_horas')) : null })
    return NextResponse.json(rule)
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Não foi possível calcular a validade.' }, { status: 422 })
  }
}
