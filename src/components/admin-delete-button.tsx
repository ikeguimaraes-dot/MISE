'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

export function AdminDeleteButton({ id, name, kind, onDeleted, redirectTo, disabled = false }: { id: string; name: string; kind: 'label' | 'group' | 'product'; onDeleted?: () => void | Promise<void>; redirectTo?: string; disabled?: boolean }) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const noun = kind === 'label' ? 'etiqueta' : kind === 'product' ? 'produto' : 'grupo'

  async function remove() {
    if (pending || !window.confirm(`Apagar ${noun} “${name}”? ${kind === 'product' ? 'O produto sairá do catálogo ativo. O histórico de etiquetas será preservado.' : 'Esta ação é permanente.'}`)) return
    setPending(true)
    setError('')
    try {
      const response = await fetch(`/api/${kind === 'label' ? 'labels' : kind === 'product' ? 'produtos' : 'grupos'}/${encodeURIComponent(id)}`, { method: 'DELETE' })
      const result = await response.json()
      if (!response.ok || !result.deleted || result.id !== id) throw new Error(result.error || `Não foi possível confirmar a exclusão do ${noun}.`)
      if (onDeleted) await onDeleted()
      if (redirectTo) router.push(redirectTo)
      router.refresh()
    } catch (error) { setError(error instanceof Error ? error.message : 'Falha de conexão. Tente novamente.') }
    finally { setPending(false) }
  }

  return <div>
    <button type="button" disabled={disabled || pending} onClick={() => void remove()} aria-label={`Apagar ${noun} ${name}`} className="min-h-10 rounded-lg border border-alert px-3 py-2 text-xs text-alert-bright hover:bg-alert-soft disabled:opacity-50">{pending ? 'Apagando…' : `Apagar ${noun}`}</button>
    {error && <p role="alert" className="mt-1 text-xs text-alert-bright">{error}</p>}
  </div>
}
