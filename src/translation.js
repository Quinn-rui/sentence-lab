import { seed } from './seed.js'
import { extraSeed } from './extra.js'
import { coreAlternatives, extraAlternatives } from './translation-data.js'
import { notePairs } from './learning.js'

const flattenAlternatives = (source) => source.flatMap(group => group.map(item => Array.isArray(item) ? item : [item]))
const coreOptions = flattenAlternatives(coreAlternatives)
const extraOptions = flattenAlternatives(extraAlternatives)
const builtIn = new Map([
  ...seed.map((row, i) => [row.id, { row, options: coreOptions[i] }]),
  ...extraSeed.map((row, i) => [row.id, { row, options: extraOptions[i] }]),
])

// Only transformations whose equivalence can be checked conservatively in a complete sentence.
const englishEquivalents = [
  [/\b(?:favour|favor)\b/g, 'favor'], [/\b(?:behaviour|behavior)\b/g, 'behavior'],
  [/\b(?:recognise|recognize)\b/g, 'recognize'], [/\b(?:towards|toward)\b/g, 'toward'],
  [/\b(?:modernisation|modernization)\b/g, 'modernization'], [/\b(?:utilisation|utilization)\b/g, 'utilization'],
  [/\b(?:older adults|older people)\b/g, 'older people'],
  [/\b(?:research and development|r ?& ?d)\b/g, 'research and development'],
  [/\b(?:public transportation|public transport|public transit)\b/g, 'public transport'],
  [/\b(?:high quality|high-quality)\b/g, 'high-quality'],
  [/\b(?:high-quality economic growth|high-quality economic development)\b/g, 'high-quality economic development'],
  [/\b(?:a key driver (?:of|for)|an important driver (?:of|for)|an important driving force (?:behind|for)|a major driving force (?:behind|for)|a key driving force (?:behind|for)|a major impetus for)\b/g, 'an important driver of'],
  [/\b(?:in recent years|over the past few years)\b/g, 'in recent years'],
  [/\b(?:an increasing number of|a growing number of|more and more)\b/g, 'a growing number of'],
  [/\b(?:protecting wetlands|conserving wetlands|wetland conservation)\b/g, 'wetland conservation'],
]

