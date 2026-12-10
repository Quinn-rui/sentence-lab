import { useEffect, useRef, useState } from 'react'
import { ArrowRight, BookOpen, CalendarClock, Check, Volume2 } from 'lucide-react'
import { isDue, isNew } from './review.js'
import {
  choicesFor, clozeFor, correctParts, examDirection, mixedParts, mistakeKinds, nextStage,
  notePairs, repairFor, rotation, sentenceParts, stages, syntaxTip, transferFor,
} from './learning.js'
import { speakEnglish } from './speech.js'
import { Assessment } from './Assessment.jsx'
import { OnlineGradingSettings, useTranslationCheck } from './OnlineGrading.jsx'
import { assessCloze } from './translation.js'
import { playSound } from './sounds.js'

const pendingMistakes = (row) => (row.mistakes ?? []).filter(item => item.pending)

export function Dashboard({ rows, exam, now, navigate }) {
  const fresh = rows.filter(isNew).length
  const due = rows.filter(row => isDue(row, now)).length
  const mistakes = rows.flatMap(pendingMistakes).length
  return <>
    <div className="page-header">
      <div><span className="edition">SENTENCE LAB · 2.3.1</span><h1>今天想练什么？</h1>
        <p>{exam} · {examDirection(exam)}。先学会一句，再把它变成自己会用的表达。</p></div>
      <div className="page-emblem"><BookOpen size={34} aria-hidden="true" /></div>
    </div>
    <dl className="metrics dashboard-metrics">
      <div><dt>下一组新句</dt><dd>{Math.min(5, fresh)}</dd></div>
      <div><dt>待复习</dt><dd>{due}</dd></div>
      <div><dt>已进入复习</dt><dd>{rows.length - fresh}</dd></div>
    </dl>
    <div className="home-cards">
      <section className="panel home-card home-primary"><BookOpen aria-hidden="true" /><h2>学习新句</h2>
        <p>从看懂到独立翻译。学一组，多句交替，有困难就把提示加回来。</p>
        <button className="primary" onClick={() => navigate('learn')}>开始学新句 <ArrowRight size={18} /></button></section>
      <section className="panel home-card"><CalendarClock aria-hidden="true" /><h2>智能复习</h2>
        <p>只练到期的句子。用原有 FSRS 排程，把时间花在快忘记的内容上。</p>
        <button className="secondary" onClick={() => navigate('practice')}>去复习 <ArrowRight size={18} /></button></section>
    </div>
    <section className="panel weak-entry"><div><h2>词块错题</h2><p className="muted">待补 {mistakes} 项 · 单独练，不改复习排程</p></div>
      <button className="secondary" onClick={() => navigate('mistakes')}>去巩固</button></section>
    {exam === '六级' && <section className="panel weak-entry"><div><h2>六级词汇快测</h2>
      <p className="muted">每轮 10 题 · 随机换题 · 错题回练</p></div>
      <button className="secondary" onClick={() => navigate('cet6-quick')}>去测词汇 <ArrowRight size={16} aria-hidden="true" /></button></section>}
    <OnlineGradingSettings />
  </>
}

function tasksFor(rows, mode) {
  if (mode === 'learn') return rows.filter(isNew).slice(0, 5).map(row => ({ id: row.id, rowId: row.id, stage: 0 }))
  return rows.flatMap(row => pendingMistakes(row).map((item, i) => ({
    id: `${row.id}:${i}`, rowId: row.id, stage: item.kind === 'order' ? 4 : item.kind === 'meaning' ? 2 : 3, item,
  }))).slice(0, 20)
}

