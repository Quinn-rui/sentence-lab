import { coachInput, coachOutput, imageBodyLimit } from './coach-contract.js'

const issues = {
  daily_limit: '今天的 AI 调用已达上限，明天继续。原句库仍可离线练习。',
  not_configured: '后端尚未配置 DeepSeek 密钥。',
  provider_auth: 'DeepSeek 未接受后端密钥。',
  provider_balance: 'DeepSeek API 余额不足。',
  provider_rate_limit: 'DeepSeek 正在限流，请稍后重试。',
  provider_request: 'DeepSeek 没接受这次请求，请稍后重试。',
  quota_unavailable: '暂时无法确认额度，已暂停联网。',
  output: 'AI 返回的结果不完整，请重试。',
  input: '题目、答案或图片超出限制。',
}
export async function requestCoach(config, payload, signal, request = fetch) {
  const data = coachInput(payload)
  if (!data) throw new Error('请检查题目、答案或图片的长度。')
  const response = await request(new URL('/coach', config.endpoint), {
    method: 'POST', cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', signal,
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + config.token },
    body: JSON.stringify(data),
  })
  if (response.status === 401) throw new Error('访问码不正确，请到首页检查联网设置。')
  if (response.status === 404) throw new Error('AI 教练服务还未部署，请稍后再试。')
  const body = await response.json().catch(() => null)
  if (!response.ok) throw new Error(issues[body?.error] ?? 'AI 服务暂不可用，请稍后再试。')
  const output = coachOutput(data.action, data.mode, body)
  if (!output) throw new Error('AI 返回的结果不完整，请重试。')
  return output
}

// Canvas re-encoding strips source metadata; never send the original file or its filename.
export async function photoForCoach(file) {
  if (!file || file.size > 20 * 1024 * 1024) throw new Error('请选一张不超过 20 MB 的单页照片。')
  const url = URL.createObjectURL(file)
  try {
    const bitmap = new Image()
    await new Promise((resolve, reject) => {
      bitmap.onload = resolve
      bitmap.onerror = () => reject(new Error('打不开这张照片，请改用 JPEG、PNG 或截图。'))
      bitmap.src = url
    })
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d', { alpha: false })
    if (!ctx || !bitmap.naturalWidth || !bitmap.naturalHeight) throw new Error('无法处理这张照片。')
    for (const [longSide, quality] of [[1800, .83], [1500, .76], [1200, .7]]) {
      const scale = Math.min(1, longSide / Math.max(bitmap.naturalWidth, bitmap.naturalHeight))
      canvas.width = Math.max(1, Math.round(bitmap.naturalWidth * scale))
      canvas.height = Math.max(1, Math.round(bitmap.naturalHeight * scale))
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      const image = canvas.toDataURL('image/jpeg', quality)
      if (image.length <= imageBodyLimit) return image
    }
    throw new Error('图片仍然太大，请裁剪到只保留作答区域。')
  } finally { URL.revokeObjectURL(url) }
}
