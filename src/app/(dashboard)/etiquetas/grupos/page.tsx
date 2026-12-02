import { FolderTree } from 'lucide-react'
import { createServiceClient } from '@/lib/supabase/server'
import { EtiquetasBack, EtiquetasCards } from '../_components/etiquetas-navigation'
import { GroupUnitFolders } from '@/components/group-unit-folders'
import { GROUP_FOLDERS, groupFolder, groupFolderHref, parseGroupFolder } from '@/lib/group-folders'

export default async function GruposPage({ searchParams }: { searchParams: Promise<{ unidade?: string }> }) {
  const folder = parseGroupFolder((await searchParams).unidade)
  const supabase = createServiceClient()
  const { data: groups, error } = await supabase.from('groups').select('id, name, parent_id').order('name')
  if (error) throw new Error('Não foi possível carregar os grupos. Tente novamente.')
  const names = new Map((groups ?? []).map(group => [group.id, group.name]))
  const visibleGroups = (groups ?? []).filter(group => groupFolder(group, groups ?? []) === folder)
  const folderName = GROUP_FOLDERS.find(item => item.id === folder)?.name

  return <div className="mx-auto max-w-6xl space-y-6 p-6 sm:p-8">
    <EtiquetasBack href={folder ? '/etiquetas/grupos' : '/etiquetas'}>{folder ? 'Voltar para Unidades' : 'Voltar para Etiquetas'}</EtiquetasBack>
    <div><h1 className="text-2xl font-bold text-ink">{folderName ?? 'Grupos'}</h1><p className="mt-2 text-sm text-ink-muted">{folder ? 'Escolha um grupo para ver os produtos e emitir uma etiqueta.' : 'Clique na pasta da sua unidade para acessar os grupos.'}</p></div>
    {!folder ? <GroupUnitFolders groups={groups ?? []} basePath="/etiquetas/grupos" /> : <EtiquetasCards cards={visibleGroups.map(group => ({
      title: group.name,
      description: group.parent_id ? `Subgrupo de ${names.get(group.parent_id) ?? 'outro grupo'}. Ver produtos.` : 'Ver os produtos deste grupo.',
      href: groupFolderHref(`/etiquetas/grupos/${group.id}`, folder),
      icon: FolderTree,
    }))} />}
    {folder && !visibleGroups.length && <p className="rounded-xl border border-edge bg-surface p-8 text-center text-sm text-ink-muted">Nenhum grupo cadastrado nesta pasta.</p>}
  </div>
}
