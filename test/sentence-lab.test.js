import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import test from 'node:test'
import { Rating, State } from 'ts-fsrs'
import { queueFor, scheduleReview, scheduler } from '../src/review.js'
import { deleteSentence, getRestoreSnapshot, loadSentences, mergeBackup, parseBackup, recordReview, restoreBackup, saveSentence } from '../src/storage.js'

const rawBackup = (sentences) => JSON.parse(JSON.stringify({
  format: 'sentence-lab-backup', version: 1, model: 'FSRS-7', sentences,
}))

test('FSRS review learns, graduates, and relearns only when due', async () => {
  const engine = await scheduler
  const now = new Date('2026-01-01T10:00:00Z')
  const fresh = { id: 'test', order: 0, card: engine.newCard({ cardId: 'test', now }) }
  assert.deepEqual(queueFor([fresh], 'due', now), [])
  const first = scheduleReview(engine, fresh, Rating.Good, now)
  assert.equal(first.card.scheduleStatus, 'learning')
  assert.equal(first.card.dueAt - now, 600_000)
  const learning = { ...fresh, card: first.card }
  assert.deepEqual(queueFor([learning], 'all', now), [])
  assert.throws(() => scheduleReview(engine, learning, Rating.Good, now), /没到/)
  assert.deepEqual(queueFor([learning, fresh], 'all', first.card.dueAt), [learning, fresh])
  const graduated = scheduleReview(engine, learning, Rating.Good, first.card.dueAt)
  assert.equal(graduated.card.scheduleStatus, 'review')
  const lapse = scheduleReview(engine, { ...fresh, card: graduated.card }, Rating.Again, graduated.card.dueAt)
  assert.equal(lapse.card.state, State.Relearning)
  assert.equal(lapse.card.scheduleStatus, 'learning')
  assert.equal(lapse.card.lapses, 1)
  assert.equal(lapse.card.dueAt - graduated.card.dueAt, 600_000)

  const history = [first.revlog, graduated.revlog, lapse.revlog]
  const restored = parseBackup(rawBackup([{
    ...fresh, zh: '中文', en: 'English.', topic: '主题', notes: '', card: lapse.card, history,
  }]))[0]
  assert.deepEqual(restored.card, lapse.card)
  assert.deepEqual(restored.history, history)
})

test('Built-in sentences seed once and reviews survive reload and backup restoration', async () => {
  const [firstLoad, secondLoad] = await Promise.all([loadSentences(), loadSentences()])
  assert.equal(firstLoad.length, 99)
  assert.equal(new Set(firstLoad.map((row) => row.topic)).size, 15)
  assert.deepEqual(firstLoad, secondLoad)

  const original = firstLoad[0]
  const attempts = await Promise.allSettled([
    recordReview(original, Rating.Again), recordReview(original, Rating.Again),
  ])
  assert.equal(attempts.filter((result) => result.status === 'fulfilled').length, 1)
  const studied = (await loadSentences())[0]
  assert.equal(studied.history.length, 1)
  assert.equal(studied.card.reps, 1)
  assert.ok(studied.card.dueAt instanceof Date)

  const snapshot = rawBackup(await loadSentences())
  const malformed = structuredClone(snapshot)
  malformed.sentences[0].card.dueAt = 'bad date'
  assert.throws(() => parseBackup(malformed), /日期/)
  await saveSentence({ ...studied, notes: '更新笔记' }, studied)
  const edited = (await loadSentences())[0]
  assert.equal(edited.history.length, 1)
  await saveSentence({ ...edited, en: 'Another sentence.' }, edited)
  const rewritten = (await loadSentences())[0]
  assert.equal(rewritten.card.scheduleStatus, 'new')
  assert.equal(rewritten.history.length, 0)
  await deleteSentence(rewritten)
  assert.equal((await loadSentences()).length, 98)
  await restoreBackup(parseBackup(snapshot))
  const restored = (await loadSentences())[0]
  assert.deepEqual(restored.card, studied.card)
  assert.deepEqual(restored.history, studied.history)
  assert.notEqual(restored.revision, studied.revision)
  await restoreBackup(parseBackup(rawBackup([])))
  assert.deepEqual(await loadSentences(), [])
})


test('merge keeps local cards and full restore retains the previous database', async () => {
  await saveSentence({ zh: 'Local example', en: 'Keep the local sentence.', topic: 'Backups', notes: 'local' })
  const original = await loadSentences()
  const current = original[0]
  const engine = await scheduler
  const added = { ...current, id: 'backup-new-test', zh: '只存在于备份的新句子。', en: 'This is a new line from the backup.',
    card: engine.newCard({ cardId: 'backup-new-test', now: new Date() }), history: [] }
  const conflicting = { ...current, notes: 'do not overwrite local notes' }
  const report = await mergeBackup([conflicting, added, { ...added, id: 'duplicate-different-id' }])
  assert.deepEqual(report, { added: 1, skipped: 2 })
  const merged = await loadSentences()
  assert.equal(merged.find(row => row.id === current.id).notes, current.notes)
  assert.equal(merged.length, original.length + 1)
  await restoreBackup(original)
  assert.equal((await getRestoreSnapshot()).rows.length, merged.length)
  assert.equal((await loadSentences()).length, original.length)
})
