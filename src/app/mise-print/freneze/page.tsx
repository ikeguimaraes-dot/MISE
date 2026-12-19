import type { Metadata, Viewport } from 'next'
import { redirect } from 'next/navigation'
import { MISE_PRINT_NAME, misePrintLoginPath } from '@/lib/mise-print'
import { MisePrintError, misePrintContext, misePrintProducts, misePrintResponsaveis } from '@/lib/mise-print-server'
import { PrintScreen } from './print-screen'
import './print-screen.css'

export const metadata: Metadata = { title: { absolute: MISE_PRINT_NAME } }
export const viewport: Viewport = { themeColor: '#161812', viewportFit: 'cover' }

export default async function MisePrintFrenezePage() {
  try {
    const context = await misePrintContext()
    const [responsaveis, products] = await Promise.all([
      misePrintResponsaveis(context),
      misePrintProducts(context),
    ])
    return <PrintScreen responsaveis={responsaveis} products={products} />
  } catch (error) {
    if (!(error instanceof MisePrintError)) throw error
    if (error.status === 401) redirect(misePrintLoginPath())
    return <main className="mp-shell"><h1>{MISE_PRINT_NAME}</h1><p role="alert">{error.message}</p></main>
  }
}
