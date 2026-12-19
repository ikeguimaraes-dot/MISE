import { createServiceClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

import { groupSlug } from '@/lib/group-folders'

export async function POST(request: Request) {
  const body = await request.json()
  if (!body.name?.trim()) {
    return NextResponse.json({ error: 'Nome obrigatório.' }, { status: 400 })
  }

  const supabase = createServiceClient()
  const { data, error } = await supabase
    .from('groups')
    .insert({ ...body, slug: groupSlug(body.name) })
    .select('id')
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ id: data.id })
}
