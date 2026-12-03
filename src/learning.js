import { normalizedEnglish } from './review.js'

export const stages = ['初识', '词块与句式', '词义识别', '关键词填空', '词块重组', '独立输出']
export const mistakeKinds = { meaning: '词义', spelling: '拼写或搭配', order: '语序' }
export const examDirection = (exam) => exam === '考研' ? '英译汉' : '中译英'

export function notePairs(row) {
  const notes = row.id === 'seed-2-3' && row.en.includes('driving force behind')
    ? '产业升级 = industrial upgrading；重要动力 = driving force；高质量经济发展 = high-quality economic development；' + row.notes
    : row.notes
  return notes.split(/[；;\n]+/).map(line => {
    const [zh, en] = line.trim().split(/\s*[=＝]\s*/, 2)
    return { zh, en }
  }).filter(({ zh, en }) => zh && en)
}

export function syntaxTip(en) {
  if (/\bdriving force behind\b/i.test(en)) return 'A is a driving force behind B：A 是推动 B 的动力。behind 后面可以接两个由 and 连接的名词短语。'
  if (/\bnot only\b.*\bbut also\b/i.test(en)) return 'not only … but also …：不仅……而且……。两边尽量使用并列的结构。'
  if (/\b(in order to|in an effort to)\b/i.test(en)) return 'in order to / in an effort to 后接动词原形，说明前面行动的目的。'
  if (/\b(be|is|are|has been|have been|was|were)\s+(?:\w+ly\s+)?(?:regarded|applied|tested|used|considered|recognized|improved)\b/i.test(en)) return '留意 be + 过去分词：主语是动作的承受者，翻成中文时不必每次都加「被」。'
  if (/^With\b.*?,/i.test(en)) return '句首 With 短语先交代背景；在逗号后找真正的主语、谓语和结果。'
  return '先划分主语和谓语，再判断后面的成分是在补全动作、修饰名词，还是说明原因或结果。'
}

export function focusPhrase(row, preferred) {
  if (preferred && row.en.toLowerCase().includes(preferred.toLowerCase())) return preferred
  const match = notePairs(row).find(({ en }) => row.en.toLowerCase().includes(en.toLowerCase()))
  return match?.en ?? row.en.match(/\p{L}[\p{L}'’–-]*/gu)?.filter(w => w.length > 4).sort((a, b) => b.length - a.length)[0]
    ?? row.en.match(/\S+/)?.[0] ?? row.en
}

export function clozeFor(row, preferred) {
  const phrase = focusPhrase(row, preferred)
  const at = row.en.toLowerCase().indexOf(phrase.toLowerCase())
  return { prefix: row.en.slice(0, at), answer: row.en.slice(at, at + phrase.length), suffix: row.en.slice(at + phrase.length),
    hint: notePairs(row).find(({ en }) => en.toLowerCase() === phrase.toLowerCase())?.zh }
}

export function choicesFor(row, rows, preferred) {
  const pairs = notePairs(row)
  const target = pairs.find(p => p.en.toLowerCase() === preferred?.toLowerCase()) ?? pairs[0]
  if (!target) return null
  const others = [...new Set(rows.filter(item => item.id !== row.id)
    .flatMap(notePairs).filter(p => p.zh !== target.zh && p.en.toLowerCase() !== target.en.toLowerCase()).map(p => p.zh))].slice(0, 3)
  return others.length ? { target, options: [...others, target.zh].sort((a, b) => a.localeCompare(b, 'zh')) } : null
}

export function sentenceParts(en) {
  const words = en.trim().split(/\s+/)
  const size = Math.max(2, Math.ceil(words.length / 6))
  const parts = []
  for (let i = 0; i < words.length; i += size) parts.push(words.slice(i, i + size).join(' '))
  return parts
}
export function mixedParts(parts, random = Math.random) {
  const result = parts.map((_, index) => index)
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  if (result.length > 1 && result.every((id, index) => parts[id] === parts[index])) result.push(result.shift())
  return result
}

export function correctParts(parts, picked) {
  return picked.length === parts.length && picked.every((id, index) =>
    typeof parts[id] === 'string' && normalizedEnglish(parts[id]) === normalizedEnglish(parts[index]))
}

export function nextStage(stage, hasChoices, hasParts) {
  let next = stage + 1
  if (next === 2 && !hasChoices) next++
  if (next === 4 && !hasParts) next++
  return next
}

export function repairFor(stage, hasChoices, hasParts) {
  if (stage === 2) return 1
  if (stage === 3) return hasChoices ? 2 : 1
  if (stage === 4) return 3
  return hasParts ? 4 : 3
}

export function rotation(queue, task, stage) {
  const rest = queue.filter(other => other.id !== task.id)
  return stage < stages.length ? [...rest, { ...task, stage }] : rest
}

export function transferFor(row) {
  if (row.id === 'seed-2-3' && row.en.includes('driving force behind')) return {
    zh: '教育是推动社会进步的重要动力。',
    en: 'Education is an important driving force behind social progress.',
    clue: '驱动力 → driving force behind',
  }
  if (/\bnot only\b.*\bbut also\b/i.test(row.en)) return {
    zh: '阅读不仅能扩大词汇量，还能提高写作能力。',
    en: 'Reading not only expands your vocabulary but also improves your writing skills.',
    clue: '不仅……也…… → not only … but also …',
  }
  if (/\b(?:plays?|playing) an? (?:\w+ )?role in\b/i.test(row.en)) return {
    zh: '阅读在提高写作能力方面发挥着重要作用。',
    en: 'Reading plays an important role in improving writing skills.',
    clue: '发挥重要作用 → play an important role in',
  }
  return null
}
