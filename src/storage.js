import { openDB } from 'idb'
import { State } from 'ts-fsrs'
import { seed } from './seed.js'
import { extraSeed } from './extra.js'
import { essaySeed } from './essay.js'
import { ratings, scheduleReview, scheduler } from './review.js'
import { mistakeKinds } from './learning.js'

const ratingValues = new Set(ratings.map(({ value }) => value))
const scheduleStatusByState = new Map([
  [State.New, 'new'], [State.Learning, 'learning'], [State.Review, 'review'], [State.Relearning, 'learning'],
])
const token = () => crypto.randomUUID()
const schema = 'sentence-lab-backup'
const essaySeedKey = 'cet6-writing-v1'
let connection

function db() {
  connection ??= openDB('sentence-lab-2', 1, {
    upgrade(database) {
      database.createObjectStore('sentences', { keyPath: 'id' })
      database.createObjectStore('meta')
    },
    blocking(_current, _next, event) {
      event.target.close()
      connection = undefined
    },
    terminated() {
      connection = undefined
    },
  }).catch((error) => {
    connection = undefined
    throw error
  })
  return connection
}

function makeRow(engine, fields, order, now) {
  return {
    ...fields, order, revision: token(), card: engine.newCard({ cardId: fields.id, now }), history: [],
  }
}

export async function loadSentences() {
  const [database, engine] = await Promise.all([db(), scheduler])
  const tx = database.transaction(['sentences', 'meta'], 'readwrite')
  const meta = tx.objectStore('meta')
  const rows = tx.objectStore('sentences')
  if (!(await meta.get('seeded'))) {
    const now = new Date()
    await Promise.all(seed.map((fields, index) => rows.add(makeRow(engine, fields, index, now))))
    await meta.put(true, 'seeded')
  }
  if (!(await meta.get('extra-v1'))) {
    const now = new Date()
    await Promise.all(extraSeed.map((fields, index) => rows.add(makeRow(engine, fields, 1000 + index, now))))
    await meta.put(true, 'extra-v1')
  }
  if (!(await meta.get(essaySeedKey))) {
    const existing = await rows.getAll()
    const ids = new Set(existing.map(row => row.id))
    const keys = new Set(existing.map(sentenceKey))
    const now = new Date()
    await Promise.all(essaySeed.map((fields, index) =>
      ids.has(fields.id) || keys.has(sentenceKey(fields))
        ? undefined
        : rows.add(makeRow(engine, fields, 2000 + index, now)),
    ))
    await meta.put(true, essaySeedKey)
  }
  const result = await rows.getAll()
  await tx.done
  return result.sort((a, b) => a.order - b.order)
}

const fields = { zh: 1000, en: 2000, topic: 60, notes: 2000 }

function content(raw) {
  return Object.fromEntries(Object.entries(fields).map(([key, max]) => {
    const value = typeof raw?.[key] === 'string' ? raw[key].trim() : ''
    if ((!value && key !== 'notes') || value.length > max) {
      throw new Error('请填写主题、中英文句子，并检查字数限制。')
    }
    return [key, value]
  }))
}

const variantLimit = 30
const variantLength = 2000

function validateVariants(input) {
  if (!Array.isArray(input) || input.length > variantLimit || input.some(item =>
    typeof item !== 'string' || !item.trim() || item.length > variantLength)) {
    throw new Error('可接受译法每句最多 30 条，每条不超过 2000 字。')
  }
  return [...new Set(input.map(item => item.trim()))]
}

export async function saveSentence(draft, previous) {
  const values = content(draft)
  if (typeof draft.variants === 'string') {
    const variants = validateVariants(draft.variants.split(/\r?\n/).filter(item => item.trim()))
    values.variants = variants
  }
  const [database, engine] = await Promise.all([db(), scheduler])
  if (!previous) {
    const id = token()
    await database.add('sentences', makeRow(engine, { id, ...values }, Date.now(), new Date()))
    return
  }
  await update(previous, (current) => current.zh !== values.zh || current.en !== values.en
    ? makeRow(engine, { id: current.id, ...values }, current.order, new Date())
    : { ...current, ...values, revision: token() })
}

