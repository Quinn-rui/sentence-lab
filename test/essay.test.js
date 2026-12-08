import 'fake-indexeddb/auto'
import test from 'node:test'
import assert from 'node:assert/strict'
import { openDB } from 'idb'
import { Rating } from 'ts-fsrs'
import { essaySeed, essayTopic } from '../src/essay.js'
import { notePairs, clozeFor } from '../src/learning.js'
import { loadSentences, recordReview, deleteSentence } from '../src/storage.js'

test('writing prompts have stable unique IDs and a usable phrase for learning', () => {
  assert.equal(essaySeed.length, 38)
  for (const key of ['id', 'en', 'zh']) assert.equal(new Set(essaySeed.map(row => row[key])).size, essaySeed.length)
  for (const row of essaySeed) {
    assert.equal(row.topic, essayTopic)
    assert.equal(notePairs(row).length, 1, row.id)
    assert.ok(clozeFor(row).hint, row.id)
    assert.doesNotMatch(row.en, /\[|…/)
  }
})

test('the writing set upgrades an existing database without changing reviews or re-adding deleted cards', async () => {
  const db = await openDB('sentence-lab-2', 1, {
    upgrade(db) {
      db.createObjectStore('sentences', { keyPath: 'id' })
      db.createObjectStore('meta')
    },
  })
  const initial = await loadSentences()
  await recordReview(initial[0], Rating.Good)
  const tx = db.transaction(['sentences', 'meta'], 'readwrite')
  await Promise.all(essaySeed.map(row => tx.objectStore('sentences').delete(row.id)))
  await tx.objectStore('meta').delete('cet6-writing-v1')
  await tx.done
  const before = await db.getAll('sentences')
  const [one, two] = await Promise.all([loadSentences(), loadSentences()])
  assert.equal(one.filter(row => row.topic === essayTopic).length, 38)
  assert.deepEqual(one, two)
  assert.deepEqual(one.filter(row => row.topic !== essayTopic).sort((a,b) => a.id.localeCompare(b.id)), before.sort((a,b) => a.id.localeCompare(b.id)))
  await deleteSentence(one.find(row => row.topic === essayTopic))
  assert.equal((await loadSentences()).filter(row => row.topic === essayTopic).length, 37)
  db.close()
})
