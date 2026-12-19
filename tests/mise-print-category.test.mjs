import assert from 'node:assert/strict'
import test from 'node:test'
import { loadTs } from './helpers/load-ts.mjs'

const rules = loadTs('src/lib/shelf-life.ts')
const { categoryForPrintProduct } = loadTs('src/lib/mise-print-category.ts', { './shelf-life': rules })
const product = (nome, categoria_anvisa = null) => ({ nome, categoria_anvisa })

test('usa a categoria cadastrada mesmo quando o nome sugere outra', () => {
  assert.equal(categoryForPrintProduct(product('Ovos caipira', 'proteina_animal_crua'), []), 'proteina_animal_crua')
  assert.equal(categoryForPrintProduct(product('Produto com cadastro anterior', 'categoria_antiga'), []), '')
})

test('reaproveita a classificação de nomes equivalentes no catálogo, sem misturar produto preparado e ingrediente', () => {
  const products = [
    product('ARROZ BRANCO - KG', 'graos_massas_secas'),
    product('PROD. ARROZ BRANCO - KG', 'arroz_massa_cereais'),
  ]
  assert.equal(categoryForPrintProduct(product('Prod. Arroz branco FRNZ - kg'), products), 'arroz_massa_cereais')
  assert.equal(categoryForPrintProduct(product('Arroz branco'), products), 'graos_massas_secas')
  assert.equal(categoryForPrintProduct(product('Prod. Arroz branco FRNZ - kg'), products.slice(0, 1)), 'arroz_massa_cereais')
  assert.equal(categoryForPrintProduct(product('Caldo de legumes'), [
    product('Caldo de legumes - KG', 'molho_caldo'), product('Caldo de legumes - LT', 'vegetal_cozido'),
  ]), '')
})

test('classifica cortes de carnes e pescados e diferencia o preparo informado', () => {
  for (const [name, category] of [
    ['Peito de frango', 'proteina_animal_crua'],
    ['PROD. PEITO DE FRANGO FRNZ - KG', 'proteina_animal_crua'],
    ['Filé de peito de frango congelado 500 g', 'proteina_animal_crua'],
    ['Peito de frango cozido e desfiado', 'proteina_animal_cozida'],
    ['Peito de frango temperado', 'carne_preparada_crua'],
    ['Frango temperado e assado', 'proteina_animal_cozida'],
    ['Frango empanado frito', 'fritura'],
    ['Chorizo 300GR - KG', 'proteina_animal_crua'],
    ['PROD. CHORIZO SOUS VIDE MDNA - KG', 'proteina_animal_cozida'],
    ['Salmão', 'pescado_cru'],
    ['Camarão frito', 'pescado_cozido'],
    ['Salmão grelhado', 'pescado_cozido'],
    ['Carne moída', 'carne_preparada_crua'],
    ['Carne moída refogada', 'proteina_animal_cozida'],
  ]) assert.equal(categoryForPrintProduct(product(name), []), category, name)
})

test('sugere categorias para frutas, vegetais, preparações, ingredientes secos e bebidas', () => {
  for (const [name, category] of [
    ['  PROD. CALDO DE LEGUMES FRNZ - KG ', 'molho_caldo'],
    ['Maçã higienizada', 'vegetal_cru'],
    ['Frango assado', 'proteina_animal_cozida'],
    ['Pescada cozida', 'pescado_cozido'],
    ['Tartare de salmão', 'pescado_cru'],
    ['PROD. MAIONESE BASE FRNZ - KG', 'maionese'],
    ['Farinha de amêndoa - KG', 'farinhas_feculas'],
    ['PROD. GOHAN FRNZ - KG', 'arroz_massa_cereais'],
    ['PROD. ARROZ BIRO BIRO FRNZ - KG', 'arroz_massa_cereais'],
    ['CAJU POLPA CONGELADO - KG', 'vegetal_cru'],
    ['PROD. SORBET DE MANGA CONFEITARIA - KG', 'sobremesa'],
    ['PROD. CREME DE POLENTA MDNA - KG', 'arroz_massa_cereais'],
    ['Açúcar mascavo', 'acucares_adocantes'],
    ['Azeite defumado', 'oleos_gorduras'],
    ['Ovos de codorna', 'ovos'],
    ['Empanada de queijo', 'feitos_empanados'],
    ['Páprica defumada', 'temperos_especiarias_secos'],
    ['Amêndoa torrada', 'oleaginosas_sementes'],
    ['Vinho tinto', 'bebidas'],
  ]) assert.equal(categoryForPrintProduct(product(name), []), category, name)
})

test('deixa o campo em branco para nomes ambíguos ou preparações sem estado identificável', () => {
  for (const name of [
    'Bacalhau lombo', 'Arroz', 'Gohan', 'Batata rústica congelada',
    'Farinha spicy', 'Molho de salmão com maionese', 'Maionese de atum', 'Croqueta de salmão empanada', 'Especial da casa',
  ]) assert.equal(categoryForPrintProduct(product(name), []), '', name)
})
