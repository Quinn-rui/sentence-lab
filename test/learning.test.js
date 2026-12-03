import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import test from 'node:test'
import { extraSeed } from '../src/extra.js'
import { seed } from '../src/seed.js'
import { choicesFor, clozeFor, correctParts, mixedParts, nextStage, repairFor, rotation, sentenceParts, transferFor } from '../src/learning.js'
import { loadSentences, parseBackup, recordMistake, recordReview, restoreBackup } from '../src/storage.js'

test('round robin, branching, and support on error', () => {
  const a = { id: 'a', stage: 0 }
  const b = { id: 'b', stage: 0 }
  assert.deepEqual(rotation([a, b], a, 1), [b, { ...a, stage: 1 }])
  assert.deepEqual(rotation([a, b], a, 6), [b])
  assert.equal(nextStage(1, false, true), 3)
  assert.equal(nextStage(3, true, false), 5)
  assert.equal(repairFor(4, true, true), 3)
  assert.equal(repairFor(5, true, true), 4)
})

test('full seed has a recoverable answer and valid shuffled chunks', () => {
  const all = [...seed, ...extraSeed]
  for (const row of all) {
    const { prefix, answer, suffix } = clozeFor(row)
    assert.ok(answer)
    assert.equal(prefix + answer + suffix, row.en)
    const chunks = sentenceParts(row.en)
    const indices = mixedParts(chunks, () => 0.3)
    assert.ok(correctParts(chunks, chunks.map((_, i) => i)))
    assert.equal(indices.length, new Set(indices).size)
    if (new Set(chunks).size > 1) assert.ok(!correctParts(chunks, indices))
    const quiz = choicesFor(row, all)
    assert.ok(quiz?.options.includes(quiz.target.zh))
  }
  assert.match(transferFor(all.find(row => row.id === 'seed-2-3')).en, /social progress/)
})

test('legacy v1 backup, mistakes, v2 backup round trip and FSRS isolation', async () => {
  const snapshot = (version, sentences) => JSON.parse(JSON.stringify({
    format: 'sentence-lab-backup', version, model: 'FSRS-7', sentences,
  }))
  let [a, b] = await loadSentences()
  await recordReview(b, 3)
  ;[a, b] = await loadSentences()
  await restoreBackup(parseBackup(snapshot(1, [a, b])))
  let [row, reviewed] = await loadSentences()
  assert.deepEqual(reviewed.card, b.card)
  assert.deepEqual(reviewed.history, b.history)
  await recordMistake(row, 'new energy', 'spelling')
  ;[row] = await loadSentences()
  assert.deepEqual(row.card, a.card)
  assert.deepEqual(row.history, [])
  assert.deepEqual(row.mistakes[0], { phrase: 'new energy', kind: 'spelling', misses: 1, pending: true })
  const restored = parseBackup(snapshot(2, [row, reviewed]))
  assert.deepEqual(restored[0].mistakes, row.mistakes)
  await recordMistake(row, 'new energy', 'spelling', true)
  ;[row] = await loadSentences()
  assert.equal(row.mistakes[0].pending, false)
  assert.equal(row.mistakes[0].misses, 1)
  await recordReview(row, 3)
  ;[row] = await loadSentences()
  assert.equal(row.history.length, 1)
  assert.equal(row.card.scheduleStatus, 'learning')
})
