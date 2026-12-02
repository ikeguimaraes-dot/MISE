export const GROUP_FOLDERS = [
  { id: 'maza', name: 'Maza' },
  { id: 'iky', name: 'Iky' },
  { id: 'outros', name: 'Outros grupos' },
] as const

export type GroupFolder = typeof GROUP_FOLDERS[number]['id']
type Group = { id: string; name: string; parent_id: string | null }

export function parseGroupFolder(value: unknown): GroupFolder | undefined {
  return GROUP_FOLDERS.find(folder => folder.id === value)?.id
}

// Os subgrupos herdam a pasta do ancestral mais próximo identificado.
// Nomes sem unidade permanecem acessíveis sem atribuir uma unidade por suposição.
export function groupFolder(group: Group, groups: Group[]): GroupFolder {
  const byId = new Map(groups.map(item => [item.id, item]))
  const visited = new Set<string>()
  let current: Group | undefined = group
  while (current && !visited.has(current.id)) {
    visited.add(current.id)
    if (/\biky\b/i.test(current.name)) return 'iky'
    if (/\bmaza\b/i.test(current.name)) return 'maza'
    current = current.parent_id ? byId.get(current.parent_id) : undefined
  }
  return 'outros'
}

export function groupFolderHref(path: string, folder: GroupFolder) {
  return `${path}?unidade=${folder}`
}
