import { batchPrintHtml, type PrintableLabel } from '@/lib/label-print-cart'

export function openLabelPrintWindow() {
  const popup = window.open('', '_blank')
  if (!popup) throw new Error('Permita a abertura da janela de impressão neste navegador.')
  popup.opener = null
  popup.document.title = 'MISE · Preparando impressão'
  popup.document.body.textContent = 'Conferindo as etiquetas…'
  return popup
}

export function printLabelsInWindow(popup: Window, labels: PrintableLabel[]) {
  if (popup.closed) throw new Error('A janela de impressão foi fechada. Tente novamente.')
  popup.document.open()
  popup.document.write(batchPrintHtml(labels))
  popup.document.close()
  popup.focus()
  window.setTimeout(() => { if (!popup.closed) popup.print() }, 250)
}
