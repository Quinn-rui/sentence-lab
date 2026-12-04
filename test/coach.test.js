import test from 'node:test'
import assert from 'node:assert/strict'
import { createWorker } from '../grader/worker.js'
import { requestCoach } from '../src/coach-api.js'
import { coachInput } from '../src/coach-contract.js'

const origin = 'https://quinn-rui.github.io'
const config = { endpoint: 'https://grader.example.workers.dev/grade', token: 'fixture-local-token-012345678901' }
const base = { exam: '六级', mode: 'sentence' }
const prompt = '近年来，储能技术在制造业得到了广泛应用。'
const draft = 'In recent years, energy storage technology has been widely used in manufacturing.'
const sentence = { verdict: 'correct', feedback: 'widely used 与原意一致。', points: [], suggestion: '', focus: 'has been widely used in', variant: '近年来，数字技术在农业中得到了广泛应用。' }
function fixture(output, quotaStatus = 204) {
  const calls = [], quotaKeys = []
  const env = { APP_ORIGIN: origin, GRADER_TOKEN: config.token, DEEPSEEK_API_KEY: 'sk-test-only-012345678',
    GRADER_QUOTA: { idFromName: name => { quotaKeys.push(name); return name }, get: () => ({
      fetch: async () => new Response(null, { status: quotaStatus }),
    }) } }
  const worker = createWorker(async (_, opts) => {
    calls.push(JSON.parse(opts.body))
    return Response.json({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(output) } }] })
  })
  const request = (url, opts) => worker.fetch(new Request(url, { ...opts, headers: { ...opts.headers, Origin: origin } }), env)
  return { calls, quotaKeys, request }
}
test('coach generates one topic/structure-based prompt without leaking history or reference', async () => {
  const { request, calls, quotaKeys } = fixture({ prompt, focus: 'has been widely used in', reference: 'hidden' })
  const payload = { ...base, action: 'generate', topic: '绿色能源', focus: 'has been widely used in' }
  const out = await requestCoach(config, { ...payload, history: ['private'] }, null, request)
  assert.deepEqual(out, { prompt, focus: payload.focus })
  assert.equal(calls[0].model, 'deepseek-flash')
  assert.deepEqual(calls[0].thinking, { type: 'disabled' })
  assert.deepEqual(JSON.parse(calls[0].messages[1].content), { ...payload, recent: [] })
  assert.deepEqual(quotaKeys, ['grading'])
})
test('one single-sentence submission returns immediate feedback and a fresh transfer prompt', async () => {
  const payload = { ...base, action: 'grade', prompt, draft }
  const good = fixture(sentence)
  assert.deepEqual(await requestCoach(config, payload, null, good.request), sentence)
  assert.equal(good.calls.length, 1)
  assert.match(good.calls[0].messages[0].content, /Accept synonyms/)
  await assert.rejects(requestCoach(config, payload, null, fixture({ ...sentence, variant: prompt.replace('。', '!') }).request), /结果不完整/)
})
test('full writing and full translation grade separately without an official score or unsolicited next call', async () => {
  const output = { verdict: 'revise', feedback: '第二段要补论证。', points: ['举一个校园例子。'], suggestion: '' }
  for (const mode of ['essay', 'passage']) {
    const { request, calls } = fixture(output)
    assert.deepEqual(await requestCoach(config, { ...base, mode, action: 'grade', prompt, draft }, null, request), output)
    assert.equal(calls.length, 1)
    assert.match(calls[0].messages[0].content, mode === 'essay' ? /organization and cohesion/ : /meaning, completeness/)
  }
})
test('handwriting transcribes only, never grades or accepts arbitrary URLs; holds shared budget', async () => {
  const payload = { ...base, mode: 'essay', action: 'transcribe', image: 'data:image/jpeg;base64,/9j/AAAA' }
  const out = { text: 'I belive [看不清].' }
  const f = fixture(out)
  assert.deepEqual(await requestCoach(config, payload, null, f.request), out)
  assert.equal(f.calls.length, 1)
  assert.equal(f.calls[0].messages[1].content[1].image_url.url, payload.image)
  assert.match(f.calls[0].messages[0].content, /Do not correct, translate, grade/)
  assert.equal(coachInput({ ...payload, image: 'https://example.com/photo.jpg' }), null)
  assert.equal(coachInput({ ...payload, image: payload.image + 'A'.repeat(1200000) }), null)
  const limited = fixture(out, 429)
  await assert.rejects(requestCoach(config, payload, null, limited.request), /已达上限/)
  assert.equal(limited.calls.length, 0)
  const { request } = fixture(out)
  await assert.rejects(requestCoach({ ...config, token: 'not-authorized' }, payload, null, request), /访问码不正确/)
})