function surface(text, chinese) {
  const clean = text.normalize('NFKC').toLowerCase().replace(/[’‘]/g, "'").replace(/[‐‑–]/g, '-').trim()
    .replace(/[.!?。！？]+$/u, '').trim().replace(/\s+/gu, ' ')
  return chinese ? clean.replace(/[\s，,、。；;：:“”"「」‘’!?！？]+/gu, '') : clean.replace(/ \s*,\s*/g, ', ')
}

function canonical(text, chinese) {
  const base = surface(text, chinese)
  if (chinese) return base.replace(/作出(?=.{0,5}(?:决定|决策|判断))/gu, '做出')
  return englishEquivalents.reduce((value, [rule, replacement]) => value.replace(rule, replacement), base)
    .replace(/, and /g, ' and ')
}
const chineseRow = (row) => row.topic?.startsWith('考研·') ?? false

export function alternateSamples(row, exam) {
  const set = builtIn.get(row.id)
  if (!set || row.zh !== set.row.zh || row.en !== set.row.en || chineseRow(set.row) !== (exam === '考研')) return []
  return set.options
}

const notesTips = [
  [/\bhighly quality\b/i, '名词前用 high-quality（形容词），不用 highly quality。'],
  [/\bindustry evolution\b/i, '「产业升级」更常用 industrial upgrading，evolution 偏「演变」。'],
  [/\b(?:is|was|as) a important\b/i, 'important 以元音音素开头，前面应该用 an。'],
  [/\ban significant\b/i, 'significant 以辅音音素开头，前面应该用 a。'],
  [/\bcan (?:to|improves|reduces|promotes|helps|increases)\b/i, 'can 后面接动词原形，不加 to 或第三人称 -s。'],
  [/(?:^|[.!?]\s*)people (?:is|has)\b/i, 'People 作主语通常用 are 或 have，请检查主谓一致。'],
  [/\bin order to (?:improving|reducing|increasing|promoting|achieving|helping|making)\b/i, 'in order to 后接动词原形，检查这里是否误用了 -ing。'],
]

const transferSamples = {
  'Education is an important driving force behind social progress.': ['Education helps drive social progress.', 'Education is a major force for advancing society.'],
  'Reading not only expands your vocabulary but also improves your writing skills.': ['Reading both expands your vocabulary and improves your writing skills.'],
  'Reading plays an important role in improving writing skills.': ['Reading is important for developing writing skills.'],
}

export function assessTranslation(row, draft, exam, { transfer = false } = {}) {
  const chinese = exam === '考研'
  const ref = chinese ? row.zh : row.en
  const original = surface(draft, chinese)
  if (!original) return { state: 'empty' }
  if (original === surface(ref, chinese)) return { state: 'reference', matched: ref }
  const option = canonical(draft, chinese)
  const alternates = transfer ? transferSamples[ref] ?? [] : alternateSamples(row, exam)
  const acceptable = [ref, ...alternates, ...(row.variants ?? [])]
  const matched = acceptable.find(item => canonical(item, chinese) === option)
  if (matched) return { state: 'equivalent', matched }

  const tips = chinese ? [] : notesTips.filter(([rule]) => rule.test(draft)).map(([, tip]) => tip)
  if (!chinese && !/\p{Script=Latin}/u.test(draft)) tips.push('这题要输入英文译文。')
  if (chinese && !/\p{Script=Han}/u.test(draft)) tips.push('这题要输入中文译文。')
  const digits = value => [...value.normalize('NFKC').matchAll(/\d+(?:[.,]\d+)*/g)].map(match => match[0]).sort().join('|')
  if (digits(ref) && digits(draft) && digits(ref) !== digits(draft)) tips.push('请核对数字；译文中的数字与参考译文不同。')
  const concepts = !transfer && row.id === 'seed-2-3' && !chinese && row.en.includes('driving force behind')
    ? [['科技创新', /\b(?:tech(?:nological)? innovation|innovation in technology)\b/i],
      ['推动产业升级', /\b(?:industrial upgrad(?:ing|e)|upgrad\w* (?:industr\w*|the industr\w*)|industrial moderni[sz]ation)\b/i],
      ['高质量经济发展', /\b(?:high[- ]quality economic (?:growth|development)|(?:growth|development) of high quality)\b/i]]
    : []
  const unchecked = concepts.filter(([, rule]) => !rule.test(draft)).map(([label]) => label)
  return { state: tips.length ? 'check' : 'uncertain', tips, unchecked }
}

export function assessmentNote(exam) {
  return exam === '考研'
    ? '对照原文核对：主干、逻辑关系（如转折或因果）和关键细节。语序自然即可。'
    : '对照题意核对：意思是否完整、语法是否通顺、搭配是否自然。'
}

export function studyPhrases(row) {
  return [...new Set(notePairs(row).map(pair => pair.en))].slice(0, 4)
}

export function assessCloze(expected, draft, allowVariants = true) {
  if (!draft.trim()) return false
  const answer = surface(expected, false)
  const input = surface(draft, false)
  if (input === answer) return true
  if (!allowVariants) return false
  const phraseSets = [
    ['public transportation', 'public transport', 'public transit'],
    ['research and development', 'r&d'],
    ['older people', 'older adults'],
    ['production costs', 'manufacturing costs'],
    ['high-quality economic development', 'high-quality economic growth'],
  ]
  if (phraseSets.some(group => group.includes(answer) && group.includes(input))) return true
  // For spelling variants, apply only the six spelling rules, never structural paraphrases.
  const spelling = (text) => englishEquivalents.slice(0, 6).reduce((value, [rule, replacement]) =>
    value.replace(rule, replacement), text)
  return spelling(answer) === spelling(input)
}
