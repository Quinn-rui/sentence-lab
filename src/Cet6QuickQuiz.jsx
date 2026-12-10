import { useEffect, useRef, useState } from 'react'
import { accepts, advanceQuiz, makeRound, questions } from './cet6QuickQuiz.js'
import { playSound } from './sounds.js'
import './cet6QuickQuiz.css'

const modes = [['mixed', '混合'], ['reading', '只练阅读'], ['output', '只练写译']]
const labels = { reading: '阅读认义', writing: '写译默写', sentences: '句子填空' }
const init = queue => ({ queue, completed: 0, correct: 0, errors: [] })

export function Cet6QuickQuiz({ onHome }) {
  const [mode, setMode] = useState('mixed')
  const [quiz, setQuiz] = useState(null)
  const [answer, setAnswer] = useState('')
  const [feedback, setFeedback] = useState(null)
  const seen = useRef([])
  const title = useRef(null)
  const nextButton = useRef(null)
  const q = quiz?.queue[0]

  useEffect(() => { title.current?.focus() }, [q, quiz === null])
  useEffect(() => { if (feedback) nextButton.current?.focus() }, [feedback])

  function start(nextMode = mode, missed) {
    const queue = missed ?? makeRound(nextMode, seen.current)
    if (!missed) seen.current = queue.map(item => item.id)
    setQuiz({ ...init(queue), total: queue.length })
    setAnswer('')
    setFeedback(null)
  }

  function submit(value) {
    if (feedback || !value.trim()) return
    const ok = accepts(q, value)
    setAnswer(value)
    setFeedback(ok ? 'correct' : 'wrong')
    playSound(ok ? 'correct' : 'incorrect')
  }

  function next() {
    setQuiz(old => ({ ...old, ...advanceQuiz(old, feedback) }))
    setAnswer('')
    setFeedback(null)
  }

  if (!quiz) return <section className="panel cet6-quiz">
    <h2 ref={title} tabIndex="-1">选择练习范围</h2>
    <p className="muted">{questions.length} 道题，每轮随机抽 10 道。错题会在后面再出现一次。</p>
    <div className="segmented cet6-modes" aria-label="练习范围">
      {modes.map(([id, label]) => <button type="button" key={id} aria-pressed={mode === id} onClick={() => setMode(id)}>{label}</button>)}
    </div>
    <div className="exercise-actions"><button className="secondary" onClick={onHome}>回首页</button>
      <button className="primary" onClick={() => start()}>开始 10 题</button></div>
  </section>

  if (!q) {
    const unresolved = quiz.errors.filter(item => !item.recovered)
    return <section className="panel cet6-quiz">
      <h2 ref={title} tabIndex="-1">首答正确 {quiz.correct} / {quiz.total}</h2>
      <p className="muted">{quiz.errors.length ? '错题回练后还有 ' + unresolved.length + ' 题没记牢。' : '这轮没有错题。'}</p>
      {quiz.errors.length > 0 && <ul className="cet6-errors">{quiz.errors.map(item => <li key={item.id}>
        <span>{item.prompt}<br /><strong>{item.answers[0]}</strong></span><small>{item.recovered ? '已改对' : '待再练'}</small>
      </li>)}</ul>}
      <div className="exercise-actions"><button className="secondary" onClick={() => setQuiz(null)}>选择范围</button>
        {unresolved.length > 0 && <button className="secondary" onClick={() => start(mode, unresolved.map(({ recovered, ...item }) => item))}>再练错题</button>}
        <button className="primary" onClick={() => start()}>换一批 10 题</button></div>
    </section>
  }

  return <section className="panel cet6-quiz">
    <div className="progress-label"><span>{q.retry ? '错题回练 · ' : ''}{labels[q.kind]}</span><strong>{quiz.completed} / {quiz.total} 已答</strong></div>
    <div className="cet6-round-actions"><button type="button" className="secondary small" onClick={() => start()}>换一批 · 重开本轮</button></div>
    <progress value={quiz.completed} max={quiz.total} aria-label="首答进度" />
    <h2 ref={title} tabIndex="-1" className="cet6-prompt">{q.prompt}</h2>
    {q.kind === 'reading' ? <div className="cet6-options" role="group" aria-label="选择词义">
      {q.choices.map(choice => <button type="button" className="secondary cet6-option" key={choice} disabled={!!feedback}
        aria-pressed={feedback ? choice === answer : undefined} onClick={() => submit(choice)}>{choice}</button>)}
    </div> : <form onSubmit={e => { e.preventDefault(); submit(answer) }}>
      <label htmlFor="cet6-answer">{q.kind === 'sentences' ? '只写横线上的内容' : '写出英文表达'}</label>
      <input id="cet6-answer" autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} lang="en"
        value={answer} readOnly={!!feedback} onChange={e => setAnswer(e.target.value)} />
      {!feedback && <p className="muted cet6-hint">支持常见同义写法；不联网判定自由翻译。</p>}
      {!feedback && <div className="exercise-actions"><button className="primary" disabled={!answer.trim()}>检查答案</button></div>}
    </form>}
    {!feedback && <button type="button" className="secondary cet6-reveal" onClick={() => setFeedback('reveal')}>不会，查看答案</button>}
    {feedback && <div className="cet6-feedback" data-state={feedback}>
      <p role="status">{feedback === 'correct' ? '答对了。' : feedback === 'wrong' ? '再记一下。' : '参考答案：'} <strong>{q.answers[0]}</strong>
        {feedback === 'wrong' && q.kind === 'writing' && <small>如果你的写法合理但没被识别，可以选「我的译法也成立」。</small>}</p>
      <div className="exercise-actions">
        {feedback === 'wrong' && q.kind === 'writing' && <button className="secondary" onClick={() => setFeedback('correct')}>我的译法也成立</button>}
        <button type="button" ref={nextButton} className="primary" onClick={next}>继续</button>
      </div>
    </div>}
  </section>
}
