export const MISE_PRINT_UNIT = 'Frêneze'
export const MISE_PRINT_PATH = '/mise-print/freneze'
export const MISE_PRINT_API = '/api/mise-print/freneze'
export const MISE_PRINT_NAME = 'MISE Print Frêneze'
export const PRODUCT_NAME_LIMIT = 80

export type PrintResponsavel = { id: string; nome: string }
export type PrintProduct = {
  id: string
  nome: string
  codigo: string | null
  group_id?: string | null
  marca: string | null
  lote?: string | null
  sif?: string | null
  categoria_anvisa: string | null
  metodo_conservacao: string | null
}

export type PrintGroup = { id: string; name: string; parent_id: string | null }

export type PrintDates = {
  dataManipulacao: string
  validade: string
  validadePadrao?: string | null
}

export function misePrintLoginPath() {
  return `/login?next=${encodeURIComponent(MISE_PRINT_PATH)}`
}

export function misePrintPinPath() {
  return `/pin-login?next=${encodeURIComponent(MISE_PRINT_PATH)}`
}

export function misePrintReturnPath(next: unknown) {
  return next === MISE_PRINT_PATH ? MISE_PRINT_PATH : '/'
}
