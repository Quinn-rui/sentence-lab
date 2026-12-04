import test from 'node:test'
import assert from 'node:assert/strict'
import { createWorker } from '../grader/worker.js'
import { onlineGrade, validateConfig } from '../src/online-grading.js'

const origin = 'https://quinn-rui.github.io'
const endpoint = 'https://grader.example.workers.dev/grade'
const token = 'not-a-real-token-just-for-testing'
const row = { zh: '近年来，储能技术在制造业得到了广泛应用。', en: 'Recently, energy storage technologies have been widely applied in manufacturing.', history: ['PRIVATE'] }
const draft = 'In recent years, manufacturing has made extensive use of energy storage technology.'
const good = { verdict: 'correct', feedback: '语义完整，主动表达自然。', suggestion: '' }
const revise = { verdict: 'revise', feedback: '漏译了时间。', suggestion: row.en }

function fixture(resolution) {
  let queries = []
  const env = { APP_ORIGIN: origin, GRADER_TOKEN: token, DEEPSEEK_API_KEY: 'sk-test-only-0123456789' }
  const worker = createWorker(async (url, options) => {
    assert.equal(url, 'https://api.deepseek.com/chat/completions')
    assert.equal(options.headers.Authorization, 'Bearer sk-test-only-0123456789')
    queries.push(JSON.parse(options.body))
    if (resolution instanceof Error) throw resolution
    return Response.json({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(resolution) } }] })
  })
  const request = (url, opts) => {
    const headers = new Headers(opts.headers)
    headers.set('Origin', origin)
    return worker.fetch(new Request(url, { ...opts, headers }), env)
  }
  return { queries, env, request, worker }
}

test('online checks a paraphrase, sends only the current prompt and answer and accepts valid feedback', async () => {
  const { request, queries } = fixture(good)
  assert.equal((await onlineGrade({ endpoint, token }, row, draft, '六级', undefined, request)).state, 'online-correct')
  assert.deepEqual(JSON.parse(queries[0].messages[1].content), { direction: 'zh-en', source: row.zh, draft })
})

test('supports reverse direction, separates revision from uncertainty, and handles AI outage', async () => {
  const { request, queries } = fixture(revise)
  assert.equal((await onlineGrade({ endpoint, token }, row, '储能技术在制造业得到广泛应用。', '考研', undefined, request)).state, 'online-revise')
  assert.equal(JSON.parse(queries[0].messages[1].content).source, row.en)
  assert.equal((await onlineGrade({ endpoint, token }, row, draft, '六级', undefined,
    fixture({ ...good, verdict: 'uncertain' }).request)).state, 'uncertain')
  await assert.rejects(onlineGrade({ endpoint, token }, row, draft, '六级', undefined, fixture(new Error()).request), /暂不可用/)
})

test('server requires a private access code and valid input; rejects malformed model replies', async () => {
  const { env, request, queries, worker } = fixture({ verdict: 'not-a-verdict' })
  const body = JSON.stringify({ direction: 'zh-en', source: row.zh, draft })
  assert.equal((await worker.fetch(new Request(endpoint, { headers: { Origin: 'https://other.example' } }), env)).status, 403)
  assert.equal((await request(endpoint, { method: 'OPTIONS' })).status, 204)
  assert.equal((await request(endpoint, { method: 'POST', body })).status, 401)
  const headers = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }
  assert.equal((await request(endpoint, { method: 'POST', body: 'x'.repeat(27000), headers })).status, 400)
  assert.equal(queries.length, 0)
  assert.equal((await request(endpoint, { method: 'POST', body, headers })).status, 502)
  assert.equal(validateConfig('https://workers.dev.malicious.example', token), null)
  assert.equal(validateConfig('https://evil.example@grader.example.workers.dev/', token), null)
  assert.deepEqual(validateConfig('https://grader.example.workers.dev', token), { endpoint, token })
})
