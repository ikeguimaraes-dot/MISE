import { AdminDeleteButton } from '@/components/admin-delete-button'
import { getMiseSession } from '@/lib/session'
import { notFound, redirect } from 'next/navigation'
import { FolderTree } from 'lucide-react'
import { createServiceClient } from '@/lib/supabase/server'
import { EtiquetasBack, EtiquetasCards } from '../../_components/etiquetas-navigation'
import { GroupLabelForm } from './group-label-form'

export default async function ProdutosDoGrupoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const session = await getMiseSession()
  if (!session) redirect('/login')
  const isAdmin = session?.role === 'admin'
  const supabase = createServiceClient()
  const [groupResult, productsResult, childrenResult, unitsResult, responsiblesResult] = await Promise.all([
    supabase.from('groups').select('id, name').eq('id', id).maybeSingle(),
    supabase.from('ingredients').select('id,nome,categoria_anvisa,metodo_conservacao,prazo_validade_horas').eq('group_id', id).eq('ativo', true).order('nome'),
    supabase.from('groups').select('id, name').eq('parent_id', id).order('name'),
    supabase.from('units').select('id,name').eq('active', true).order('name'),
    supabase.schema('mise').from('responsaveis').select('id,nome,responsavel_unidades(unit_id)').eq('ativo', true).order('nome'),
  ])
  if (groupResult.error || productsResult.error || childrenResult.error || unitsResult.error || responsiblesResult.error) throw new Error('Não foi possível carregar os produtos do grupo. Tente novamente.')
  if (!groupResult.data) notFound()
  const products = productsResult.data ?? []
  const children = childrenResult.data ?? []

  return <div className="mx-auto max-w-6xl space-y-6 p-6 sm:p-8">
    <EtiquetasBack href="/etiquetas/grupos">Voltar para Grupos</EtiquetasBack>
    <div><p className="section-eyebrow mb-2">PRODUTOS DO GRUPO</p><h1 className="text-2xl font-bold text-ink">{groupResult.data.name}</h1><p className="mt-2 text-sm text-ink-muted">Marque os produtos, informe a quantidade de cada etiqueta e use Gerar grupo para imprimir tudo junto.</p></div>
    {isAdmin && <AdminDeleteButton kind="group" id={id} name={groupResult.data.name} redirectTo="/etiquetas/grupos" />}
    {children.length > 0 && <section aria-label="Subgrupos" className="space-y-3">
      <h2 className="text-sm font-semibold text-ink">Subgrupos</h2>
      <EtiquetasCards cards={children.map(group => ({ title: group.name, description: 'Ver produtos deste subgrupo.', href: `/etiquetas/grupos/${group.id}`, icon: FolderTree }))} />
    </section>}
    <GroupLabelForm key={id} groupId={id} employeeId={session.employeeId} products={products} units={unitsResult.data ?? []} responsaveis={(responsiblesResult.data ?? []).map(person => ({ id: person.id, nome: person.nome, unit_ids: (person.responsavel_unidades ?? []).map((link: { unit_id: string }) => link.unit_id) }))} />
  </div>
}