export function LearnSession({ rows, exam, mode, busy, onError, onHome, onGraduate, onMistake }) {
  const [queue, setQueue] = useState(() => tasksFor(rows, mode))
  const [completed, setCompleted] = useState(0)
  const [round, setRound] = useState(0)
  const [extras, setExtras] = useState([])
  const target = queue[0]
  const row = rows.find(item => item.id === target?.rowId)
  const targeted = mode === 'mistakes'
  const nextGroup = tasksFor(rows, mode)
  const canContinue = nextGroup.length > 0
  function step(stage, count = false) {
    setQueue(before => rotation(before, target, stage))
    setRound(value => value + 1)
    if (count) setCompleted(value => value + 1)
  }

  if (!target && extras.length) return <Transfer key={extras[0].id} item={extras[0]} onError={onError} close={() => setExtras(items => items.slice(1))} />

  if (!row || (!targeted && !isNew(row))) {
    if (target) return <div className="panel empty"><h2>这句已在其他页面更新</h2>
      <button className="primary" onClick={() => step(6)}>继续下一项</button></div>
    return <div className="panel empty"><span className="empty-icon"><Check size={26} /></span>
      <h2>{completed ? `本组完成 ${completed} ${targeted ? '项' : '句'}` : targeted ? '还没有待补的词块' : '这个范围没有新句了'}</h2>
      <p>{targeted ? '词块练对后会从待补清单移除。' : '学过的句子会在到期时出现在智能复习里。'}</p>
      <div className="exercise-actions">
        <button className="secondary" onClick={onHome}>回首页</button>
        {canContinue && <button className="primary" onClick={() => { setCompleted(0); setQueue(nextGroup) }}>开始下一组</button>}
      </div></div>
  }

  return <LearningCard key={round} exam={exam} row={row} rows={rows} task={target} busy={busy} remaining={queue.length}
    completed={completed} onError={onError} targeted={targeted}
    onAdvance={step}
    onAnswer={async ({ ok, phrase, kind, stage }) => {
      const item = target.item
      if (targeted) {
        if (ok && stage === target.stage) {
          if (await onMistake(row, item.phrase, item.kind, true)) step(6, true)
        } else if (!ok) {
          if (await onMistake(row, item.phrase, item.kind, false)) {
            setQueue(before => rotation(before, { ...target, stage: target.stage, showHelp: false }, target.stage))
            setRound(value => value + 1)
          }
        }
      } else if (ok) step(stage)
      else if (await onMistake(row, phrase, kind, false)) step(stage)
    }}
    onOutputMiss={async (phrase, stage) => {
      if (!phrase || await onMistake(row, phrase, 'spelling', false)) step(stage)
    }}
    onGraduate={async (variant) => {
      if (await onGraduate(row, 3, variant)) {
        const item = exam === '六级' && transferFor(row)
        if (item) setExtras(items => [...items, { ...item, id: row.id }])
        step(6, true)
      }
    }} />
}

