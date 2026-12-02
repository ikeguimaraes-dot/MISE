import test from 'node:test'
import assert from 'node:assert/strict'
import { loadTs } from './helpers/load-ts.mjs'

const { groupFolder, parseGroupFolder } = loadTs('src/lib/group-folders.ts')
const group = (id, name, parent_id = null) => ({ id, name, parent_id })

test('separa unidades sem perder ou duplicar grupos sem identificação', () => {
  const groups = [group('1', 'Câmara Fria - Maza'), group('2', 'SECOS COZINHA IKY'), group('3', 'EXPEDIÇÃO'), group('4', 'Secos', '1'), group('5', 'Subgrupo Iky', '1')]
  assert.deepEqual(groups.map(item => groupFolder(item, groups)), ['maza', 'iky', 'outros', 'maza', 'iky'])
  assert.equal(groupFolder(group('6', 'Sukiyaki'), groups), 'outros')
})

test('resolve herança e referências quebradas ou circulares sem travar', () => {
  const groups = [group('1', 'Grupo', '2'), group('2', 'Outro', '1'), group('3', 'Órfão', 'ausente')]
  assert.deepEqual(groups.map(item => groupFolder(item, groups)), ['outros', 'outros', 'outros'])
  assert.equal(parseGroupFolder('iky'), 'iky')
  assert.equal(parseGroupFolder(['maza']), undefined)
  assert.equal(parseGroupFolder('invalida'), undefined)
})
