'use client'

import Link from 'next/link'
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { ShoppingCart } from 'lucide-react'
import { addPrintCartItem, validatePrintCart, type PrintCartItem } from '@/lib/label-print-cart'

type CartContext = {
  items: PrintCartItem[]; ready: boolean; error: string
  add: (item: PrintCartItem) => boolean
  addMany: (entries: PrintCartItem[]) => boolean
  quantity: (id: string, value: number) => void
  remove: (id: string) => void
  clear: () => void
}
const Context = createContext<CartContext | null>(null)
export function usePrintCart() { return useContext(Context) }

export function PrintCartProvider({ employeeId, children, showShortcut = true }: {
  employeeId: string
  children: ReactNode
  showShortcut?: boolean
}) {
  const [items, setItems] = useState<PrintCartItem[]>([])
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const current = useRef<PrintCartItem[]>([])
  const key = `mise:print-cart:v1:${employeeId}`
  useEffect(() => {
    try {
      const stored = sessionStorage.getItem(key)
      current.current = stored ? validatePrintCart(JSON.parse(stored)) : []
      setItems(current.current)
    } catch { setError('Não foi possível recuperar o carrinho salvo. Você pode iniciar uma nova seleção.') }
    setReady(true)
  }, [key])

  function update(next: PrintCartItem[]) {
    try {
      const valid = validatePrintCart(next)
      current.current = valid
      setItems(valid)
      setError('')
      try { sessionStorage.setItem(key, JSON.stringify(valid)) }
      catch { setError('O carrinho está disponível nesta página, mas o navegador não permitiu salvá-lo para a navegação.') }
      return true
    } catch (error) { setError(error instanceof Error ? error.message : 'Não foi possível atualizar o carrinho.'); return false }
  }
  function addMany(entries: PrintCartItem[]) {
    if (!ready) return false
    try { return update(entries.reduce(addPrintCartItem, current.current)) }
    catch (error) { setError(error instanceof Error ? error.message : 'Não foi possível adicionar a etiqueta.'); return false }
  }
  const total = items.reduce((sum, item) => sum + item.quantidade, 0)
  return <Context.Provider value={{ items, ready, error, add: item => addMany([item]), addMany, quantity: (id, quantidade) => { update(current.current.map(item => item.id === id ? { ...item, quantidade } : item)) }, remove: id => { update(current.current.filter(item => item.id !== id)) }, clear: () => { update([]) } }}>
    {children}
    {showShortcut && ready && total > 0 && <div className="fixed bottom-4 right-4 z-40 max-w-[calc(100vw-2rem)] rounded-xl border border-ember/40 bg-surface p-3 shadow-xl">
      <Link href="/etiquetas/carrinho" className="flex min-h-10 items-center gap-3 text-sm font-semibold text-ember"><ShoppingCart size={20} />Carrinho · {total} etiqueta{total !== 1 ? 's' : ''}</Link>
      {error && <p role="alert" className="mt-2 max-w-xs text-xs text-alert-bright">{error}</p>}
    </div>}
  </Context.Provider>
}

export function AddLabelToCart({ id, nome, quantidade = 1 }: Omit<PrintCartItem, 'quantidade'> & { quantidade?: number }) {
  const cart = usePrintCart()
  const [notice, setNotice] = useState('')
  if (!cart) return null
  const inCart = cart.items.some(item => item.id === id)
  return <div>
    <button type="button" disabled={!cart.ready} onClick={() => { if (cart.add({ id, nome, quantidade })) setNotice('Adicionada ao carrinho.') }} className="flex min-h-10 items-center gap-2 rounded-lg border border-edge-strong px-3 py-2 text-xs text-ink-muted hover:text-ember disabled:opacity-40"><ShoppingCart size={15} />{inCart ? quantidade === 1 ? 'Adicionar mais uma' : `Adicionar mais ${quantidade}` : 'Adicionar ao carrinho'}</button>
    {notice && <p role="status" className="mt-1 text-xs text-fresh-bright">{notice}</p>}
    {cart.error && <p role="alert" className="mt-1 text-xs text-alert-bright">{cart.error}</p>}
  </div>
}