function LearningCard({ exam, row, rows, task, busy, targeted, remaining, completed, onError, onAdvance, onAnswer, onGraduate, onOutputMiss }) {
  const { stage } = task
  const [response, setResponse] = useState('')
  const [weak, setWeak] = useState('')
  const [feedback, setFeedback] = useState(null)
  const [assessment, setAssessment] = useState(null)
  const { check, checking } = useTranslationCheck()
  const [remember, setRemember] = useState(false)
  const revealed = assessment !== null
  const [hint, setHint] = useState(Boolean(task.showHelp))
  const [selected, setSelected] = useState([])
  const ref = useRef(null)
  const parts = sentenceParts(row.en)
  const [order] = useState(() => mixedParts(parts))
  const choices = choicesFor(row, rows, task.item?.phrase)
  const cloze = clozeFor(row, task.item?.phrase)
  const simpleTarget = targeted && ((stage === 2 && (!choices || choices.target.en !== task.item.phrase)) || (stage === 4 && parts.length < 2) ||
    (task.item.kind === 'spelling' && !row.en.toLowerCase().includes(task.item.phrase.toLowerCase())))
  const activeStage = simpleTarget ? 3 : stage
  const clozeAnswer = simpleTarget ? task.item.phrase : cloze.answer
  const next = nextStage(stage, Boolean(choices), parts.length > 1)
  const repair = repairFor(stage, Boolean(choices), parts.length > 1)
  const simpleHint = notePairs(row).find(item => item.en === clozeAnswer)?.zh
  const prompt = activeStage === 5 && exam === '六级' ? row.zh : row.en

  useEffect(() => { ref.current?.focus({ preventScroll: true }) }, [])

  function judge(ok, answer, option) {
    playSound(ok ? 'correct' : 'incorrect')
    setFeedback({ ok, answer, option })
  }

  function confirm() {
    const kind = activeStage === 2 ? 'meaning' : activeStage === 4 ? 'order' : 'spelling'
    const phrase = activeStage === 2 ? choices.target.en : activeStage === 4 ? row.en : clozeAnswer
    if (targeted && feedback.ok && hint) {
      setHint(false); setFeedback(null); setResponse(''); setSelected([])
      return
    }
    void onAnswer({ ok: feedback.ok, phrase, kind, stage: targeted ? stage : feedback.ok ? next : repair })
  }

  return <article className="panel exercise learn-card">
    <div className="prompt-block">
      <div className="card-meta"><span className="topic-tag">{row.topic}</span><span className="card-state">{examDirection(exam)}</span></div>
      <h2 ref={ref} tabIndex={-1}>{targeted ? mistakeKinds[task.item.kind] + '巩固' : stages[stage]}</h2>
      {!targeted && <progress value={stage + 1} max={stages.length} aria-label={`学习阶段 ${stage + 1} / ${stages.length}`} />}
    </div>
    <div className="exercise-body learn-body">
      {activeStage <= 1 && <>
        <p className="study-sentence" lang="en">{row.en}</p><p>{row.zh}</p>
        <button className="secondary small" data-sound="off" onClick={() => speakEnglish(row.en, onError)}><Volume2 size={17} />朗读</button>
        {activeStage === 1 && <>
          {row.notes && <div className="hint-box"><strong>重点词块</strong><ul>{row.notes.split(/[；;\n]+/).filter(Boolean).map((item, i) => <li key={i}>{item.trim()}</li>)}</ul></div>}
          <div className="hint-box"><strong>句式提示</strong><p>{syntaxTip(row.en)}</p></div>
        </>}
        <div className="exercise-actions">
          <button className="text-button" onClick={() => onAdvance(5)}>这句熟悉，直接输出</button>
          <button className="primary" onClick={() => onAdvance(next)}>继续学习</button>
        </div>
      </>}
      {activeStage === 2 && choices && <>
        <p className="study-sentence" lang="en">{choices.target.en}</p>
        <p>选出这个词块的意思。</p>
        {hint && !feedback && <p className="muted">结合本句语境：{row.zh}</p>}
        <div className="choice-grid">{choices.options.map(option =>
          <button key={option} className={`secondary ${feedback ? (option === feedback.answer ? 'choice-correct' : option === feedback.option ? 'choice-miss' : '') : ''}`} data-sound="off" disabled={Boolean(feedback)} onClick={() => judge(option === choices.target.zh, choices.target.zh, option)}>{option}</button>)}</div>
      </>}
      {activeStage === 3 && <form onSubmit={event => {
        event.preventDefault()
        if (!feedback && response.trim()) judge(assessCloze(clozeAnswer, response, !targeted), clozeAnswer)
      }}>
        {simpleTarget ? <p>根据中文句意，写出曾卡住的英文词块。{hint && <strong> {clozeAnswer}</strong>}</p>
          : <p className="study-sentence" lang="en">{cloze.prefix}<span className="blank">[ … ]</span>{cloze.suffix}</p>}
        <p className="muted">{simpleTarget ? (simpleHint ?? row.zh) : cloze.hint ? `提示：${cloze.hint}` : `中文：${row.zh}`}</p>
        {!simpleTarget && hint && !feedback && <p className="muted">开头：{clozeAnswer.slice(0, 2)}…</p>}
        <label className="input-label" htmlFor="cloze">你的答案</label>
        <input id="cloze" className="study-input" autoCapitalize="off" autoComplete="off" spellCheck={false}
          readOnly={Boolean(feedback)} value={response} maxLength={500} onChange={event => setResponse(event.target.value)} />
        {!feedback && <div className="exercise-actions">
          <button type="button" className="text-button" onClick={() => setHint(true)}>给点提示</button>
          <button className="primary" data-sound="off" disabled={!response.trim()}>检查填空</button>
        </div>}
      </form>}
      {activeStage === 4 && <>
        <p>{row.zh}</p><p className="muted">点选英文词块，按原句排序。点已选词块可以撤回。</p>
        {hint && !feedback && <p className="muted" lang="en">开头：{parts[0]}</p>}
        <div className="tiles selected-tiles" aria-label="已选词块">
          {selected.length ? selected.map(id => <button key={id} lang="en" className="secondary" disabled={Boolean(feedback)}
            onClick={() => setSelected(value => value.filter(item => item !== id))}>{parts[id]}</button>) : <span className="muted">词块会出现在这里</span>}
        </div>
        <div className="tiles" aria-label="备选词块">{order.filter(id => !selected.includes(id)).map(id =>
          <button key={id} lang="en" className="secondary" disabled={Boolean(feedback)} onClick={() => setSelected(value => [...value, id])}>{parts[id]}</button>)}</div>
        {!feedback && <div className="exercise-actions">
          <button className="text-button" onClick={() => setHint(true)}>给点提示</button>
          <button className="primary" data-sound="off" disabled={selected.length !== parts.length} onClick={() =>
            judge(correctParts(parts, selected), row.en)}>检查顺序</button></div>}
      </>}
      {activeStage < 5 && feedback && <>
        <div className={`learn-feedback ${feedback.ok ? 'good' : 'again'}`} role="status">
          <strong>{feedback.ok ? '答对了' : '差一点'}</strong><p>{feedback.answer}</p>
        </div>
        <div className="exercise-actions"><button className="primary" disabled={busy} onClick={confirm}>
          {feedback.ok ? (targeted && hint ? '去掉提示再试' : '继续') : targeted ? '稍后再练这项' : '先退一步，再回来'}</button></div>
      </>}
      {activeStage === 5 && <>
        <p className="study-sentence" lang={exam === '考研' ? 'en' : 'zh'}>{prompt}</p>
        <label className="input-label" htmlFor="learn-output">你的译文</label>
        <textarea id="learn-output" rows={4} value={response} readOnly={revealed || checking} maxLength={4000}
          autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false} onChange={event => setResponse(event.target.value)} />
        {revealed && <Assessment row={row} result={assessment} exam={exam} onError={onError} />}
        {assessment?.state === 'uncertain' && response.trim().length <= 2000 && (row.variants?.length ?? 0) < 30 &&
          <label className="remember-variant"><input type="checkbox" checked={remember} onChange={event => setRemember(event.target.checked)} />
            我核对过，这个译法也对。下次自动认可。</label>}
        {revealed && exam === '六级' && notePairs(row).length > 0 && <label className="review-weak">如果没答出来，可以标记卡住的词块
          <select value={weak} onChange={event => setWeak(event.target.value)}>
            <option value="">不标记</option>
            {[...new Set(notePairs(row).map(item => item.en))].map(phrase => <option key={phrase}>{phrase}</option>)}
          </select></label>}
        <div className="exercise-actions">
          {!revealed ? <>
            <button className="secondary" onClick={() => onAdvance(repair)}>还不会，回到辅助练习</button>
            <button className="primary" data-sound="off" disabled={checking || !response.trim()} onClick={() => check(row, response, exam, setAssessment)}>{checking ? '正在联网批改…' : '检查译文'}</button>
          </> : <>
            {assessment.state !== 'reference' && <button className="text-button" disabled={busy} onClick={() => { setAssessment(null); setRemember(false) }}>修改后再检查</button>}
            <button className="secondary" disabled={busy} onClick={() => onOutputMiss(weak, repair)}>还不熟，继续练</button>
            <button className="primary" disabled={busy || assessment.state === 'online-revise'} onClick={() => onGraduate(remember ? response : undefined)}>已独立答出，加入复习</button>
          </>}
        </div>
      </>}
    </div>
    <div className="exercise-footer">
      <span role="status">本组完成 {completed} · 待练 {remaining}</span>
      {remaining > 1 && !targeted && <button className="text-button" disabled={busy} onClick={() => onAdvance(stage)}>先练下一句</button>}
    </div>
  </article>
}

