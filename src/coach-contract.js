export const coachModes = ['sentence', 'essay', 'passage']
export const imagePrefix = 'data:image/jpeg;base64,'
export const imageBodyLimit = 1200000
export const coachWordRange = (mode, exam) => mode === 'essay' ? (exam === '六级' ? '150–200 词' : '约 160–200 词') : ''

const isText = (v, n, optional = false) => typeof v === 'string' && v.length <= n && (optional || !!v.trim())
export function coachInput(body) {
  if (!body || typeof body !== 'object') return null
  const { action, exam, mode, topic = '', focus = '', recent = [], prompt, draft, image } = body
  if (!coachModes.includes(mode) || !['六级', '考研'].includes(exam)) return null
  const base = { action, exam, mode }
  if (action === 'generate') {
    if (!isText(topic, 80, true) || !isText(focus, 100, true) || !Array.isArray(recent) ||
      recent.length > 3 || !recent.every(v => isText(v, 100))) return null
    return { ...base, topic: topic.trim(), focus: focus.trim(), recent: recent.map(v => v.trim()) }
  }
  if (action === 'grade' && isText(prompt, 2400) && isText(draft, mode === 'sentence' ? 900 : 4000) &&
    isText(focus, 100, true)) return { ...base, prompt: prompt.trim(), draft: draft.trim(), focus: focus.trim() }
  if (action === 'transcribe' && typeof image === 'string' && image.length <= imageBodyLimit &&
    image.startsWith(imagePrefix) && /^\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(image.slice(imagePrefix.length))) return { ...base, image }
  return null
}

export function coachOutput(action, mode, value) {
  if (action === 'generate' && isText(value?.prompt, 2400) && isText(value?.focus, 100, true)) {
    return { prompt: value.prompt.trim(), focus: value.focus.trim() }
  }
  if (action === 'transcribe' && isText(value?.text, mode === 'sentence' ? 900 : 4000)) return { text: value.text.trim() }
  if (action === 'grade' && ['correct', 'revise', 'uncertain'].includes(value?.verdict) &&
    isText(value.feedback, 1200) && isText(value.suggestion, 2200, true) &&
    Array.isArray(value.points) && value.points.length <= 4 && value.points.every(v => isText(v, 250))) {
    const out = { verdict: value.verdict, feedback: value.feedback.trim(), suggestion: value.suggestion.trim(), points: value.points.map(v => v.trim()) }
    if (mode !== 'sentence') return out
    if (isText(value.focus, 100) && isText(value.variant, 300)) return { ...out, focus: value.focus.trim(), variant: value.variant.trim() }
  }
  return null
}
