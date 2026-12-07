import { createServer } from 'node:http'
import { pathToFileURL } from 'node:url'

const origin = 'https://quinn-rui.github.io'
const worker = 'https://sentence-lab-grader.2969493790.workers.dev'
const version = 'sentence-lab-relay-v1'
const limits = new Map([['/grade', 26000], ['/coach', 1201024]])
const authorizedShape = /^Bearer [a-zA-Z0-9_-]{32,128}$/
const jsonType = /^application\/json(?:\s*;|$)/i

export function createRelay(send = fetch) {
  return createServer({ requestTimeout: 25000, headersTimeout: 15000 }, async (req, res) => {
    const path = req.url
    const limit = limits.get(path)
    const reply = (status, value) => {
      if (res.destroyed || res.writableEnded) return
      res.statusCode = status
      if (value == null) return res.end()
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.end(JSON.stringify(value))
    }
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Sentence-Lab-Relay', version)
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Vary', 'Origin')
    if (req.headers.origin === origin) res.setHeader('Access-Control-Allow-Origin', origin)
    if (path === '/health' && req.method === 'GET') return reply(200, { ok: true, service: version })
    if (!limit) return reply(404, { error: 'route' })
    if (req.headers.origin !== origin) return reply(403, { error: 'origin' })
    if (req.method === 'OPTIONS') {
      res.setHeader('Access-Control-Allow-Methods', 'POST')
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type')
      return reply(204, null)
    }
    if (req.method !== 'POST') return reply(405, { error: 'method' })
    if (!authorizedShape.test(req.headers.authorization ?? '')) return reply(401, { error: 'auth' })
    if (!jsonType.test(req.headers['content-type'] ?? '')) return reply(415, { error: 'format' })
    if (Number(req.headers['content-length']) > limit) return reply(413, { error: 'input' })

    const controller = new AbortController()
    let expired = false
    const timer = setTimeout(() => { expired = true; controller.abort() }, 24000)
    res.once('close', () => controller.abort())
    try {
      // Do not log, persist, or retry bearer tokens or answers.
      const chunks = []
      let size = 0
      for await (const chunk of req.iterator({ destroyOnReturn: false })) {
        size += chunk.length
        if (size > limit) return reply(413, { error: 'input' })
        chunks.push(chunk)
      }
      if (res.destroyed) return
      const result = await send(worker + path, {
        method: 'POST', redirect: 'error', signal: controller.signal,
        headers: { Origin: origin, Authorization: req.headers.authorization, 'Content-Type': 'application/json' },
        body: Buffer.concat(chunks, size),
      })
      if (!jsonType.test(result.headers.get('Content-Type') ?? '')) return reply(502, { error: 'relay_upstream' })
      reply(result.status, await result.json())
    } catch {
      reply(502, { error: expired ? 'relay_timeout' : 'relay_upstream' })
    } finally {
      clearTimeout(timer)
    }
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createRelay().listen(Number(process.env.PORT ?? 10000), '0.0.0.0')
}
