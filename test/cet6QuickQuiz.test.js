import test from 'node:test'
import assert from 'node:assert/strict'
import { accepts, advanceQuiz, makeRound, questions } from '../src/cet6QuickQuiz.js'

test('232 distinct questions and balanced 10-item rounds', () => {
  assert.equal(new Set(questions.map(q => q.id)).size, 232)
  for (const [mode, expected] of Object.entries({mixed:[4,4,2], reading:[10,0,0], output:[0,7,3]})) {
    const a = makeRound(mode)
    const b = makeRound(mode, a.map(q => q.id))
    assert.deepEqual(['reading','writing','sentences'].map(k => a.filter(q => q.kind === k).length), expected)
    assert.equal(new Set(a.map(q => q.id)).size, 10)
    assert.ok(b.every(q => !a.some(prior => prior.id === q.id)))
    for (const q of a.filter(q => q.kind === 'reading')) {
      assert.equal(new Set(q.choices).size, 4)
      assert.ok(q.choices.includes(q.answers[0]))
    }
  }
})

test('grading accepts whitespace, case, punctuation and common alternatives without fuzzy false positives', () => {
  const q = questions.find(q => q.answers.includes('In my view'))
  assert.ok(accepts(q, ' In  My VIEW,  '))
  assert.ok(!accepts(q, 'In my views'))
  assert.ok(!accepts(q, 'In your view'))
})

test('missed items reappear after 3 queued items, count only first attempts, and cannot loop', () => {
  const queue = makeRound()
  const initial = { queue, completed: 0, correct: 0, errors: [] }
  let s = advanceQuiz(initial, 'wrong')
  assert.equal(s.queue[3].id, queue[0].id)
  assert.equal(s.completed, 1)
  for (let i = 0; i < 3; i++) s = advanceQuiz(s, 'correct')
  assert.ok(s.queue[0].retry)
  s = advanceQuiz(s, 'correct')
  assert.equal(s.errors[0].recovered, true)
  assert.equal(s.correct, 3)
  assert.equal(s.completed, 4)
  assert.equal(initial.queue.length, 10)
  const final = { ...s, queue: [queue[9]] }
  s = advanceQuiz(final, 'reveal')
  assert.ok(s.queue[0].retry)
  s = advanceQuiz(s, 'wrong')
  assert.equal(s.queue.length, 0)
  assert.equal(s.errors[1].recovered, false)
})

test('new reading contexts and writing collocations are unique with usable answers', () => {
  for (const kind of ['reading', 'writing', 'sentences']) {
    const subset = questions.filter(q => q.kind === kind)
    assert.equal(new Set(subset.map(q => q.prompt.trim().toLowerCase())).size, subset.length)
    assert.ok(subset.every(q => q.answers.length && q.answers.every(a => a.trim())))
  }
  assert.ok(accepts(questions.find(q => q.prompt === '减少碳排放'), 'CUT carbon emissions.'))
  for (let i = 0; i < 100; i++) {
    for (const q of makeRound('reading')) {
      assert.equal(new Set(q.choices).size, 4)
      assert.ok(q.choices.includes(q.answers[0]))
    }
  }
})
