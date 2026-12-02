import { AdminDeleteButton } from '@/components/admin-delete-button'
import { getMiseSession } from '@/lib/session'
import { notFound, redirect } from 'next/navigation'
import { FolderTree } from 'lucide-react'
import { createServiceClient } from '@/lib/supabase/server'
import { EtiquetasBack, EtiquetasCards } from '../../_components/etiquetas-navigation'
import { GroupLabelForm } from './group-label-form'
import { getShelfLifeRule } from '@/lib/shelf-life'
import { groupFolderHref, parseGroupFolder } from '@/lib/group-folders'

export default async function ProdutosDoGrupoPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ unidade?: string }> }) {
  const { id } = await params
  const folder = parseGroupFolder((await searchParams).unidade)
  const backHref = folder ? groupFolderHref('/etiquetas/grupos', folder) : '/etiquetas/grupos'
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
  const customRules = isAdmin && products.length ? await supabase.schema('mise').from('ingredient_shelf_life').select('ingredient_id,metodo_conservacao,prazo_horas').in('ingredient_id', products.map(product => product.id)) : { data: [], error: null }
  const groupProducts = products.map(product => {
    if (!isAdmin) return product
    try {
      if (customRules.error) throw new Error('Não foi possível consultar a validade prevista. Atualize a página.')
      const savedHours = product.prazo_validade_horas == null ? null : Number(product.prazo_validade_horas)
      const custom = customRules.data?.find(rule => rule.ingredient_id === product.id && rule.metodo_conservacao === product.metodo_conservacao)
      const limits = [savedHours, custom ? Number(custom.prazo_horas) : null].filter((hours): hours is number => hours !== null)
      const rule = getShelfLifeRule(product.categoria_anvisa, product.metodo_conservacao || '', limits.length ? Math.min(...limits) : null, savedHours)
      return { ...product, prazo_horas_calculado: rule.prazo_horas }
    } catch (error) { return { ...product, erro_validade: error instanceof Error ? error.message : 'Validade pendente no cadastro.' } }
  })
  const children = childrenResult.data ?? []

  return <div className="mx-auto max-w-6xl space-y-6 p-6 sm:p-8">
    <EtiquetasBack href={backHref}>Voltar para Grupos</EtiquetasBack>
    <div><p className="section-eyebrow mb-2">PRODUTOS DO GRUPO</p><h1 className="text-2xl font-bold text-ink">{groupResult.data.name}</h1><p className="mt-2 text-sm text-ink-muted">Marque os produtos, informe a quantidade de cada etiqueta e use Gerar grupo para imprimir tudo junto.</p></div>
    {isAdmin && <AdminDeleteButton kind="group" id={id} name={groupResult.data.name} redirectTo={backHref} />}
    {children.length > 0 && <section aria-label="Subgrupos" className="space-y-3">
      <h2 className="text-sm font-semibold text-ink">Subgrupos</h2>
      <EtiquetasCards cards={children.map(group => ({ title: group.name, description: 'Ver produtos deste subgrupo.', href: folder ? groupFolderHref(`/etiquetas/grupos/${group.id}`, folder) : `/etiquetas/grupos/${group.id}`, icon: FolderTree }))} />
    </section>}
    <GroupLabelForm key={id} groupId={id} employeeId={session.employeeId} isAdmin={isAdmin} products={groupProducts} units={unitsResult.data ?? []} responsaveis={(responsiblesResult.data ?? []).map(person => ({ id: person.id, nome: person.nome, unit_ids: (person.responsavel_unidades ?? []).map((link: { unit_id: string }) => link.unit_id) }))} />
  </div>
}
