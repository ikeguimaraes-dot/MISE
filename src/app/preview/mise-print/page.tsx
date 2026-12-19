import { notFound } from 'next/navigation'
import { PrintScreen } from '../../mise-print/freneze/print-screen'
import '../../mise-print/freneze/print-screen.css'

export default function MisePrintPreviewPage() {
  if (process.env.NODE_ENV !== 'development') notFound()
  return <PrintScreen demo responsaveis={[
    { id: 'demo-ana', nome: 'Ana Ribeiro' },
    { id: 'demo-bruno', nome: 'Bruno Dias' },
  ]} />
}