async function update(previous, transform) {
  const database = await db()
  const tx = database.transaction('sentences', 'readwrite')
  try {
    const current = await tx.store.get(previous.id)
    if (!current || current.revision !== previous.revision) {
      throw new Error('这条句子已在其他页面更新，请刷新后再试。')
    }
    if (transform) await tx.store.put(transform(current))
    else await tx.store.delete(previous.id)
    await tx.done
  } catch (error) {
    try { tx.abort() } catch { /* Transaction already closed. */ }
    await tx.done.catch(() => {})
    throw error
  }
}

export const deleteSentence = (row) => update(row)

export async function recordMistake(row, phrase, kind, resolved = false) {
  const text = typeof phrase === 'string' ? phrase.trim().slice(0, 250) : ''
  if (!text || !Object.hasOwn(mistakeKinds, kind)) throw new Error('词块记录不正确。')
  await update(row, (current) => {
    const mistakes = [...(current.mistakes ?? [])]
    const index = mistakes.findIndex(item => item.phrase === text && item.kind === kind)
    if (index >= 0) mistakes[index] = {
      ...mistakes[index],
      misses: mistakes[index].misses + Number(!resolved),
      pending: !resolved,
    }
    else if (!resolved) mistakes.push({ phrase: text, kind, misses: 1, pending: true })
    return { ...current, mistakes: mistakes.slice(-120), revision: token() }
  })
}

export async function recordReview(row, grade, weakPhrase, rememberVariant) {
  const engine = await scheduler
  await update(row, (current) => {
    const { card, revlog } = scheduleReview(engine, current, grade, new Date())
    const mistakes = [...(current.mistakes ?? [])]
    if (grade === 1 && weakPhrase?.trim()) {
      const phrase = weakPhrase.trim().slice(0, 250)
      const index = mistakes.findIndex(item => item.phrase === phrase && item.kind === 'spelling')
      if (index === -1) mistakes.push({ phrase, kind: 'spelling', misses: 1, pending: true })
      else mistakes[index] = { ...mistakes[index], misses: mistakes[index].misses + 1, pending: true }
    }
    const variants = current.variants ?? []
    const keep = grade > 1 && typeof rememberVariant === 'string' && rememberVariant.trim().length > 0 &&
      rememberVariant.trim().length <= variantLength && !variants.includes(rememberVariant.trim()) &&
      variants.length < variantLimit
    return { ...current, card, revision: token(), history: [...current.history, revlog], mistakes: mistakes.slice(-120),
      ...(keep ? { variants: [...variants, rememberVariant.trim()] } : {}) }
  })
}

const recoveryKey = 'before-last-restore'

export async function getRestoreSnapshot() {
  return (await db()).get('meta', recoveryKey)
}

export async function downloadBackup(snapshot) {
  const rows = snapshot?.rows ?? await loadSentences()
  const backup = { format: schema, version: 2, model: 'FSRS-7', sentences: rows }
  const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `sentence-lab-${snapshot ? 'before-restore-' : ''}${new Date().toISOString().slice(0, 10)}.json`
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}

const isCount = (value) => Number.isSafeInteger(value) && value >= 0
const number = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0

function parseDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(value)) throw new Error('备份中的日期不正确。')
  const date = new Date(value)
  if (!Number.isFinite(date.getTime()) || date.toISOString() !== value) throw new Error('备份中的日期不正确。')
  return date
}

function restoreSchedule(raw, id) {
  if (!raw || raw.cardId !== id || !scheduleStatusByState.has(raw.state) ||
      raw.scheduleStatus !== scheduleStatusByState.get(raw.state) ||
      !['stability', 'stabilityFast', 'difficulty', 'scheduledDays'].every((key) => number(raw[key])) ||
      raw.difficulty > 10 || !isCount(raw.learningStep)) throw new Error('备份中的 FSRS 状态不正确。')
  return {
    cardId: id, state: raw.state, scheduleStatus: raw.scheduleStatus, stability: raw.stability,
    stabilityFast: raw.stabilityFast, difficulty: raw.difficulty, scheduledDays: raw.scheduledDays,
    learningStep: raw.learningStep, dueAt: parseDate(raw.dueAt),
    lastReviewAt: raw.lastReviewAt === null ? null : parseDate(raw.lastReviewAt),
  }
}

