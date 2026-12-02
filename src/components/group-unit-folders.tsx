import Link from 'next/link'
import { ArrowRight, Folder } from 'lucide-react'
import { GROUP_FOLDERS, groupFolder, groupFolderHref } from '@/lib/group-folders'

export function GroupUnitFolders({ groups, basePath }: { groups: { id: string; name: string; parent_id: string | null }[]; basePath: string }) {
  return <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
    {GROUP_FOLDERS.map(folder => {
      const count = groups.filter(group => groupFolder(group, groups) === folder.id).length
      if (folder.id === 'outros' && !count) return null
      return <Link key={folder.id} href={groupFolderHref(basePath, folder.id)} className="group flex min-h-48 flex-col rounded-2xl border border-edge bg-surface p-6 transition-colors hover:border-ember/50 hover:bg-surface-raised focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ember">
        <Folder size={32} strokeWidth={1.6} className="mb-5 text-ember" />
        <h2 className="text-lg font-semibold text-ink">{folder.name}</h2>
        <p className="mt-2 text-sm text-ink-muted">{count} {count === 1 ? 'grupo' : 'grupos'}{folder.id === 'outros' ? ' sem unidade identificada no nome.' : ' nesta unidade.'}</p>
        <span className="mt-auto flex items-center gap-2 pt-5 text-sm font-medium text-ember">Abrir pasta <ArrowRight size={16} /></span>
      </Link>
    })}
  </div>
}
