// Perfil de São Paulo: CVS 5/2013, art. 34. Ver docs/validade-etiquetas.md.
export const SHELF_LIFE_REFERENCE = 'CVS 5/2013 · art. 34'

// Este padrão operacional pertence apenas ao workspace Maza. A referência direta
// à variável pública mantém a mesma lista no navegador e no servidor.
export const IS_MAZA_WORKSPACE = process.env.NEXT_PUBLIC_MISE_WORKSPACE_BADGE?.trim().toUpperCase() === 'MAZA'
export const MAZA_FROZEN_ENABLED = IS_MAZA_WORKSPACE
const MAZA_FROZEN_CATEGORY = { value: 'congelados_30_dias', label: 'Congelados (30 dias) · Maza', hours: 720, maxTemperature: -18 } as const

export const FOOD_CATEGORIES = [
  ...(MAZA_FROZEN_ENABLED ? [MAZA_FROZEN_CATEGORY] : []),
  { value: 'shari', label: 'Shari (arroz japonês) · 8 horas', hours: 8, maxTemperature: 4 },
  { value: 'feitos_empanados', label: 'Fritos / empanados · 24 horas', hours: 24, maxTemperature: 4 },
  { value: 'ambiente_1_dia', label: 'Ambiente · 1 dia (inclui suspiro)', hours: 24, maxTemperature: null },
  { value: 'ambiente_3_dias', label: 'Ambiente · 3 dias', hours: 72, maxTemperature: null },
  { value: 'ambiente_15_dias', label: 'Ambiente · 15 dias', hours: 360, maxTemperature: null },
  { value: 'ambiente_30_dias', label: 'Ambiente · 30 dias', hours: 720, maxTemperature: null },
  { value: 'prazo_personalizado', label: 'Prazo do produto · resfriado ou ambiente', hours: null, maxTemperature: null },
  { value: 'confeitaria_seca', label: 'Confeitaria seca / suspiro · ambiente', hours: null, maxTemperature: null },
  { value: 'ovos', label: 'Ovos (prazo conforme fabricante)', hours: null, maxTemperature: null },
  { value: 'bebidas', label: 'Bebidas (prazo definido pelo admin)', hours: null, maxTemperature: null },
  { value: 'proteina_animal_cozida', label: 'Carnes e aves cozidas', hours: 72, maxTemperature: 4 },
  { value: 'proteina_animal_crua', label: 'Carnes e aves cruas manipuladas', hours: 72, maxTemperature: 4 },
  { value: 'carne_preparada_crua', label: 'Carnes temperadas, moídas, empanadas, espetos e bife rolê crus', hours: 48, maxTemperature: 4 },
  { value: 'pescado_cru', label: 'Pescados crus manipulados', hours: 72, maxTemperature: 2 },
  { value: 'pescado_cozido', label: 'Pescados pós-cocção', hours: 24, maxTemperature: 2 },
  { value: 'frios_embutidos', label: 'Frios e embutidos fatiados, picados ou moídos', hours: 72, maxTemperature: 4 },
  { value: 'maionese', label: 'Maionese e misturas com maionese', hours: 48, maxTemperature: 4 },
  { value: 'vegetal_cozido', label: 'Vegetais cozidos', hours: 72, maxTemperature: 4 },
  { value: 'vegetal_cru', label: 'Frutas e vegetais higienizados ou fracionados; sucos e polpas', hours: 72, maxTemperature: 5 },
  { value: 'arroz_massa_cereais', label: 'Arroz, massas e cereais cozidos', hours: 72, maxTemperature: 4 },
  { value: 'molho_caldo', label: 'Molhos e caldos cozidos (sem pescado ou maionese)', hours: 72, maxTemperature: 4 },
  { value: 'laticinios', label: 'Preparações com laticínios', hours: 72, maxTemperature: 4 },
  { value: 'sobremesa', label: 'Sobremesas e confeitaria com recheio ou cobertura', hours: 72, maxTemperature: 4 },
  { value: 'fritura', label: 'Frituras prontas (exceto pescados)', hours: 72, maxTemperature: 4 },
  { value: 'farinhas_feculas', label: 'Farinhas e féculas (inclui farinha de amêndoa)', hours: null, maxTemperature: null },
  { value: 'oleaginosas_sementes', label: 'Castanhas, amêndoas, nozes e sementes', hours: null, maxTemperature: null },
  { value: 'graos_massas_secas', label: 'Grãos, cereais, leguminosas e massas secas', hours: null, maxTemperature: null },
  { value: 'acucares_adocantes', label: 'Açúcares e adoçantes', hours: null, maxTemperature: null },
  { value: 'temperos_especiarias_secos', label: 'Temperos, especiarias e ervas secas', hours: null, maxTemperature: null },
  { value: 'oleos_gorduras', label: 'Óleos e gorduras industrializados', hours: null, maxTemperature: null },
  { value: 'chocolates_cacau', label: 'Chocolates e cacau em pó', hours: null, maxTemperature: null },
] as const

