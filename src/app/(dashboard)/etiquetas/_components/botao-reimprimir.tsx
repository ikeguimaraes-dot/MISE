'use client'

import { Bluetooth } from 'lucide-react'
import { buildTSPL, tsplToBase64 } from '@/lib/etiqueta-tspl'
import { labelExpiryFormat } from '@/lib/label-expiry'

export function BotaoReimprimir({
  id,
  nome,
  marca,
  lote,
  sif,
  selo,
  metodo,
  dataManipulacao,
  validade,
  respNome,
  label = 'Reimprimir',
  isAdmin = false,
  categoria_anvisa,
}: {
  id: string
  marca?: string | null
  lote?: string | null
  sif?: string | null
  selo?: string | null
  nome: string
  metodo: string | null
  dataManipulacao: string
  validade: string
  respNome: string
  label?: string
  categoria_anvisa?: string | null
  isAdmin?: boolean
}) {
  function handleReprint() {
    const tspl = buildTSPL({
      nome,
      categoria_anvisa,
      marca,
      lote,
      sif,
      selo,
      metodo,
      dataManipulacao,
      validade,
      respNome,
      id,
      quantidade: 1,
      expiryFormat: labelExpiryFormat(dataManipulacao, validade, isAdmin, { nome, categoria_anvisa }),
    })
    const b64 = tsplToBase64(tspl)
    const url = `miseprint://print?data=${encodeURIComponent(b64)}`
    window.location.href = url
  }

  return (
    <button
      type="button"
      onClick={handleReprint}
      className="flex items-center gap-1.5 rounded-lg border border-edge-strong px-2.5 py-1.5 text-xs font-medium text-ink-muted hover:text-ink transition-colors"
    >
      <Bluetooth className="h-3.5 w-3.5" />
      {label}
    </button>
  )
}
