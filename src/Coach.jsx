import { useEffect, useRef, useState } from 'react'
import { gradingConfig, onlineGrade } from './online-grading.js'
import { coachModes, coachWordRange } from './coach-contract.js'
import { photoForCoach, requestCoach } from './coach-api.js'
import { playSound } from './sounds.js'

const labels = { sentence: '单句练习', essay: '整篇作文', passage: '段落翻译' }
const resultLabels = { correct: '符合要求', revise: '建议修改', uncertain: '需要核对' }
const empty = { prompt: '', focus: '', draft: '', result: null, custom: false, photo: false }
const key = (exam, mode) => 'sentence-lab-coach-v1:' + exam + ':' + mode
function load(k, defaultValue) {
  try { return JSON.parse(localStorage.getItem(k)) ?? defaultValue } catch { return defaultValue }
}
function save(k, value) {
  try { localStorage.setItem(k, JSON.stringify(value)); return true } catch { return false }
}

export function Coach({ exam, onHome }) {
  const [mode, setMode] = useState('sentence')
  return <>
    <div className="coach-tabs segmented" aria-label="题型">
      {coachModes.map(id => <button key={id} aria-pressed={mode === id} onClick={() => setMode(id)}>{labels[id]}</button>)}
    </div>
    <CoachPractice key={exam + ':' + mode} exam={exam} mode={mode} onHome={onHome} />
  </>
}