export const CONSERVATION_METHODS = [
  { value: 'Refrigerado até 2°C', maxTemperature: 2 },
  { value: 'Refrigerado até 4°C', maxTemperature: 4 },
  { value: 'Refrigerado até 5°C', maxTemperature: 5 },
  { value: 'Congelado de 0 a -5°C', hours: 240, maxTemperature: 0 },
  { value: 'Congelado de -6 a -10°C', hours: 480, maxTemperature: -6 },
  { value: 'Congelado de -11 a -18°C', hours: 720, maxTemperature: -11 },
  { value: 'Congelado -18°C', hours: 720, maxTemperature: -18 },
  { value: 'Congelado abaixo de -18°C', hours: 2160, maxTemperature: -18.01 },
  { value: 'Temperatura ambiente' },
] as const

export type ShelfLifeRule = {
  prazo_horas: number
  source: 'cvs' | 'custom' | 'manufacturer' | 'operational'
  reference: string
}

// O projeto padrão KPH atende todas as unidades do grupo Meet. Outros
// workspaces, como Maza, preservam suas próprias regras.
export const MEET_POLICY_ENABLED = ['KPH', 'MEET', 'MEET & EAT'].includes(
  process.env.NEXT_PUBLIC_MISE_WORKSPACE_BADGE?.trim().toUpperCase() || 'KPH',
)

// Exceção operacional de todas as unidades do grupo Meet; não representa um prazo da CVS.
export function getMeetShelfLifeRule(category: string | null | undefined, method: string, savedHours?: number | null): ShelfLifeRule {
  const conservation = CONSERVATION_METHODS.find(item => item.value === method)
  if (!conservation) throw new Error('Selecione um método de conservação válido.')
  if (method === 'Temperatura ambiente') return { prazo_horas: 720, source: 'operational', reference: 'Regra operacional Meet · temperatura ambiente · 30 dias' }
  const food = FOOD_CATEGORIES.find(item => item.value === category)
  const hours = savedHours ?? ('hours' in conservation ? conservation.hours : food?.hours)
  if (hours == null || !Number.isFinite(hours) || hours <= 0) throw new Error('Defina o prazo de validade deste produto no cadastro.')
  return { prazo_horas: hours, source: 'operational', reference: 'Regra operacional Meet · conservação de livre escolha' }
}

const AMBIENT_DRY_CATEGORIES = new Set(['farinhas_feculas', 'graos_massas_secas', 'temperos_especiarias_secos'])

export function getDefaultConservationMethod(category: string | null | undefined): string {
  if (category === 'prazo_personalizado') return 'Refrigerado até 4°C'
  if (category?.startsWith('ambiente_') || category === 'confeitaria_seca') return 'Temperatura ambiente'
  if (category === 'congelados_30_dias' && MAZA_FROZEN_ENABLED) return 'Congelado -18°C'
  if (category === 'shari' || AMBIENT_DRY_CATEGORIES.has(category ?? '')) return 'Temperatura ambiente'
  const food = FOOD_CATEGORIES.find(item => item.value === category)
  return food?.maxTemperature != null ? `Refrigerado até ${food.maxTemperature}°C` : ''
}

export function requiresManufacturerShelfLife(category: string | null | undefined, method?: string): boolean {
  if (category === 'bebidas' || category === 'prazo_personalizado' || category === 'confeitaria_seca') return false
  if (AMBIENT_DRY_CATEGORIES.has(category ?? '') && method === 'Temperatura ambiente') return false
  return FOOD_CATEGORIES.some(item => item.value === category && item.hours === null)
}

export function usesAmbientFallback(category: string | null | undefined, method: string): boolean {
  return !category?.trim() && method === 'Temperatura ambiente'
}

