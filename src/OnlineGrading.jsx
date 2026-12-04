import { useEffect, useRef, useState } from 'react'
import { assessTranslation } from './translation.js'
import { playSound } from './sounds.js'
import { gradingConfig, onlineGrade, saveGradingConfig, validateConfig } from './online-grading.js'

export function useTranslationCheck() {
  const active = useRef(null)
  const [checking, setChecking] = useState(false)
  useEffect(() => () => { const pending = active.current; active.current = null; pending?.abort() }, [])
  async function check(row, draft, exam, setResult, options) {
    if (active.current) return
    let result = assessTranslation(row, draft, exam, options)
    const config = gradingConfig()
    if (config && ['uncertain', 'check'].includes(result.state) && draft.trim()) {
      const controller = new AbortController()
      active.current = controller
      setChecking(true)
      playSound('tap')
      const timer = setTimeout(() => controller.abort(), 15000)
      try {
        result = await onlineGrade(config, row, draft, exam, controller.signal)
      } catch (error) {
        result = { ...result, onlineError: controller.signal.aborted ? '联网批改超时。此处只显示离线检查结果。' :
          error.message.startsWith('批改') || error.message.startsWith('联网') || error.message.startsWith('未收到') ?
          error.message : '网络不可用。此处只显示离线检查结果。' }
      } finally { clearTimeout(timer) }
      if (active.current !== controller) return
      active.current = null
      setChecking(false)
    }
    playSound(['reference', 'equivalent', 'online-correct'].includes(result.state) ? 'correct' :
      result.state === 'online-revise' ? 'incorrect' : 'neutral')
    setResult(result)
  }
  return { check, checking }
}

export function OnlineGradingSettings() {
  const [config, setConfig] = useState(gradingConfig)
  const [note, setNote] = useState('')
  return <details className="panel online-settings">
    <summary>联网批改 · {config ? '已配置' : '未配置'}</summary>
    <p className="muted">离线无法判定时，仅通过你配置的服务器把当题原文和译文发给 DeepSeek，不上传学习记录。</p>
    <form onSubmit={event => {
      event.preventDefault()
      const values = new FormData(event.currentTarget)
      const next = validateConfig(values.get('endpoint'), values.get('token'))
      if (!next) return setNote('请检查 Workers 网址和访问码。')
      try { saveGradingConfig(next); setConfig(next); setNote('已保存到本机。下次检查译文时生效。') }
      catch { setNote('无法在此浏览器保存设置。') }
    }}>
      <label className="input-label" htmlFor="grader-url">批改服务网址</label>
      <input className="study-input" id="grader-url" name="endpoint" type="url" required defaultValue={config?.endpoint} />
      <label className="input-label" htmlFor="grader-token">专用访问码（不是 AI 平台密钥）</label>
      <input className="study-input" id="grader-token" name="token" type="password" required autoComplete="off"
        minLength={32} maxLength={128} />
      <div className="exercise-actions"><button className="primary" type="submit">保存设置</button>
        {config && <button className="secondary" type="button" onClick={event => {
          try { saveGradingConfig(null); event.currentTarget.form.reset(); setConfig(null); setNote('已关闭联网批改。') }
          catch { setNote('无法删除本机设置。') }
        }}>关闭联网批改</button>}</div>
    </form>
    {note && <p role="status">{note}</p>}
  </details>
}
