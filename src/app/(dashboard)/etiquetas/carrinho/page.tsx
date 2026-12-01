import { redirect } from 'next/navigation'
import { getMiseSession } from '@/lib/session'
import { PrintCartCheckout } from './print-cart-checkout'

export default async function PrintCartPage() {
  if (!await getMiseSession()) redirect('/login')
  return <PrintCartCheckout />
}
