import { DefaultScheduler, Rating, State } from 'ts-fsrs'

export const scheduler = DefaultScheduler({
  version: 'FSRS-7',
  desiredRetention: 0.9,
  enableShortTerm: true,
  learningSteps: ['1m', '10m'],
  relearningSteps: ['10m'],
  enableFuzz: false,
  allowModelOverride: false,
})

export const ratings = [
  { value: Rating.Again, name: '重来', meaning: '没想起来或有关键错误', tone: 'again' },
  { value: Rating.Hard, name: '困难', meaning: '答出来了，但很吃力', tone: 'hard' },
  { value: Rating.Good, name: '良好', meaning: '基本顺利地答出', tone: 'good' },
  { value: Rating.Easy, name: '轻松', meaning: '立刻完整地答出', tone: 'easy' },
]

export const statusNames = {
  [State.New]: '新句', [State.Learning]: '学习中',
  [State.Review]: '复习中', [State.Relearning]: '重新学习',
}
export const isNew = (row) => row.card.scheduleStatus === 'new'
export const isDue = (row, now) => !isNew(row) && row.card.dueAt.getTime() <= now.getTime()
export const dates = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short' })

export function queueFor(rows, mode, now) {
  const due = rows.filter((row) => isDue(row, now)).sort((a, b) => a.card.dueAt - b.card.dueAt)
  return mode === 'due' ? due : [...due, ...rows.filter(isNew).sort((a, b) => a.order - b.order)]
}

export function scheduleReview(engine, row, grade, now) {
  if (!ratings.some((rating) => rating.value === grade)) throw new Error('评分不正确。')
  if ((!isNew(row) && !isDue(row, now)) || (row.card.lastReviewAt && now <= row.card.lastReviewAt)) {
    throw new Error('这张卡还没到复习时间。')
  }
  return engine.review({ card: row.card, grade, now })
}

export function intervalLabel(dueAt, now) {
  const minutes = Math.max(1, Math.ceil((dueAt - now) / 60000))
  if (minutes < 60) return `${minutes} 分钟`
  if (minutes < 1440) return `${Math.ceil(minutes / 60)} 小时`
  return `${Math.round(minutes / 1440)} 天`
}

export function normalizedEnglish(value) {
  return value.normalize('NFKC').toLowerCase().replace(/[’‘]/g, "'")
    .replace(/[\s\p{P}]+$/gu, '').replace(/\s+/g, ' ').trim()
}
