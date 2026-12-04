export const dailyLimit = 100

export function quotaDay(now) {
  return new Date(now + 8 * 3600000).toISOString().slice(0, 10)
}

export function takeSlot(record, day, limit = dailyLimit) {
  const count = record?.day === day ? record.count : 0
  return count >= limit ? null : { day, count: count + 1 }
}

// Only counts requests, never retains credentials, prompts or learner answers.
export class DailyQuota {
  constructor(state) { this.storage = state.storage }
  async fetch(request) {
    if (request.method !== 'POST' || new URL(request.url).pathname !== '/reserve') {
      return new Response(null, { status: 404 })
    }
    const day = quotaDay(Date.now())
    const ok = await this.storage.transaction(async tx => {
      const next = takeSlot(await tx.get('daily'), day)
      if (!next) return false
      await tx.put('daily', next)
      return true
    })
    return new Response(null, { status: ok ? 204 : 429 })
  }
}