function Transfer({ item, close, onError }) {
  const [draft, setDraft] = useState('')
  const [result, setResult] = useState(null)
  const { check, checking } = useTranslationCheck()
  const shown = result !== null
  const [hint, setHint] = useState(false)
  return <article className="panel exercise learn-card">
    <div className="prompt-block"><div className="card-state">加练 · 不计入排程</div><h2>换个情境试一下</h2></div>
    <div className="exercise-body learn-body">
      <p className="study-sentence">{item.zh}</p>
      <label className="input-label" htmlFor="transfer">试着用刚学的表达</label>
      <textarea id="transfer" value={draft} readOnly={shown || checking} onChange={event => setDraft(event.target.value)} rows={3} maxLength={4000} />
      {hint && <p className="muted">{item.clue}</p>}
      {shown && <Assessment row={item} result={result} exam="六级" onError={onError} transfer />}
      <div className="exercise-actions">
        <button className="text-button" onClick={close}>{shown ? '回到本组' : '暂时跳过'}</button>
        {!hint && !shown && <button className="secondary" onClick={() => setHint(true)}>提示</button>}
        {!shown && <button className="primary" data-sound="off" disabled={checking || !draft.trim()} onClick={() => check(item, draft, '六级', setResult, { transfer: true })}>{checking ? '正在联网批改…' : '检查译文'}</button>}
      </div>
    </div>
  </article>
}