export function getShelfLifeRule(category: string | null | undefined, method: string, customHours?: number | null, manufacturerHours?: number | null): ShelfLifeRule {
  // Os rótulos antigos permanecem interpretáveis, sem ampliar seu limite térmico.
  const legacyMethods: Record<string, string> = {
    'Resfriado 0-5°C': 'Refrigerado até 5°C',
    'Refrigerado 5-10°C': 'Refrigerado 5-10°C',
  }
  const normalized = legacyMethods[method] ?? method
  if (usesAmbientFallback(category, normalized)) {
    const hours = 168
    const useCustom = typeof customHours === 'number' && Number.isFinite(customHours) && customHours > 0 && customHours < hours
    return { prazo_horas: useCustom ? customHours : hours, source: useCustom ? 'custom' : 'operational', reference: 'Regra operacional: sem categoria em temperatura ambiente · 168 horas' }
  }
  const food = FOOD_CATEGORIES.find(item => item.value === category)
  if (!food) throw new Error('Selecione a categoria sanitária do produto para calcular a validade.')
  if (food.value === 'prazo_personalizado' || food.value === 'confeitaria_seca') {
    if (food.value === 'confeitaria_seca' && normalized !== 'Temperatura ambiente') throw new Error('Confeitaria seca / suspiro exige conservação em temperatura ambiente.')
    if (!['Refrigerado até 2°C', 'Refrigerado até 4°C', 'Refrigerado até 5°C', 'Temperatura ambiente'].includes(normalized)) throw new Error('Selecione conservação resfriada ou temperatura ambiente.')
    const hours = customHours ?? manufacturerHours
    if (typeof hours !== 'number' || !Number.isFinite(hours) || hours <= 0) throw new Error('Defina o prazo de validade deste produto no cadastro.')
    return { prazo_horas: hours, source: 'custom', reference: 'Prazo definido pela administração para a conservação selecionada' }
  }
  if (food.value.startsWith('ambiente_')) {
    if (normalized !== 'Temperatura ambiente') throw new Error('Esta categoria exige conservação em temperatura ambiente.')
    const hours = food.hours!
    return { prazo_horas: customHours && customHours > 0 ? customHours : hours, source: 'operational', reference: 'Prazo em temperatura ambiente definido pela administração' }
  }
  if (food.value === 'bebidas') {
    if (!CONSERVATION_METHODS.some(item => item.value === normalized)) throw new Error('Selecione o método de conservação.')
    const hours = customHours ?? manufacturerHours
    if (typeof hours !== 'number' || !Number.isFinite(hours) || hours <= 0) throw new Error('Peça ao administrador para definir o prazo de validade da bebida em horas.')
    return { prazo_horas: hours, source: 'custom', reference: 'Prazo de bebidas definido pela administração' }
  }
  if (AMBIENT_DRY_CATEGORIES.has(food.value) && normalized === 'Temperatura ambiente') {
    // Padrão operacional solicitado pela administração; não é prazo da CVS.
    const limits = [720, customHours, manufacturerHours].filter((hours): hours is number => typeof hours === 'number' && Number.isFinite(hours) && hours > 0)
    const hours = Math.min(...limits)
    return { prazo_horas: hours, source: hours < 720 ? 'custom' : 'operational', reference: 'Padrão operacional: farinhas, grãos, massas e temperos secos em temperatura ambiente · 30 dias' }
  }
  if (food.value === 'congelados_30_dias') {
    if (!['Congelado -18°C', 'Congelado abaixo de -18°C'].includes(normalized)) throw new Error('Congelados (30 dias) exige conservação a -18 °C ou menos.')
    const reduced = typeof customHours === 'number' && Number.isFinite(customHours) && customHours > 0 && customHours < 720
    return { prazo_horas: reduced ? customHours : 720, source: 'operational', reference: 'Padrão operacional Maza · congelados · 30 dias' }
  }
  if (food.value === 'shari' || food.value === 'feitos_empanados') {
    if (!CONSERVATION_METHODS.some(item => item.value === normalized)) throw new Error('Selecione o método de conservação.')
    if (food.value === 'feitos_empanados' && normalized === 'Temperatura ambiente') throw new Error('Empanados exigem refrigeração ou congelamento.')
    if (normalized === 'Refrigerado até 5°C') throw new Error('Esta categoria exige refrigeração de no máximo 4 °C.')
    const hours = food.hours
    const reduced = typeof customHours === 'number' && Number.isFinite(customHours) && customHours > 0 && customHours < hours
    return { prazo_horas: reduced ? customHours : hours, source: 'operational', reference: 'Prazo operacional definido pela administração' }
  }
  if (food.hours === null) {
    if (!CONSERVATION_METHODS.some(item => item.value === normalized)) throw new Error('Selecione o método de conservação indicado pelo fabricante.')
    if (typeof manufacturerHours !== 'number' || !Number.isFinite(manufacturerHours) || manufacturerHours <= 0) throw new Error('Informe o prazo após abertura em horas, conforme o fabricante, para o método selecionado.')
    const useCustom = typeof customHours === 'number' && Number.isFinite(customHours) && customHours > 0 && customHours < manufacturerHours
    return { prazo_horas: useCustom ? customHours : manufacturerHours, source: useCustom ? 'custom' : 'manufacturer', reference: 'Prazo após abertura informado conforme o fabricante' }
  }
  if (normalized === 'Temperatura ambiente') throw new Error('Temperatura ambiente não possui prazo genérico. Escolha refrigeração ou congelamento; produtos estáveis exigem orientação específica do responsável técnico.')
  const conservation = CONSERVATION_METHODS.find(item => item.value === normalized)
  if (!conservation) throw new Error('Método sem prazo automático seguro. Selecione uma das faixas de temperatura disponíveis.')
  let hours: number
  if ('hours' in conservation) {
    const postCooking = ['proteina_animal_cozida', 'pescado_cozido', 'vegetal_cozido', 'arroz_massa_cereais', 'molho_caldo', 'fritura']
    if (postCooking.includes(food.value) && conservation.maxTemperature > -18) throw new Error('Alimentos pós-cocção devem ser congelados a -18 °C ou menos (RDC 216/2004, item 4.8.16). Selecione -18 °C ou abaixo de -18 °C.')
    hours = conservation.hours
  }
  else if ('maxTemperature' in conservation) {
    if (food.maxTemperature == null || conservation.maxTemperature > food.maxTemperature) throw new Error(`Esta categoria exige refrigeração de no máximo ${food.maxTemperature} °C. Selecione uma temperatura compatível.`)
    hours = food.hours
  } else throw new Error('Método sem regra de validade.')
  const useCustom = typeof customHours === 'number' && Number.isFinite(customHours) && customHours > 0 && customHours < hours
  return { prazo_horas: useCustom ? customHours : hours, source: useCustom ? 'custom' : 'cvs', reference: SHELF_LIFE_REFERENCE }
}