export function parseBackup(raw) {
  if (raw?.format !== schema || ![1, 2].includes(raw.version) || raw.model !== 'FSRS-7' || !Array.isArray(raw.sentences)) {
    throw new Error('请选择 Sentence Lab 导出的 JSON 备份。')
  }
  const ids = new Set()
  return raw.sentences.map((row) => {
    const id = row?.id
    if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(id) || ids.has(id) ||
        !isCount(row.order) || !Array.isArray(row.history)) throw new Error('备份中的句子记录无效或重复。')
    ids.add(id)
    const card = restoreSchedule(row.card, id)
    const { reps, lapses } = row.card
    if (!isCount(reps) || reps !== row.history.length || !isCount(lapses) || lapses > reps) {
      throw new Error('备份中的复习次数不一致。')
    }
    const history = row.history.map((log) => {
      if (!ratingValues.has(log?.rating)) throw new Error('备份中的评分无效。')
      return { ...restoreSchedule(log, id), rating: log.rating, reviewTime: parseDate(log.reviewTime) }
    })
    if (history.some((log, i) => (i ? +log.lastReviewAt !== +history[i - 1].reviewTime ||
        log.reviewTime <= history[i - 1].reviewTime : log.lastReviewAt !== null || log.scheduleStatus !== 'new')) ||
        (reps ? !card.lastReviewAt || +card.lastReviewAt !== +history.at(-1).reviewTime ||
          card.dueAt <= card.lastReviewAt || card.scheduleStatus === 'new'
          : card.lastReviewAt !== null || card.scheduleStatus !== 'new')) {
      throw new Error('备份中的复习时间不一致。')
    }
    const mistakes = raw.version === 2 ? (row.mistakes ?? []) : []
    if (!Array.isArray(mistakes) || mistakes.length > 120 || mistakes.some(item =>
      typeof item?.phrase !== 'string' || !item.phrase.trim() || item.phrase.length > 250 ||
      !Object.hasOwn(mistakeKinds, item.kind) || !isCount(item.misses) || item.misses === 0 ||
      typeof item.pending !== 'boolean')) throw new Error('备份中的词块错题记录无效。')
    const variants = raw.version === 2 ? validateVariants(row.variants ?? []) : []
    return { id, ...content(row), order: row.order, revision: token(), card: { ...card, reps, lapses }, history,
      ...(mistakes.length ? { mistakes } : {}), ...(variants.length ? { variants } : {}) }
  })
}

export async function readBackup(file) {
  let raw
  try { raw = JSON.parse(await file.text()) } catch { throw new Error('无法读取 JSON 文件。') }
  return parseBackup(raw)
}

function sentenceKey(row) {
  return JSON.stringify([row.topic.startsWith('考研·'), row.zh.normalize('NFKC'), row.en.normalize('NFKC')])
}

export async function mergeBackup(rows) {
  const database = await db()
  const tx = database.transaction('sentences', 'readwrite')
  const store = tx.store
  const existing = await store.getAll()
  const ids = new Set(existing.map(row => row.id))
  const keys = new Set(existing.map(sentenceKey))
  let added = 0
  for (const row of rows) {
    const key = sentenceKey(row)
    if (ids.has(row.id) || keys.has(key)) continue
    await store.add(row)
    ids.add(row.id)
    keys.add(key)
    added++
  }
  await tx.done
  return { added, skipped: rows.length - added }
}

export async function restoreBackup(rows) {
  const database = await db()
  const tx = database.transaction(['sentences', 'meta'], 'readwrite')
  const store = tx.objectStore('sentences')
  await tx.objectStore('meta').put({ date: new Date().toISOString(), rows: await store.getAll() }, recoveryKey)
  await store.clear()
  await Promise.all(rows.map((row) => store.add(row)))
  await tx.objectStore('meta').put(true, 'seeded')
  await tx.objectStore('meta').put(true, 'extra-v1')
  await tx.objectStore('meta').put(true, essaySeedKey)
  await tx.done
}
