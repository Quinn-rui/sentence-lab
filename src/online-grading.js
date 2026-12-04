const key = 'sentence-lab-online-grading-v1'

export function gradingConfig() {
  try {
    const value = JSON.parse(localStorage.getItem(key))
    return validateConfig(value?.endpoint, value?.token)
  } catch { return null }
}

export function validateConfig(endpoint, token) {
  try {
    const url = new URL(endpoint)
    if (url.protocol !== 'https:' || url.username || url.password || url.port ||
      !url.hostname.endsWith('.workers.dev') || !['/', '/grade'].includes(url.pathname) ||
      url.search || url.hash || !/^[a-zA-Z0-9_-]{32,128}$/.test(token ?? '')) return null
    return { endpoint: url.origin + '/grade', token }
  } catch { return null }
}

export function saveGradingConfig(config) {
  if (config) localStorage.setItem(key, JSON.stringify(config))
  else localStorage.removeItem(key)
}

export function validGrade(data) {
  return ['correct', 'revise', 'uncertain'].includes(data?.verdict) &&
    typeof data.feedback === 'string' && data.feedback.trim().length > 0 && data.feedback.length <= 600 &&
    typeof data.suggestion === 'string' && data.suggestion.length <= 600
}

export async function onlineGrade(config, row, draft, exam, signal, request = fetch) {
  const direction = exam === '考研' ? 'en-zh' : 'zh-en'
  const source = direction === 'en-zh' ? row.en : row.zh
  const response = await request(config.endpoint, {
    method: 'POST', cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', signal,
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + config.token },
    body: JSON.stringify({ direction, source, draft: draft.trim() }),
  })
  if (response.status === 401) throw new Error('批改访问码不正确，请在首页检查设置。')
  if (!response.ok) {
    const code = await response.json().then(data => data?.error, () => null)
    const issues = {
      daily_limit: '今天的联网批改已达 100 次，明天可继续。',
      not_configured: '批改服务还没有配置 DeepSeek 密钥。',
      provider_key_format: '批改服务的 DeepSeek 密钥格式不正确。',
      provider_auth: 'DeepSeek 没有认可服务的密钥，请检查后端配置。',
      provider_balance: 'DeepSeek API 余额不足，请检查开放平台的余额。',
      provider_rate_limit: 'DeepSeek 暂时限流，请稍后再试。',
      provider_request: 'DeepSeek 没接受本次请求，请稍后再试。',
      quota_unavailable: '用量计数暂不可用，已暂停联网以避免超额。',
      provider_timeout: 'DeepSeek 没能及时返回结果。',
    }
    throw new Error('联网批改：' + (issues[code] ?? '服务暂不可用。') + ' 此处只显示离线结果。')
  }
  const data = await response.json()
  if (!validGrade(data)) throw new Error('未收到有效的联网批改结果。')
  return { state: data.verdict === 'correct' ? 'online-correct' :
    data.verdict === 'revise' ? 'online-revise' : 'uncertain', online: { feedback: data.feedback, suggestion: data.suggestion } }
}
