import { notFound } from 'next/navigation'
import { PrintScreen } from '../../mise-print/freneze/print-screen'
import '../../mise-print/freneze/print-screen.css'

export default function MisePrintPreviewPage() {
  if (process.env.NODE_ENV !== 'development') notFound()
  return <PrintScreen demo products={[
    { id: 'demo-molho', nome: 'Molho de tomate', codigo: '001', marca: null, categoria_anvisa: 'molho_caldo', metodo_conservacao: 'Refrigerado até 4°C' },
    { id: 'demo-maca', nome: 'Maçã higienizada', codigo: '002', marca: null, categoria_anvisa: 'vegetal_cru', metodo_conservacao: 'Refrigerado até 5°C' },
  ]} responsaveis={[
    { id: 'demo-ana', nome: 'Ana Ribeiro' },
    { id: 'demo-bruno', nome: 'Bruno Dias' },
  ]} />
}
