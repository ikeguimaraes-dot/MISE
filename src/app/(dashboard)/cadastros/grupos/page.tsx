import { AdminDeleteButton } from '@/components/admin-delete-button'
import { getMiseSession } from '@/lib/session'
import { createServiceClient } from '@/lib/supabase/server'
import Link from 'next/link'
import { Plus } from 'lucide-react'
import { GroupUnitFolders } from '@/components/group-unit-folders'
import { GROUP_FOLDERS, groupFolder, parseGroupFolder } from '@/lib/group-folders'

export default async function GruposPage({ searchParams }: { searchParams: Promise<{ unidade?: string }> }) {
  const folder = parseGroupFolder((await searchParams).unidade)
  const session = await getMiseSession()
  const isAdmin = session?.role === 'admin'
  const supabase = createServiceClient()
  const { data: groups, error } = await supabase
    .from('groups')
    .select('id, name, icone, parent_id')
    .order('name')
  if (error) throw new Error('Não foi possível carregar os grupos. Tente novamente.')

  const groupsMap = Object.fromEntries((groups ?? []).map(g => [g.id, g.name]))
  const visibleGroups = (groups ?? []).filter(group => groupFolder(group, groups ?? []) === folder)

  return (
    <div className="p-6 space-y-6">
      {folder && <Link href="/cadastros/grupos" className="text-sm text-ember">← Voltar para Unidades</Link>}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-ink">{GROUP_FOLDERS.find(item => item.id === folder)?.name ?? 'Grupos'}</h1>
          <p className="text-sm text-ink-muted">{folder ? 'Categorias de produtos' : 'Clique na pasta da sua unidade para acessar os grupos.'}</p>
        </div>
        <Link href="/cadastros/grupos/novo"
          className="flex items-center gap-2 rounded-lg bg-ember px-4 py-2 text-sm font-semibold text-ember-ink hover:bg-ember-hover transition-colors">
          <Plus className="h-4 w-4" />
          Novo grupo
        </Link>
      </div>

      {!folder ? <GroupUnitFolders groups={groups ?? []} basePath="/cadastros/grupos" /> : <div className="rounded-xl border border-edge bg-surface">
        <div className="divide-y divide-edge">
          {visibleGroups.length === 0 && (
            <p className="px-5 py-8 text-center text-sm text-ink-subtle">Nenhum grupo cadastrado.</p>
          )}
          {visibleGroups.map(g => (
            <div key={g.id} className="flex items-center justify-between px-5 py-3 hover:bg-surface-raised/50 transition-colors">
              <div className="flex items-center gap-3">
                {g.icone && <span className="text-xl">{g.icone}</span>}
                <div>
                  <p className="text-sm font-medium text-ink">{g.name}</p>
                  {g.parent_id && (
                    <p className="text-xs text-ink-subtle">Subgrupo de: {groupsMap[g.parent_id] ?? '—'}</p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-3">
              {isAdmin && <AdminDeleteButton kind="group" id={g.id} name={g.name} />}
              <Link href={`/cadastros/grupos/${g.id}`}
                className="text-xs text-ink-subtle hover:text-ink transition-colors">
                Editar
              </Link>
              </div>
            </div>
          ))}
        </div>
      </div>}
    </div>
  )
}
