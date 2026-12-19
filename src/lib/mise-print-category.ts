import { FOOD_CATEGORIES } from './shelf-life'
import type { PrintProduct } from './mise-print'

type FoodCategory = (typeof FOOD_CATEGORIES)[number]['value']

function catalogKey(name: string): string {
  const normalized = name
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()
    .replace(/\s*[-–]\s*(?:kg|g|gr|mg|l|lt|ml|un|und|pc|pct|cx)\.?$/, '')
    .replace(/\s+\d+(?:[,.]\d+)?\s*(?:kg|g|gr|mg|l|lt|ml)\.?$/, '')
    .replace(/\s+(?:kg|g|gr|mg|l|lt|ml|un|und|pc|pct|cx)\.?$/, '')
    .replace(/[.-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  // O prefixo diferencia ingredientes de preparações com o mesmo nome.
  return normalized.startsWith('prod ')
    ? normalized.replace(/\s+(?:frnz|frzn|mdna|meet|cp|confeitaria)$/, '')
    : normalized
}

const FRESH_FISH = '(?:salmao|atum|tilapia|robalo|pescada|camarao|polvo|lula|merluza|pescado|peixe|linguado|sardinha|lagosta|vieira|mexilhao)'
const FISH = `(?:${FRESH_FISH}|bacalhau)`
const MEAT = [
  'frango(?: inteiro)?', 'peru', 'leitao', 'carne (?:bovina|suina|de porco|de pato|de cordeiro)',
  '(?:file(?: de peito)?|peito|coxa(?: e sobrecoxa)?|sobrecoxa|asa|coracao|moela|pe|sassami) (?:de )?frango',
  '(?:peito|magret) de pato', 'file mignon', 'costela(?: bovina| suina)?', 'contra file', 'contrafile',
  'picanha', 'alcatra', 'maminha', 'fraldinha', 'patinho', 'acem', 'coxao (?:mole|duro)',
  'bife(?: bovino| de chorizo)?', 'ojo de bife(?: bovino)?', 'chorizo', 'denver', 'raquete red',
  'barriga de porco', 'joelho de porco', 'lombo suino', 'pernil suino',
].join('|')
const VEGETABLE = [
  'alface', 'rucula', 'agriao', 'tomate', 'cenoura', 'pepino', 'brocolis', 'couve(?: manteiga| flor)?',
  'abobrinha', 'abobora', 'berinjela', 'beterraba', 'batata(?: doce| asterix| bolinha| inglesa)?',
  'mandioca', 'mandioquinha', 'cebola', 'alho', 'pimentao', 'espinafre', 'aspargo',
  'cogumelo(?: paris| shimeji| shitake)?', 'shitake',
].join('|')
const FRUIT = 'maca|banana|mamao|morango|manga|abacaxi|melancia|melao|uva|pera|laranja|limao|abacate|acerola|caju|cupuacu|framboesa|amora|mirtilo|kiwi|goiaba|maracuja|frutas vermelhas'
const COOKED = '(?:cozid[ao]|assad[ao]|grelhad[ao]|refogad[ao]|desfiad[ao]|brasead[ao]|selad[ao]|sous vide)'
const RAW = '(?:cru[ao]|fresc[ao]|congelad[ao])'
const FISH_CUT = '(?:(?:file|lombo|postas?|aparas) (?:de )?)?'

const rules: readonly [FoodCategory, RegExp][] = [
  ['shari', /^(?:shari|arroz de sushi preparado)$/],
  ['pescado_cru', new RegExp(`^${FISH_CUT}${FRESH_FISH}(?: ${RAW})?$`)],
  ['pescado_cru', new RegExp(`^(?:${FISH_CUT}bacalhau (?:cru|fresco)|(?:tartar|tartare|carpaccio) de ${FISH}|${FRESH_FISH} (?:file|lombo|postas?|inteiro)(?: ${RAW})?)$`)],
  ['pescado_cozido', new RegExp(`^${FISH_CUT}${FISH} (?:${COOKED}|frit[ao])(?: laminad[ao]| fatiad[ao]| desfiad[ao])?$`)],
  ['pescado_cozido', /^(?:cald[ao] de (?:lagosta|camarao|peixe|pescado)|bisque(?: de (?:camarao|lagosta))?)$/],
  // O corte simples entra como cru. Nomes com preparo explícito entram nas regras próprias.
  ['proteina_animal_crua', new RegExp(`^(?:${MEAT})(?: ${RAW})?$`)],
  ['proteina_animal_cozida', new RegExp(`^(?:${MEAT}|carne moida|carne de bovino)(?: temperad[ao] e)? ${COOKED}(?: (?:e )?(?:fatiad[ao]|laminad[ao]|desfiad[ao]|cozid[ao]))?$`)],
  ['proteina_animal_cozida', /^(?:(?:berkshire )?ragu (?:suino|bovino|de cordeiro|de carne)|bife acebolado|strogonoff de (?:frango|carne))$/],
  ['carne_preparada_crua', new RegExp(`^(?:${MEAT}) (?:temperad[ao]|empanad[ao]|moid[ao])(?: ${RAW})?$`)],
  ['carne_preparada_crua', new RegExp(`^(?:carne moida|hamburguer(?: bovino| de frango)?|kafta(?: de cordeiro)?|espetinho de (?:frango|carne)|bife role)(?: ${RAW})?$`)],
  ['carne_preparada_crua', /^linguica(?: (?:fresca|artesanal|apimentada|cachaca|chimichurri|marguerita|merguez|oriental|sertao|tex mex|de alho|toscana|de frango|suina|crua|congelada))?$/],
  ['frios_embutidos', /^(?:presunto(?: cru| cozido| de parma)?|salame(?: italiano)?|mortadela|peito de peru defumad[ao]|guanciale(?: suino)? fatiado|morcilla cozida|nduja)(?: (?:de parma|jamom|defumad[ao]|fatiad[ao]|inteiro))*$/],
  ['feitos_empanados', /^(?:empanad[ao] (?:de )?(?:legumes|queijo|frango|carne)|queijo gouda palito empanado|suppli empanado|crocc?hetta empanada)(?: cru[ao]| congelad[ao])?$/],
  ['maionese', /^maionese(?: (?:base|caseira|temperada|kewpie|spice|sriracha|trufada|tonkatsu|de alho))?$/],
  // Molhos sem indicação de preparo podem conter pescado, ovos ou maionese.
  ['molho_caldo', /^(?:molho (?:de tomate(?: cozido)?|demi glace|sugo|pomodoro)|(?:caldo|fundo) de (?:legumes|carne|frango|galinha)|molho de (?:laranja|ervas|mostarda|goiabada) cozido)$/],
  ['arroz_massa_cereais', /^(?:arroz(?: branco| integral| arboreo)? cozido|arroz (?:biro biro|osvaldo aranha|caldoso de costela)|prod (?:gohan|arroz(?: branco| integral| arboreo)?|feijao(?: preto| carioca)?)|(?:macarrao|feijao(?: preto| carioca)?|quinoa|espaguete|penne|fetuccine) cozido|massa cozida|(?:creme de )?polenta(?: cozida)?|risoto(?: pronto| de (?:cogumelos|legumes))?)$/],
  ['vegetal_cru', new RegExp(`^(?:(?:${VEGETABLE}|${FRUIT})(?: in natura| ${RAW}| higienizad[ao]| fracionad[ao]| fatiad[ao]| descascad[ao])?|(?:(?:caju|cupuacu) polpa|polpa de (?:${FRUIT})) congelad[ao]s?|prod polpa de (?:${FRUIT})|mix de limoes)$`)],
  ['vegetal_cozido', new RegExp(`^(?:(?:${VEGETABLE}) ${COOKED}|pure de (?:batata|mandioca|mandioquinha|abobora))$`)],
  ['fritura', /^(?:(?:alho|frango(?: empanado)?|dadinho de tapioca) frito|batata (?:frita|chips|palha)(?: tradicional)?|batata(?: doce)? pre frita(?: \d+mm)? congelada|torresmo(?: redondo em fatias)?|onion rings pronto)$/],
  ['laticinios', /^(?:pure de (?:batata|mandioquinha) com (?:leite|creme de leite)|creme de queijo(?: pronto)?|molho (?:bechamel|branco) cozido)$/],
  ['sobremesa', /^(?:(?:sorvete|gelato|sorbet|mousse|mouse|ganache|pudim|gelatina(?: acida explosiva)?|bolo|creme) de (?:baunilha|canela|catupiry|cenoura|chocolate(?: branco)?|coco|creme|doce de leite|framboesa|laranja|limao|manga|melancia|menta|milho|morango|nata|pistache)(?: zero)?|bolo de polenta|brownie(?: de chocolate)?)(?: confeitaria| pascoa)?$/],
  ['confeitaria_seca', /^(?:suspiro(?: seco)?|(?:crumble|tuile) de (?:chocolate|acucar|amendoa)s?)(?: confeitaria| pascoa)?$/],
  ['ovos', /^ovos?(?: de galinha| caipiras?| brancos?| vermelhos?| de codorna)?$/],
  ['farinhas_feculas', /^(?:farinha de (?:trigo|mandioca|milho|amendoa|arroz|rosca|tapioca|aveia)|fecula de (?:mandioca|batata)|amido de milho|polvilho (?:doce|azedo))(?: integral| (?:crua )?fina| grossa| biju| premium| tipo 00)?$/],
  ['graos_massas_secas', /^(?:arroz(?: branco| integral| arboreo)?(?: cru| tp1| grao curto)|arroz tipo arboreo|feijao(?: preto| carioca)(?: cru)?|(?:quinoa|lentilha|grao de bico|ervilha|milho) sec[ao]|aveia em flocos|massa seca(?: [a-z]+(?: [a-z]+){0,4})?)$/],
  ['acucares_adocantes', /^(?:acucar(?: cristal| refinado| mascavo| demerara| confeiteiro| invertido)?|adocante(?: liquido| em po)?|eritritol|xilitol|dextrose)$/],
  ['oleaginosas_sementes', /^(?:amendoas?|castanhas?(?: de caju| do para)?|nozes|pistache|avelas?|amendoim|sementes? de (?:girassol|abobora|gergelim)|gergelim)(?: cru[ao]s?| torrad[ao]s?| sem casca| torradas laminadas)?$/],
  ['temperos_especiarias_secos', /^(?:(?:tempero )?paprica(?: doce| picante| defumada)?(?: em po)?|(?:canela|curcuma|acafrao|cominho|gengibre|alho|cebola) em po|(?:oregano|tomilho|alecrim|manjericao) seco|pimenta do reino(?: moida| em graos)?|noz moscada(?: moida)?|folha de louro seca)$/],
  ['oleos_gorduras', /^(?:azeite(?: de oliva| defumado| verde| trufado| extra virgem(?: cozinha| finalizacao| salao)?)?|oleo de (?:soja|girassol|canola)|manteiga de cacau|manteiga(?: bloco)?(?: com sal| sem sal))$/],
  ['chocolates_cacau', /^(?:cacau em po|chocolate em po(?: \d{2}% cacau)?|chocolate (?:em barra|barra|gotas)(?: branco| amargo| meio amargo| ao leite)?(?: \d{2}%)?)$/],
  ['bebidas', /^(?:agua mineral(?: com gas| sem gas)?|vinho (?:tinto|branco|rose)|cerveja(?: ipa| lager| pilsen)?|refrigerante(?: de (?:cola|guarana|laranja|limao))?|cha pronto|cafe espresso)$/],
]

function supported(category: string): category is FoodCategory {
  return FOOD_CATEGORIES.some(food => food.value === category)
}

export function categoryForPrintProduct(product: PrintProduct, catalog: readonly PrintProduct[]): FoodCategory | '' {
  if (product.categoria_anvisa) return supported(product.categoria_anvisa) ? product.categoria_anvisa : ''

  const key = catalogKey(product.nome)
  const known = new Set<string>()
  for (const item of catalog) {
    if (item.categoria_anvisa && catalogKey(item.nome) === key) known.add(item.categoria_anvisa)
  }
  if (known.size) {
    const [category] = known
    return known.size === 1 && supported(category) ? category : ''
  }

  const name = key.replace(/^prod\s+/, '')
  const matches = new Set(rules.filter(([, pattern]) => pattern.test(name) || (name !== key && pattern.test(key)))
    .map(([category]) => category))
  return matches.size === 1 ? [...matches][0] : ''
}
