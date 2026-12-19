'use client'

import { Minus, Plus } from 'lucide-react'
import { MAX_CART_COPIES } from '@/lib/label-print-cart'

export function PrintQuantity({ label, value, onChange, disabled, max = MAX_CART_COPIES }: {
  label: string; value: number; onChange: (value: number) => void; disabled?: boolean; max?: number
}) {
  return <div className="mp-quantity" role="group" aria-label={label}>
    <button type="button" className="mp-cart-step" aria-label={`Diminuir ${label.toLowerCase()}`} disabled={disabled || value <= 1} onClick={() => onChange(value - 1)}><Minus size={16} /></button>
    <input type="number" inputMode="numeric" aria-label={label} min={1} max={max} step={1} disabled={disabled}
      key={value} defaultValue={value} onFocus={event => event.currentTarget.select()}
      onBlur={event => {
        const next = event.currentTarget.valueAsNumber
        if (Number.isSafeInteger(next) && next >= 1 && next <= max) onChange(next)
        else event.currentTarget.value = String(value)
      }}
      onKeyDown={event => {
        if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur() }
      }} />
    <button type="button" className="mp-cart-step" aria-label={`Aumentar ${label.toLowerCase()}`} disabled={disabled || value >= max} onClick={() => onChange(value + 1)}><Plus size={16} /></button>
  </div>
}
