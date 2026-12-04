import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import test from 'node:test'
import { seed } from '../src/seed.js'
import { extraSeed } from '../src/extra.js'
import { alternateSamples, assessTranslation, assessCloze } from '../src/translation.js'
import { loadSentences, parseBackup, recordReview, saveSentence } from '../src/storage.js'

const tech = seed.find(item => item.id === 'seed-2-3')
const paraphrase = 'A central force driving both industrial upgrading and high-quality economic development is technological innovation.'

test('all 61 original prompts have a working alternate in their own exam direction', () => {
  for (const row of [...seed, ...extraSeed]) {
    const exam = row.topic.startsWith('考研·') ? '考研' : '六级'
    const samples = alternateSamples(row, exam)
    assert.ok(samples.length > 0, row.id)
    for (const text of samples) assert.equal(assessTranslation(row, text, exam).state, 'equivalent', row.id)
    assert.equal(assessTranslation(row, exam === '考研' ? row.zh : row.en, exam).state, 'reference', row.id)
  }
})

test('technology prompt recognizes common paraphrases and helps with real learner errors', () => {
  assert.equal(assessTranslation(tech, 'Technological innovation is a key driver of industrial upgrading and high-quality economic growth.', '六级').state, 'equivalent')
  assert.equal(assessTranslation(tech, 'Technological innovation is a major impetus for industrial upgrading and high quality economic development.', '六级').state, 'equivalent')
  assert.equal(assessTranslation(tech, paraphrase, '六级').state, 'uncertain')
  assert.equal(assessTranslation(tech, 'Technological innovation is not a key driver of industrial upgrading and high-quality economic growth.', '六级').state, 'uncertain')
  assert.equal(assessTranslation(tech, 'Industrial upgrading is a key driver of technological innovation and high-quality economic growth.', '六级').state, 'uncertain')
  const feedback = assessTranslation(tech, 'Technological innovation is the essential power of promoting industry evolution and highly quality economic development.', '六级')
  assert.equal(feedback.state, 'check')
  assert.equal(feedback.tips.length, 2)
  assert.ok(feedback.unchecked.includes('推动产业升级'))
  assert.equal(assessTranslation(tech, 'Technological innovation is a key driver of industrial upgrading.', '六级').state, 'uncertain')
  assert.equal(assessTranslation(tech, '…', '六级').state, 'empty')
})

test('edited prompt never inherits old alternatives; transfer and cloze have bounded checks', () => {
  assert.deepEqual(alternateSamples({...tech, zh: '改变后的题意'}, '六级'), [])
  const transfer = { id: tech.id, zh: '教育是推动社会进步的重要动力。', en: 'Education is an important driving force behind social progress.' }
  assert.equal(assessTranslation(transfer, 'Education helps drive social progress.', '六级', { transfer: true }).state, 'equivalent')
  assert.deepEqual(assessTranslation(transfer, 'Education spurs progress.', '六级', { transfer: true }).unchecked, [])
  assert.equal(assessCloze('public transportation', 'public transit'), true)
  assert.equal(assessCloze('public transportation', 'public transit', false), false)
  assert.equal(assessCloze('increase', 'increased'), false)
})

test('remembered answers are per prompt, back up, and do not change existing scheduling', async () => {
  let row = (await loadSentences()).find(item => item.id === tech.id)
  const oldCard = row.card
  await saveSentence({ ...row, variants: paraphrase }, row)
  row = (await loadSentences()).find(item => item.id === tech.id)
  assert.deepEqual(row.card, oldCard)
  assert.equal(assessTranslation(row, paraphrase, '六级').state, 'equivalent')
  const next = 'Technological innovation strongly drives industrial upgrading and high-quality economic development.'
  await recordReview(row, 3, null, next)
  row = (await loadSentences()).find(item => item.id === tech.id)
  const snapshot = JSON.parse(JSON.stringify({ format: 'sentence-lab-backup', version: 2, model: 'FSRS-7', sentences: [row] }))
  const restored = parseBackup(snapshot)[0]
  assert.deepEqual(restored.variants, [paraphrase, next])
  assert.deepEqual(restored.card, row.card)
  delete snapshot.sentences[0].variants
  assert.deepEqual(parseBackup(snapshot)[0].card, row.card)
})


test('ignores cosmetic punctuation without mistaking a question for an assertion', () => {
  const row = { en: 'He will be back tomorrow.', zh: '他明天会回来。', topic: '日常' }
  assert.equal(assessTranslation(row, 'He will be back tomorrow', '六级').state, 'reference')
  assert.equal(assessTranslation(row, 'He will be back tomorrow?', '六级').state, 'uncertain')
  assert.equal(assessTranslation(row, '他明天会回来？', '考研').state, 'uncertain')
})
