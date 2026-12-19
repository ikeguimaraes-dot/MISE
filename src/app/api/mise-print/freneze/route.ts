import { PRODUCT_NAME_LIMIT, type PrintDates } from '@/lib/mise-print'
import { MisePrintError, misePrintContext, misePrintResponsaveis } from '@/lib/mise-print-server'
import { requestedLabelExpiry } from '@/lib/label-expiry'
import { validatePrintCart } from '@/lib/label-print-cart'
import { calculateExpiry, expiryToLocalInput, CONSERVATION_METHODS, FOOD_CATEGORIES, usesAmbientFallback } from '@/lib/shelf-life'
import { resolveShelfLifeRule, SelectedMethodRuleError } from '@/lib/shelf-life-server'

const UUID = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i

export async function POST(request: Request) {
  try {
    const context = await misePrintContext()
    const { db, unitId, employeeId } = context
    const preview = new URL(request.url).searchParams.get('preview') === '1'
    const body = await request.json().catch(() => null)
    const nome = typeof body?.nome === 'string' ? body.nome.trim().replace(/\s+/g, ' ') : ''
    const categoria = typeof body?.categoria === 'string' ? body.categoria : ''
    const metodo = body?.metodo
    const productId = body?.productId
    const manualDate = body?.validadeManual
    const admin = context.session.role === 'admin'
    if (manualDate != null && manualDate !== '') {
      if (!admin) throw new MisePrintError('Somente administradores podem alterar a data de validade.', 403)
      if (typeof manualDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(manualDate)) {
        throw new MisePrintError('Informe uma data de validade válida.', 422)
      }
    }
    if (productId != null && (typeof productId !== 'string' || !UUID.test(productId))) {
      throw new MisePrintError('Selecione novamente o produto no catálogo.', 422)
    }
    if (!nome || nome.length > PRODUCT_NAME_LIMIT ||
        !(FOOD_CATEGORIES.some(food => food.value === categoria) || usesAmbientFallback(categoria, metodo)) ||
        !CONSERVATION_METHODS.some(method => method.value === metodo)) {
      throw new MisePrintError('Confira o nome, a categoria e a conservação do produto.', 422)
    }

    const respond = (data: PrintDates & {
      id?: string
      responsavel?: string
      marca?: string | null
      lote?: string | null
      sif?: string | null
      selo?: string | null
    }) => Response.json(data)
    const responsavelId = body?.responsavelId
    const id = body?.id
    let responsavel
    if (!preview) {
      if (typeof responsavelId !== 'string' || !UUID.test(responsavelId) || typeof id !== 'string' || !UUID.test(id)) {
        throw new MisePrintError('Selecione um responsável antes de imprimir.', 422)
      }
      try { validatePrintCart([{ id, quantidade: body?.quantidade ?? 1 }]) }
      catch (error) { throw new MisePrintError((error as Error).message, 422) }
      const previous = await db.schema('mise').from('labels')
        .select('id, employee_id, unit_id, responsavel_id, responsavel_nome, ingredient_id, nome, metodo_conservacao, data_manipulacao, validade, validade_original, validade_alterada_em, marca, lote, sif, selo')
        .eq('id', id).maybeSingle()
      if (previous.error) throw new MisePrintError('Não foi possível conferir a etiqueta. Tente novamente.', 503)
      if (previous.data) {
        const label = previous.data
        if (label.employee_id !== employeeId || label.unit_id !== unitId ||
            label.responsavel_id !== responsavelId || label.nome !== nome || label.metodo_conservacao !== metodo ||
            (productId != null && label.ingredient_id !== productId) ||
            (manualDate ? expiryToLocalInput(label.validade).slice(0, 10) !== manualDate : label.validade_alterada_em != null)) {
          throw new MisePrintError('Confirme os dados da etiqueta novamente.', 409)
        }
        return respond({ id, responsavel: label.responsavel_nome, dataManipulacao: label.data_manipulacao, validade: label.validade, validadePadrao: label.validade_alterada_em ? label.validade_original : label.validade,
          marca: label.marca, lote: label.lote, sif: label.sif, selo: label.selo })
      }
      const people = await misePrintResponsaveis(context, responsavelId)
      responsavel = people[0]
      if (!responsavel) throw new MisePrintError('Selecione um responsável ativo da Frêneze.', 422)
    }

    // The existing label workflow applies registered category and product-specific shelf-life caps.
    const matchName = nome.replace(/[\\%_]/g, '\\$&')
    const query = db.from('ingredients').select('id, nome, marca, lote, sif, categoria_anvisa, metodo_conservacao, prazo_validade_horas').eq('ativo', true)
    const products = await (productId ? query.eq('id', productId) : query.ilike('nome', matchName).limit(2))
    if (products.error) throw new MisePrintError('Não foi possível consultar o produto. Tente novamente.', 503)
    if (products.data.length > 1) {
      throw new MisePrintError('Há mais de um produto com esse nome. Selecione o produto na lista.', 422)
    }
    const product = products.data[0]
    if (productId && (!product || product.nome.trim().replace(/\s+/g, ' ') !== nome)) {
      throw new MisePrintError('O cadastro do produto mudou. Atualize a tela e selecione o produto novamente.', 422)
    }
    if (product?.categoria_anvisa && product.categoria_anvisa !== categoria) {
      const label = FOOD_CATEGORIES.find(food => food.value === product.categoria_anvisa)?.label
      throw new MisePrintError(label ? `A categoria cadastrada para esse produto é “${label}”.` : 'Confira a categoria cadastrada para esse produto no MISE.', 422)
    }
    const dataManipulacao = new Date().toISOString()
    let validade: string
    let validadePadrao: string | null = null
    try {
      let defaultHours = 0
      try {
        const rule = await resolveShelfLifeRule({ method: metodo, category: categoria, ingredientId: product?.id, productSettings: product, useSelectedMethod: true })
        defaultHours = rule.prazo_horas
        validadePadrao = calculateExpiry(dataManipulacao, defaultHours)
      } catch (error) {
        if (!(error instanceof SelectedMethodRuleError)) throw error
        if (!manualDate) {
          throw new Error(admin ? 'Esse método não tem uma validade padrão para o produto. Informe a data de validade.' : error.message)
        }
      }
      const referenceLocal = expiryToLocalInput(validadePadrao ?? dataManipulacao)
      if (manualDate && (!validadePadrao || manualDate !== referenceLocal.slice(0, 10))) {
        validade = requestedLabelExpiry({ manipulation: dataManipulacao, baseHours: defaultHours, manualExpiry: `${manualDate}${referenceLocal.slice(10)}`, admin })
        if (expiryToLocalInput(validade).slice(0, 10) !== manualDate) throw new Error('Informe uma data de validade válida.')
      } else {
        if (!validadePadrao) throw new Error('Informe uma data de validade.')
        validade = validadePadrao
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Não foi possível calcular a validade.'
      throw new MisePrintError(message.startsWith('Informe o prazo após abertura')
        ? 'Esse produto exige o prazo do fabricante. Emita a etiqueta no MISE completo.'
        : message, 422)
    }

    const metadata = { marca: product?.marca ?? null, lote: product?.lote ?? null, sif: product?.sif ?? null, selo: product?.sif ? 'SIF' : null }
    if (!responsavel) return respond({ dataManipulacao, validade, validadePadrao, ...metadata })

    const { error } = await db.schema('mise').from('labels').insert({
      id, unit_id: unitId, employee_id: employeeId, responsavel_id: responsavel.id,
      responsavel_nome: responsavel.nome, ingredient_id: product?.id ?? null, tipo: 'ingrediente',
      nome, metodo_conservacao: metodo, data_manipulacao: dataManipulacao, validade, status: 'ativa', ...metadata,
      ...(validade !== validadePadrao ? { validade_original: validadePadrao, validade_alterada_por: employeeId, validade_alterada_em: dataManipulacao } : {}),
    })
    if (error) throw new MisePrintError('Não foi possível confirmar o registro da etiqueta. Tente novamente.', 503)
    return respond({ id, responsavel: responsavel.nome, dataManipulacao, validade, validadePadrao, ...metadata })
  } catch (error) {
    const known = error instanceof MisePrintError
    return Response.json(
      { error: known ? error.message : 'Não foi possível preparar a etiqueta. Tente novamente.' },
      { status: known ? error.status : 500 },
    )
  }
}
