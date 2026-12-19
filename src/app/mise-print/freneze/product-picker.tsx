'use client'

import { useMemo, useState, type KeyboardEvent } from 'react'
import { useRouter } from 'next/navigation'
import { PRODUCT_NAME_LIMIT, type PrintProduct } from '@/lib/mise-print'

function searchable(value: string) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('pt-BR').trim()
}

export function ProductPicker({ products, value, onChange, onSelect }: {
  products: PrintProduct[] | null
  value: string
  onChange: (value: string) => void
  onSelect: (product: PrintProduct) => void
}) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const router = useRouter()
  const index = useMemo(() => (products ?? []).map(product => ({
    product,
    search: searchable([product.nome, product.codigo, product.marca].join(' ')),
  })), [products])
  const terms = searchable(value).split(/\s+/)
  const results = index.filter(entry => terms.every(term => entry.search.includes(term))).slice(0, 8)
  const expanded = open && results.length > 0

  function select(product: PrintProduct) {
    setOpen(false)
    setActive(-1)
    onSelect(product)
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') {
      setOpen(false)
      setActive(-1)
    } else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && results.length) {
      event.preventDefault()
      setOpen(true)
      const direction = event.key === 'ArrowDown' ? 1 : -1
      const next = active < 0 ? (direction > 0 ? 0 : results.length - 1) : (active + direction + results.length) % results.length
      setActive(next)
      requestAnimationFrame(() => document.getElementById(`mp-product-option-${next}`)?.scrollIntoView({ block: 'nearest' }))
    } else if (event.key === 'Enter' && expanded) {
      event.preventDefault()
      const result = results[active] ?? (results.length === 1 ? results[0] : undefined)
      if (result) select(result.product)
    }
  }

  return (
    <div className="mp-product-picker">
      <input id="mp-product" name="nome" value={value} maxLength={PRODUCT_NAME_LIMIT} required
        placeholder="Buscar pelo nome do produto" autoComplete="off" role="combobox"
        aria-autocomplete="list" aria-expanded={expanded}
        aria-controls={expanded ? 'mp-product-results' : undefined}
        aria-activedescendant={expanded && results[active] ? `mp-product-option-${active}` : undefined}
        onFocus={() => setOpen(true)} onClick={() => setOpen(true)}
        onBlur={() => { setOpen(false); setActive(-1) }}
        onChange={event => { setOpen(true); setActive(-1); onChange(event.target.value) }}
        onKeyDown={onKeyDown} />
      {expanded && (
        <ul id="mp-product-results" className="mp-product-results" role="listbox" aria-label="Produtos cadastrados">
          {results.map(({ product }, index) => (
            <li key={product.id} id={`mp-product-option-${index}`} role="option" aria-selected={index === active}
              onMouseDown={event => event.preventDefault()} onClick={() => select(product)}>
              <span>{product.nome}</span>
              {(product.codigo || product.marca) && <small>{[product.codigo, product.marca].filter(Boolean).join(' · ')}</small>}
            </li>
          ))}
        </ul>
      )}
      {open && !results.length && products !== null && (
        <p className="mp-product-empty" role="status">Nenhum produto cadastrado encontrado.</p>
      )}
      {products === null && (
        <p className="mp-error" role="status">Não foi possível carregar o catálogo.{' '}
          <button className="mp-product-retry" type="button" onClick={() => router.refresh()}>Tentar novamente</button>
        </p>
      )}
    </div>
  )
}