// O cadastro aprovado pelo admin é a fonte do prazo do produto. A regra genérica
// só fornece o padrão quando o produto não possui um prazo próprio.
export function getProductShelfLifeRule(category: string | null | undefined, method: string, savedHours?: number | null, fallbackHours?: number | null): ShelfLifeRule {
  if (category === 'congelados_30_dias') {
    const limits = [savedHours, fallbackHours].filter((hours): hours is number => hours != null && Number.isFinite(hours) && hours > 0)
    return getShelfLifeRule(category, method, limits.length ? Math.min(...limits) : null, savedHours)
  }
  const hours = savedHours ?? fallbackHours
  const base = getShelfLifeRule(category, method, hours, hours)
  if (category === 'shari' || hours == null) return base
  if (!Number.isFinite(hours) || hours <= 0) throw new Error('Prazo inválido no cadastro do produto.')
  return { prazo_horas: hours, source: 'custom', reference: 'Prazo definido pela administração no cadastro do produto' }
}

export function calculateExpiry(manipulation: string, hours: number, supplierExpiry?: string | null): string {
  // Datetimes sem offset vêm do formulário e representam America/Sao_Paulo.
  const withOffset = /(?:Z|[+-]\d{2}:\d{2})$/.test(manipulation) ? manipulation : `${manipulation}-03:00`
  const start = new Date(withOffset).getTime()
  if (!Number.isFinite(start) || !Number.isFinite(hours) || hours <= 0) throw new Error('Data de manipulação ou prazo inválido.')
  let end = start + hours * 3_600_000
  if (supplierExpiry) {
    const supplier = new Date(/^\d{4}-\d{2}-\d{2}$/.test(supplierExpiry) ? `${supplierExpiry}T23:59:59.999-03:00` : supplierExpiry).getTime()
    if (!Number.isFinite(supplier) || supplier <= start) throw new Error('A validade do fornecedor deve ser posterior à manipulação.')
    end = Math.min(end, supplier)
  }
  return new Date(end).toISOString()
}

export function expiryToLocalInput(iso: string): string {
  const date = new Date(new Date(iso).getTime() - 3 * 3_600_000)
  return date.toISOString().slice(0, 16)
}
