import type { Metadata, Viewport } from 'next'
import { redirect } from 'next/navigation'
import { PrintCartProvider } from '@/components/labels/print-cart'
import { MISE_PRINT_NAME, misePrintLoginPath } from '@/lib/mise-print'
import { MisePrintError, misePrintContext, misePrintProducts, misePrintRecentLabels, misePrintResponsaveis } from '@/lib/mise-print-server'
import { PrintScreen } from './print-screen'
import './print-screen.css'

export const metadata: Metadata = { title: { absolute: MISE_PRINT_NAME } }
export const viewport: Viewport = { themeColor: '#161812', viewportFit: 'cover' }

export default async function MisePrintFrenezePage() {
  try {
    const context = await misePrintContext()
    const [responsaveis, products, recent] = await Promise.all([
      misePrintResponsaveis(context),
      misePrintProducts(context),
      misePrintRecentLabels(context),
    ])
    return (
      <PrintCartProvider key={context.employeeId} employeeId={context.employeeId} showShortcut={false}>
        <PrintScreen responsaveis={responsaveis} products={products} recent={recent} isAdmin={context.session.role === 'admin'} canManageGroups={context.session.role !== 'cozinheiro'} />
      </PrintCartProvider>
    )
  } catch (error) {
    if (!(error instanceof MisePrintError)) throw error
    if (error.status === 401) redirect(misePrintLoginPath())
    return <main className="mp-shell"><h1>{MISE_PRINT_NAME}</h1><p role="alert">{error.message}</p></main>
  }
}