function CoachPractice({ exam, mode, onHome }) {
  const [state, setState] = useState(() => load(key(exam, mode), empty))
  const [topic, setTopic] = useState('')
  const [wanted, setWanted] = useState('')
  const [busy, setBusy] = useState('')
  const [promptShown, setPromptShown] = useState(0)
  const [note, setNote] = useState('')
  const [gradeError, setGradeError] = useState('')
  const [error, setError] = useState('')
  const [storageOK, setStorageOK] = useState(true)
  const [useRecent, setUseRecent] = useState(true)
  const [photoData, setPhotoData] = useState('')
  const active = useRef(null)
  const input = useRef(null)
  const resultRegion = useRef(null)
  const buttonStatus = useRef(null)
  const promptRegion = useRef(null)
  const config = gradingConfig()
  const logKey = key(exam, mode + ':log')
  const [log, setLog] = useState(() => load(logKey, []))
  const recentKey = key(exam, 'structures')
  const recent = load(recentKey, [])
  const { prompt, focus, draft, result, custom, photo } = state
  const direction = mode === 'essay' ? '英文写作' : exam === '六级' ? '中译英' : '英译汉'
  useEffect(() => () => { active.current?.abort(); active.current = null }, [])
  useEffect(() => { if (result) resultRegion.current?.focus() }, [result])
  useEffect(() => {
    if (promptShown) promptRegion.current?.scrollIntoView({ block: 'center' })
  }, [promptShown])
  useEffect(() => {
    if (error) buttonStatus.current?.scrollIntoView({ block: 'nearest' })
  }, [error])
  function write(next) {
    setState(next)
    setStorageOK(save(key(exam, mode), next))
  }
  function stopGrade() {
    const ctl = active.current
    if (!ctl || busy !== '批改中…') return
    active.current = null
    setBusy('')
    setGradeError('已停止等待。答案仍在，可以手动重试。')
    ctl.abort()
  }
  async function run(label, work) {
    if (active.current) return
    const ctl = new AbortController()
    const grading = label === '批改中…'
    const report = grading ? setGradeError : setError
    active.current = ctl
    setBusy(label); setError(''); setGradeError(''); setNote('')
    const timer = setTimeout(() => {
      if (active.current === ctl) {
        active.current = null
        setBusy('')
        report(grading ? '批改超时。答案仍在，可以手动重试。' : '等候超时，可以手动重试。')
      }
      ctl.abort()
    }, grading && mode === 'sentence' ? 30000 : 55000)
    try {
      const finish = await work(ctl.signal)
      if (active.current === ctl) finish?.()
    } catch (e) {
      if (active.current !== ctl) return
      report(e instanceof TypeError ? '网络暂不可用。请检查网络后重试。' : e.message)
    } finally {
      clearTimeout(timer)
      if (active.current === ctl) { active.current = null; setBusy('') }
    }
  }
  function send(payload, signal) {
    if (!config) throw new Error('请先到首页设置联网批改。')
    return requestCoach(config, { ...payload, exam, mode }, signal)
  }
  function start(q, f, isCustom = false, revealPrompt = false) {
    setPhotoData('')
    write({ ...empty, prompt: q, focus: f, custom: isCustom })
    if (revealPrompt) setPromptShown(count => count + 1)
    else requestAnimationFrame(() => input.current?.focus())
  }
  function replaceOK() {
    return !!result || !draft.trim() || window.confirm('当前未交卷的答案会被替换。确定换题？')
  }
  function generate() {
    if (!config) {
      setError('AI 出题尚未连接。请去首页检查「联网批改」设置。')
      return
    }
    if (!replaceOK()) return
    void run('出题中…', async signal => {
      const data = await send({ action: 'generate', topic, focus: mode === 'sentence' ? wanted : '', recent: mode !== 'sentence' && useRecent ? recent : [] }, signal)
      return () => start(data.prompt, data.focus, false, true)
    })
  }
  function submit(event) {
    event.preventDefault()
    if (!prompt.trim() || !draft.trim()) return
    if (/\[看不清\]/.test(draft)) { setError('请先核对并替换答案里的 [看不清]。'); return }
    void run('批改中…', async signal => {
      const data = await send({ action: 'grade', prompt, draft, focus }, signal)
      return () => {
        write({ ...state, result: data, photo: false })
        const previous = log.filter(entry => entry.prompt !== prompt || entry.draft !== draft)
        const nextLog = [{ prompt, draft, result: data }, ...previous].slice(0, 8)
        setLog(nextLog)
        save(logKey, nextLog)
        if (mode === 'sentence' && data.verdict !== 'uncertain') {
          save(recentKey, [...new Set([data.focus, ...recent])].slice(0, 3))
        }
        playSound(data.verdict === 'correct' ? 'correct' : data.verdict === 'revise' ? 'incorrect' : 'neutral')
      }
    })
  }
  function submitBasic() {
    if (!config || mode !== 'sentence' || !prompt.trim() || !draft.trim()) return
    void run('批改中…', async signal => {
      const grade = await onlineGrade(config, { zh: prompt, en: prompt }, draft, exam, signal)
      const data = {
        verdict: grade.state === 'online-correct' ? 'correct' : grade.state === 'online-revise' ? 'revise' : 'uncertain',
        ...grade.online, points: [], focus: '', variant: '', basic: true,
      }
      return () => {
        write({ ...state, result: data, photo: false })
        const nextLog = [{ prompt, draft, result: data }, ...log.filter(entry => entry.prompt !== prompt || entry.draft !== draft)].slice(0, 8)
        setLog(nextLog)
        save(logKey, nextLog)
        playSound(data.verdict === 'correct' ? 'correct' : data.verdict === 'revise' ? 'incorrect' : 'neutral')
      }
    })
  }
  function choosePhoto(event) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file) return
    setPhotoData('')
    void run('正在处理照片…', async () => {
      const image = await photoForCoach(file)
      return () => setPhotoData(image)
    })
  }
  function transcribe() {
    if (!photoData || (draft.trim() && !window.confirm('识别文本会替换输入框里的答案。确定继续？'))) return
    void run('正在识别手写…', async signal => {
      const data = await send({ action: 'transcribe', image: photoData }, signal)
      return () => {
        setPhotoData('')
        write({ ...state, draft: data.text, photo: true, result: null })
        setNote('转写完成。请对照原稿核对文字和标点，再交卷。')
        requestAnimationFrame(() => input.current?.focus())
      }
    })
  }

  return <section className="panel coach-panel">
    <header><h2>{labels[mode]} <small className="muted">· {direction}</small></h2>
      <p className="muted">{mode === 'sentence' ? '先自己翻译。交卷后看具体反馈，再用同一个结构换句话练。' : '用自己会的表达完成一整题。先写完，再一次性提交批改。'}</p></header>
    {!config && <p className="hint-box">AI 教练需要联网。<button type="button" className="text-button" onClick={onHome}>去首页设置</button></p>}
    <div className="coach-controls">
      <label>出题主题（可选）<input className="study-input" placeholder="例如：科技创新、校园生活" maxLength={80} value={topic} disabled={!!busy} onChange={e => setTopic(e.target.value)} /></label>
      {mode === 'sentence' && <label>想练的结构（可选）<input className="study-input" placeholder="例如：not only … but also …" maxLength={100} value={wanted} disabled={!!busy} onChange={e => setWanted(e.target.value)} /></label>}
    </div>
    {mode !== 'sentence' && recent.length > 0 && <label className="coach-check"><input type="checkbox" checked={useRecent} disabled={!!busy} onChange={e => setUseRecent(e.target.checked)} />
      用最近练过的句型出题：{recent.join('、')}</label>}
    <div className="exercise-actions">
      <button type="button" className="primary" disabled={!!busy} aria-busy={busy === '出题中…'} onClick={generate}>
        {busy === '出题中…' ? '正在出题…' : prompt ? 'AI 换一题' : 'AI 出题'}
      </button>
      <button type="button" className="secondary" disabled={!!busy} onClick={() => { if (replaceOK()) start('', '', true) }}>用我自己的题</button>
    </div>
    <div ref={buttonStatus}>
      {busy && busy !== '批改中…' && <p role="status">{busy === '出题中…' ? '正在联系 AI 出题，请稍候。' : busy}</p>}
      {note && <p role="status">{note}</p>}
      {error && <p role="alert" className="notice error">{error}</p>}
    </div>
    <p className="muted coach-disclosure">AI 生成的是模拟练习，不是真题或押题。出题和交卷时会把相关题目、答案或所选句型发送至 DeepSeek；不上传整份句库和复习记录。</p>
    {(prompt || custom) && <form onSubmit={submit} className="coach-form">
      {custom ? <label>题目<textarea rows={3} maxLength={2400} value={prompt} readOnly={!!busy} placeholder="粘贴作文要求或要翻译的原文"
        onChange={e => write({ ...state, prompt: e.target.value, result: null })} /></label> :
        <div ref={promptRegion} className="hint-box coach-prompt"><strong>题目</strong><p>{prompt}</p></div>}
      {coachWordRange(mode, exam) && !custom && <p className="muted">练习篇幅：{coachWordRange(mode, exam)}</p>}
      <label>{photo ? '核对照片转写后的答案' : '你的答案'}<textarea ref={input} rows={mode === 'sentence' ? 4 : 9} maxLength={mode === 'sentence' ? 900 : 4000}
        value={draft} placeholder={direction === '英译汉' ? '输入你的中文译文…' : 'Write your answer here…'} readOnly={!!busy}
        onChange={e => write({ ...state, draft: e.target.value, result: null })} /></label>
      {photo && <p className="hint-box">请对照原稿确认。看不清的地方请手动补上，系统不会直接给照片打分。</p>}
      <div className="exercise-actions">
        <button type="submit" className="primary" data-sound="off" aria-busy={busy === '批改中…'} disabled={!!busy || !config || !draft.trim() || !prompt.trim()}>{busy === '批改中…' ? '正在批改…' : '交卷并批改'}</button>
        {busy === '批改中…' && <button type="button" className="secondary" onClick={stopGrade}>停止等待</button>}
      </div>
      {busy === '批改中…' && <p role="status">正在等待 AI 批改。{mode === 'sentence' ? '最多等 30 秒。' : '最多等 55 秒。'}</p>}
      {gradeError && <p role="alert" className="notice error">{gradeError}</p>}
      {mode === 'sentence' && gradeError.includes('结果不完整') && <div className="exercise-actions">
        <button type="button" className="secondary" disabled={!!busy || !config || !draft.trim() || !prompt.trim()} onClick={submitBasic}>只批改这句（不出下一题）</button>
      </div>}
      {mode !== 'sentence' && <details className="coach-photo" open={photoData ? true : undefined}>
        <summary>上传手写照片</summary>
        <p className="muted">一张一页。请裁掉姓名、学号等个人信息。只有点「发送并转写」才会把压缩照片发给 DeepSeek；应用不保存照片。</p>
        <label>选取照片 <input type="file" accept="image/*" disabled={!config || !!busy} onChange={choosePhoto} /></label>
        {photoData && <>
          <img className="coach-preview" src={photoData} alt="等待转写的手写答案预览" />
          <div className="exercise-actions">
            <button type="button" className="secondary" disabled={!!busy} onClick={transcribe}>发送并转写</button>
            <button type="button" className="text-button" disabled={!!busy} onClick={() => setPhotoData('')}>移除照片</button>
          </div>
        </>}
      </details>}
    </form>}
    {!storageOK && <p role="alert">此浏览器未能保存草稿，离开页面前请复制答案。</p>}
    {result && <section className="hint-box coach-result" ref={resultRegion} tabIndex={-1} aria-label="批改结果">
      <h3>{resultLabels[result.verdict]} <small className="muted">· {result.basic ? '仅批改本句' : 'AI 反馈'}</small></h3>
      <p>{result.feedback}</p>
      {result.points.length > 0 && <ul>{result.points.map((point, i) => <li key={i}>{point}</li>)}</ul>}
      {result.suggestion && <p><strong>参考改法：</strong>{result.suggestion}</p>}
      {result.focus && <p><strong>可以复用的结构：</strong>{result.focus}</p>}
      {result.variant && <button type="button" disabled={!!busy} className="primary" onClick={() => start(result.variant, result.focus)}>用同一结构练下一句</button>}
    </section>}
    {log.length > 0 && <details className="coach-photo">
      <summary>本机最近批改（{log.length}）</summary>
      {log.map((entry, i) => <details className="hint-box coach-result" key={i}>
        <summary>{entry.prompt.slice(0, 70)}{entry.prompt.length > 70 ? '…' : ''}</summary>
        <p><strong>你的答案：</strong>{entry.draft}</p>
        <p><strong>{resultLabels[entry.result.verdict]}：</strong>{entry.result.feedback}</p>
        {entry.result.points.length > 0 && <ul>{entry.result.points.map((point, j) => <li key={j}>{point}</li>)}</ul>}
        {entry.result.suggestion && <p><strong>参考改法：</strong>{entry.result.suggestion}</p>}
      </details>)}
    </details>}
  </section>
}
