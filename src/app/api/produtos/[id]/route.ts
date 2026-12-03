import { saveProduct } from '@/lib/product-registration-server'
import { requireMiseRole } from '@/lib/session'
import { createServiceClient } from '@/lib/supabase/server'
import { isUuid } from '@/lib/business-registration'
import { NextResponse } from 'next/server'

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return saveProduct(request, (await params).id)
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const actor = await requireMiseRole(['admin'])
  if (!actor) return NextResponse.json({ error: 'Somente administradores podem apagar produtos.' }, { status: 403 })
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: 'Produto inválido.' }, { status: 400 })
  // Retira o produto do catálogo sem apagar o histórico de etiquetas e estoque.
  const result = await createServiceClient().from('ingredients').update({ ativo: false }).eq('id', id).select('id').maybeSingle()
  if (result.error) return NextResponse.json({ error: 'Não foi possível apagar o produto.' }, { status: 500 })
  if (!result.data) return NextResponse.json({ error: 'Produto não encontrado.' }, { status: 404 })
  return NextResponse.json({ deleted: true, id: result.data.id })
}
