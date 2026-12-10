import { createContext, useContext, useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import {
  BookOpen, Bookmark, CalendarClock, Check, ChevronDown, CircleAlert, CloudDownload,
  Database, Download, Eye, FileUp, GraduationCap, Lightbulb, Pencil, Plus, Search,
  Target, Trash2, Volume2, VolumeX,
} from 'lucide-react'
import {
  dates, intervalLabel, isDue, isNew, queueFor, ratings, scheduler, statusNames,
} from './review.js'
import {
  deleteSentence, downloadBackup, getRestoreSnapshot, loadSentences, mergeBackup, readBackup,
  recordReview, recordMistake, restoreBackup, saveSentence,
} from './storage.js'
import { Dashboard, LearnSession } from './Learn.jsx'
import { examDirection, notePairs } from './learning.js'
import { Coach } from './Coach.jsx'
import { Assessment } from './Assessment.jsx'
import { Cet6QuickQuiz } from './Cet6QuickQuiz.jsx'
import { useTranslationCheck } from './OnlineGrading.jsx'
import { playSound, setSoundsEnabled, soundsEnabled } from './sounds.js'
import './style.css'

const MessageContext = createContext(null)

function App() {
  const [rows, setRows] = useState(null)
  const [page, setPage] = useState('home')
  const [exam, setExam] = useState('六级')
  const [topic, setTopic] = useState('')
  const [now, setNow] = useState(() => new Date())
  const [message, setMessage] = useState(null)
  const [busy, setBusy] = useState(false)
  const [soundOn, setSoundOn] = useState(soundsEnabled)
  const [updateAvailable, setUpdateAvailable] = useState(false)
  const [offlineReady, setOfflineReady] = useState(false)
  const pending = useRef(false)
  const channel = useRef(null)
  const applyUpdate = useRef(null)

  const refresh = useCallback(async () => {
    try {
      setRows(await loadSentences())
      setNow(new Date())
    } catch (error) {
      setMessage({ error: true, text: `无法读取本地句库。请允许浏览器存储后重试。(${error.message})` })
    }
  }, [])

  useEffect(() => {
    void refresh()
    const timer = setInterval(() => setNow(new Date()), 1000)
    const visible = () => { if (!document.hidden) void refresh() }
    if ('BroadcastChannel' in window) {
      channel.current = new BroadcastChannel('sentence-lab-data')
      channel.current.onmessage = refresh
    }
    document.addEventListener('visibilitychange', visible)
    const tapSound = (event) => {
      const button = event.target?.closest?.('button')
      if (button && !button.disabled && button.dataset.sound !== 'off') playSound('tap')
    }
    document.addEventListener('click', tapSound, true)
    applyUpdate.current = registerSW({
      immediate: true,
      onNeedRefresh: () => setUpdateAvailable(true),
      onOfflineReady: () => setOfflineReady(true),
    })
    return () => {
      clearInterval(timer)
      channel.current?.close()
      document.removeEventListener('visibilitychange', visible)
      document.removeEventListener('click', tapSound, true)
    }
  }, [refresh])

  async function run(action, success, change = true) {
    if (pending.current) return false
    pending.current = true
    setBusy(true)
    setMessage(null)
    try {
      await action()
      if (change) {
        await refresh()
        channel.current?.postMessage('changed')
      }
      if (success) setMessage({ text: success })
      return true
    } catch (error) {
      if (change) await refresh()
      setMessage({ error: true, text: error.message })
      return false
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  const examRows = (rows ?? []).filter((row) => exam === '考研' ? row.topic.startsWith('考研·') : !row.topic.startsWith('考研·'))
  const topics = [...new Set(examRows.map((row) => row.topic))]
  const filter = topics.includes(topic) ? topic : ''
  const selected = examRows.filter((row) => !filter || filter === row.topic)
  const nav = [
    { id: 'home', label: '首页', Icon: Target },
    { id: 'coach', label: 'AI教练', Icon: Lightbulb },
    { id: 'library', label: '句库', Icon: BookOpen },
    { id: 'backup', label: '数据', Icon: Database },
  ]

  function navigate(id) {
    if (id === page) return
    setPage(id)
    setMessage(null)
    window.scrollTo(0, 0)
  }

  const onError = (text) => setMessage({ error: true, text })
  return <>
    <header className="topbar">
      <div className="top-inner">
        <button className="brand" onClick={() => navigate('home')} aria-label="Sentence Lab 首页">
          <span className="brand-mark"><BookOpen size={22} aria-hidden="true" /></span>
          <span>Sentence<span className="brand-accent">Lab.</span></span>
        </button>
        <button className="secondary small sound-switch" type="button" data-sound="off"
          aria-label="练习音效" aria-pressed={soundOn} onClick={() => {
            setSoundsEnabled(!soundOn); setSoundOn(!soundOn)
            if (!soundOn) playSound('tap')
          }}>{soundOn ? <Volume2 size={17} aria-hidden="true" /> : <VolumeX size={17} aria-hidden="true" />}<span>音效</span></button>
        <nav aria-label="主导航">
          {nav.map(({ id, label, Icon }) => <button key={id} className={(page === id || (id === 'home' && ['learn', 'practice', 'mistakes', 'cet6-quick'].includes(page))) ? 'active' : ''}
            aria-current={page === id ? 'page' : undefined} onClick={() => navigate(id)}>
            <Icon size={18} aria-hidden="true" />{label}
          </button>)}
        </nav>
      </div>
    </header>
    <MessageContext.Provider value={message}>
    <main className="shell">
      {!['backup', 'cet6-quick'].includes(page) && <div className="practice-tools"><div className="segmented" aria-label="考试模式">{['六级', '考研'].map((item) => <button key={item} aria-pressed={exam === item} onClick={() => { setExam(item); setTopic('') }}>{item}</button>)}</div></div>}
      {message && <div className={`notice ${message.error ? 'error' : ''}`} role={message.error ? 'alert' : 'status'}>
        {message.error ? <CircleAlert size={18} /> : <Check size={18} />}
        <span>{message.text}</span><button className="notice-close" onClick={() => setMessage(null)}>关闭</button>
      </div>}
      {updateAvailable && <div className="notice" role="status">
        <span>有新版本可用。请在完成当前练习后更新。</span>
        <button className="small secondary" disabled={busy} onClick={() => applyUpdate.current?.(true)}>更新</button>
      </div>}
      {!rows ? <section className="panel empty">
        <h1>{message?.error ? '句库暂不可用' : '正在打开句库…'}</h1>
        {message?.error && <button className="primary" onClick={refresh}>重试</button>}
      </section> : page === 'home' ? <Dashboard rows={examRows} now={now} exam={exam} navigate={navigate} />
      : page === 'cet6-quick' ? <>
        <PageTitle title="六级词汇快测" detail="阅读词义、写译词组和句子填空。不占 AI 额度，不改复习记录。" Icon={Target} />
        <Cet6QuickQuiz onHome={() => navigate('home')} />
      </> : page === 'coach' ? <>
        <PageTitle title="AI 教练" detail="从单句变式到写作和翻译实战。" Icon={Lightbulb} />
        <Coach key={exam} exam={exam} onHome={() => navigate('home')} />
      </> : ['learn', 'mistakes'].includes(page) ? <>
        <PageTitle title={page === 'learn' ? '学习新句' : '词块错题'} detail={page === 'learn' ? '每组最多 5 句，交替练习，从看懂到独立输出。' : '先补词义、拼写或语序，不改变 FSRS 排程。'} Icon={BookOpen} />
        <div className="practice-tools"><TopicSelect value={filter} onChange={setTopic} topics={topics} /></div>
        <LearnSession key={`${exam}:${filter}:${page}`} rows={selected} exam={exam} mode={page} busy={busy}
          onError={onError} onHome={() => navigate('home')}
          onGraduate={(row, grade, variant) => run(() => recordReview(row, grade, null, variant))}
          onMistake={(row, phrase, kind, resolved) => run(() => recordMistake(row, phrase, kind, resolved))} />
      </> : page === 'practice' ? <>
        <PageTitle title="智能复习" detail={`只复习已到期的句子 · ${examDirection(exam)} · 按回忆表现评分`} Icon={GraduationCap} />
        <div className="practice-grid">
          <section className="practice-main" aria-label="句子复习">
            <div className="practice-tools"><TopicSelect value={filter} onChange={setTopic} topics={topics} /></div>
            <Practice key={`${exam}:${filter}`} exam={exam} rows={selected} mode="due" now={now} busy={busy}
              onReview={(row, grade, phrase, variant) => run(() => recordReview(row, grade, phrase, variant))}
              onError={onError} onLibrary={() => navigate('library')} />
          </section>
          <Overview rows={selected} now={now} filter={filter} />
        </div>
      </> : page === 'library' ? <>
        <PageTitle title="我的句库" detail="按主题整理翻译句子与常用词块。" Icon={BookOpen} />
        <Library exam={exam} rows={selected} topics={topics} filter={filter} setTopic={setTopic} busy={busy} run={run} now={now} />
      </> : <>
        <PageTitle title="数据与备份" detail="保留句库、评分和复习时间，随时在另一台设备恢复。" Icon={Database} />
        <Backup busy={busy} run={run} offlineReady={offlineReady} />
      </>}
    </main>
    </MessageContext.Provider>
  </>
}

function PageTitle({ title, detail, Icon }) {
  return <div className="page-header">
    <div><h1>{title}</h1><p>{detail}</p></div>
    <div className="page-emblem"><Icon size={36} strokeWidth={1.6} aria-hidden="true" /></div>
  </div>
}

function TopicSelect({ value, onChange, topics }) {
  return <label className="select-wrap">
    <span className="sr-only">主题</span>
    <select value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">全部主题</option>
      {topics.map((item) => <option value={item} key={item}>{item}</option>)}
    </select>
    <ChevronDown size={16} aria-hidden="true" />
  </label>
}

function Overview({ rows, now, filter }) {
  const due = rows.filter((row) => isDue(row, now)).length
  const fresh = rows.filter(isNew).length
  const errors = rows.filter(hasMistake).length
  const progress = rows.length ? Math.round(100 * (rows.length - fresh) / rows.length) : 0
  return <aside className="overview" aria-label="学习概况">
    <section className="panel summary">
      <div className="panel-heading"><CalendarClock size={19} aria-hidden="true" /><h2>学习概况</h2></div>
      <p className="muted scope">{filter || '全部主题'}</p>
      <dl className="metrics">
        <div><dt>待复习</dt><dd>{due}</dd></div>
        <div><dt>新句</dt><dd>{fresh}</dd></div>
        <div><dt>错题</dt><dd>{errors}</dd></div>
      </dl>
      <div className="progress-label"><span>已开始学习</span><strong>{progress}%</strong></div>
      <progress value={progress} max="100" aria-label="已开始学习的句子比例" />
      <p className="muted progress-caption">{rows.length - fresh} / {rows.length} 句</p>
    </section>
    <section className="panel reminder">
      <div className="panel-heading"><Lightbulb size={18} aria-hidden="true" /><h2>怎么评分？</h2></div>
      <p>忘记关键信息时选「重来」。只有成功回忆、但答得吃力时选「困难」。</p>
    </section>
  </aside>
}

function hasMistake(row) {
  return row.history.some((log) => log.rating === 1) || (row.mistakes ?? []).some(item => item.pending)
}

function Practice({ exam, rows, mode, now, busy, onReview, onError, onLibrary }) {
  const queue = queueFor(rows, mode, now)
  const [picked, setPicked] = useState(null)
  const [rated, setRated] = useState(0)
  const active = queue.find((row) => row.id === picked) ?? queue[0]
  useEffect(() => {
    if (active && active.id !== picked) setPicked(active.id)
  }, [active?.id, picked])
  const next = rows.filter((row) => !isNew(row) && row.card.dueAt > now)
    .sort((a, b) => a.card.dueAt - b.card.dueAt)[0]

  if (!active) return <div className="panel empty">
    <span className="empty-icon"><Check size={27} aria-hidden="true" /></span>
    <h2>{rows.length ? '当前没有可练习的句子' : '这个主题暂时没有句子'}</h2>
    <p>{next ? `下一次复习：${dates.format(next.card.dueAt)}` : rows.length ? '可以回首页，选择「学习新句」。' : '到句库添加一句，开始练习。'}</p>
    {rated > 0 && <p className="muted" role="status">本轮完成 {rated} 次评分</p>}
    {!rows.length && <button className="primary" onClick={onLibrary}>打开句库</button>}
  </div>

  return <Exercise key={`${active.id}:${active.revision}`} exam={exam} row={active} now={now} busy={busy} remaining={queue.length}
    rated={rated} canSkip={queue.length > 1} onError={onError}
    onSkip={() => {
      const index = queue.findIndex((row) => row.id === active.id)
      setPicked(queue[(index + 1) % queue.length].id)
    }}
    onRate={async (grade, weakPhrase, variant) => {
      if (await onReview(active, grade, weakPhrase, variant)) {
        setPicked(null)
        setRated((count) => count + 1)
      }
    }} />
}

function Exercise({ exam, row, now, busy, rated, remaining, canSkip, onError, onSkip, onRate }) {
  const [draft, setDraft] = useState('')
  const [weakPhrase, setWeakPhrase] = useState('')
  const [showHint, setShowHint] = useState(false)
  const [assessment, setAssessment] = useState(null)
  const { check, checking } = useTranslationCheck()
  const [remember, setRemember] = useState(false)
  const revealed = assessment !== null
  const [engine, setEngine] = useState(null)
  useEffect(() => {
    let active = true
    scheduler.then((value) => { if (active) setEngine(value) }, () => {})
    return () => { active = false }
  }, [])
  const options = revealed && engine ? ratings.map((rating) => ({
    ...rating, dueAt: engine.review({ card: row.card, grade: rating.value, now }).card.dueAt,
  })) : []
  const notes = row.notes.split(/[；;\n]+/).map((item) => item.trim()).filter(Boolean)


  return <article className="panel exercise">
    <div className="prompt-block">
      <div className="card-meta"><span className="topic-tag"><Bookmark size={14} aria-hidden="true" />{row.topic}</span>
        <span className="card-state">{statusNames[row.card.state]}</span></div>
      <span className="direction">{exam === '考研' ? '英译汉' : '中译英'}</span>
      <h2 lang={exam === '考研' ? 'en' : undefined}>{exam === '考研' ? row.en : row.zh}</h2>
    </div>
    <div className="exercise-body">
      <label className="input-label" htmlFor="translation">你的译文</label>
      <textarea id="translation" lang={exam === '考研' ? 'zh' : 'en'} value={draft} onChange={(event) => setDraft(event.target.value)}
        readOnly={revealed || checking} rows={4} placeholder={exam === '考研' ? '在这里输入中文…' : '在这里输入英文…'} autoCapitalize="off" autoCorrect="off"
        autoComplete="off" spellCheck={false} maxLength={4000} />
      {showHint && <div className="hint-box" id="phrase-hints">
        <strong>词块提示</strong><ul>{notes.map((note, index) => <li key={index}>{note}</li>)}</ul>
      </div>}
      {!revealed && <div className="exercise-actions">
        {notes.length > 0 && <button className="secondary" aria-expanded={showHint} aria-controls={showHint ? 'phrase-hints' : undefined}
          onClick={() => setShowHint(!showHint)}><Lightbulb size={17} aria-hidden="true" />{showHint ? '收起提示' : '词块提示'}</button>}
        <button className="primary" data-sound="off" disabled={checking} onClick={() => check(row, draft, exam, setAssessment)}>
          <Eye size={18} aria-hidden="true" />{checking ? '正在联网批改…' : draft.trim() ? '检查译文' : '想不起来，看参考'}</button>
      </div>}
      {revealed && <>
        <Assessment row={row} result={assessment} exam={exam} onError={onError} />
        {assessment.state === 'uncertain' && draft.trim().length <= 2000 && (row.variants?.length ?? 0) < 30 &&
          <label className="remember-variant"><input type="checkbox" checked={remember} onChange={event => setRemember(event.target.checked)} />
            我核对过，这个译法也对。下次自动认可。</label>}
        {assessment.state !== 'reference' && assessment.state !== 'empty' &&
          <button className="text-button" onClick={() => { setAssessment(null); setRemember(false) }}>修改后再检查</button>}
        {notes.length > 0 && !showHint && <button className="text-button" onClick={() => setShowHint(true)}>
          <Lightbulb size={16} aria-hidden="true" />查看词块提示
        </button>}
        {notePairs(row).length > 0 && <label className="review-weak">如果选「重来」，可标记卡住的词块
          <select value={weakPhrase} onChange={event => setWeakPhrase(event.target.value)}>
            <option value="">暂不标记</option>
            {[...new Set(notePairs(row).map(({en}) => en))].map(phrase => <option key={phrase}>{phrase}</option>)}
          </select></label>}
        <h3 className="grade-heading">刚才回忆得怎么样？</h3>
        <div className="ratings">
          {options.map((rating) => <button className={`rating ${rating.tone}`} key={rating.value} disabled={busy}
            aria-label={`${rating.name}：${rating.meaning}，${intervalLabel(rating.dueAt, now)}后复习`}
            onClick={() => onRate(rating.value, weakPhrase, remember ? draft : undefined)}>
            <strong>{rating.name}</strong><span>{intervalLabel(rating.dueAt, now)}</span>
          </button>)}
        </div>
      </>}
    </div>
    <div className="exercise-footer"><span role="status">本轮已评 {rated} 次 · 待练 {remaining} 句</span>
      {canSkip && <button className="text-button" disabled={busy} onClick={onSkip}>先跳过</button>}</div>
  </article>
}

function Library({ exam, rows, topics, filter, setTopic, busy, run, now }) {
  const [editor, setEditor] = useState(null)
  const [search, setSearch] = useState('')
  const [mistakesOnly, setMistakesOnly] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(null)
  const term = search.trim().toLowerCase()
  const shown = rows.filter((row) => (!mistakesOnly || hasMistake(row)) &&
    [row.zh, row.en, row.notes, row.topic].some((value) => value.toLowerCase().includes(term)))

  return <>
    <div className="library-controls">
      <TopicSelect value={filter} onChange={setTopic} topics={topics} />
      <label className="search-field"><Search size={18} aria-hidden="true" /><span className="sr-only">搜索句子</span>
        <input type="search" placeholder="搜索中英文或词块" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
      <button className="secondary" aria-pressed={mistakesOnly} onClick={() => setMistakesOnly(!mistakesOnly)}>只看错题</button>
      <button className="primary" onClick={() => setEditor({ topic: filter || (exam === '考研' ? '考研·自定义' : '') })} disabled={busy}><Plus size={19} aria-hidden="true" />添加句子</button>
    </div>
    <p className="collection-count" role="status">共 {shown.length} 句</p>
    {shown.length === 0 ? <div className="panel empty"><h2>没有匹配的句子</h2><p>可以调整筛选条件或添加新句。</p></div> :
      <div className="library-grid">{shown.map((row) => <article className="panel library-card" key={row.id}>
        <div className="card-meta"><span className="topic-tag">{row.topic}</span>
          <span className="card-state">{isDue(row, now) ? '已到期' : statusNames[row.card.state]}</span></div>
        <h2>{row.zh}</h2><p lang="en">{row.en}</p>
        {row.notes && <details><summary>词块笔记</summary><p>{row.notes}</p></details>}
        <div className="row-status">
          {isNew(row) ? '尚未评分' : `下次复习 ${dates.format(row.card.dueAt)} · 已评 ${row.card.reps} 次`}
          {hasMistake(row) && <strong> · 曾评「重来」{row.history.filter((log) => log.rating === 1).length} 次；待补词块 {(row.mistakes ?? []).filter(item => item.pending).length} 个</strong>}
        </div>
        <div className="row-actions">
          <button className="secondary small" disabled={busy} onClick={() => setEditor(row)}><Pencil size={15} aria-hidden="true" />编辑</button>
          <button className="secondary small danger" disabled={busy} onClick={() => setConfirmDelete(row)}><Trash2 size={15} aria-hidden="true" />删除</button>
        </div>
      </article>)}</div>}
    {editor && <Editor row={editor} topics={topics} busy={busy} close={() => setEditor(null)}
      onSubmit={async (draft) => {
        if (await run(() => saveSentence(draft, editor.id ? editor : null), '句子已保存。')) {
          setTopic(draft.topic.trim())
          setSearch('')
          setMistakesOnly(false)
          setEditor(null)
        }
      }} />}
    {confirmDelete && <Modal title="删除这条句子？" close={() => setConfirmDelete(null)} busy={busy}>
      <p>{confirmDelete.zh}</p><p className="muted">该句的所有复习记录也会删除。</p>
      <div className="modal-actions">
        <button className="secondary" disabled={busy} onClick={() => setConfirmDelete(null)}>取消</button>
        <button className="primary delete" disabled={busy} onClick={async () => {
          if (await run(() => deleteSentence(confirmDelete), '句子已删除。')) setConfirmDelete(null)
        }}>确认删除</button>
      </div>
    </Modal>}
  </>
}

function Modal({ title, close, busy, children }) {
  const dialog = useRef(null)
  const message = useContext(MessageContext)
  useEffect(() => {
    dialog.current.showModal()
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = previous }
  }, [])

  return <dialog ref={dialog} className="panel modal" aria-labelledby="modal-title" onCancel={(event) => {
    event.preventDefault()
    if (!busy) close()
  }}>
    <h2 id="modal-title">{title}</h2>
    {message?.error && <p className="notice error" role="alert">{message.text}</p>}
    {children}
  </dialog>
}

function Editor({ row, topics, busy, close, onSubmit }) {
  return <Modal title={row.id ? '编辑句子' : '添加句子'} close={close} busy={busy}>
    <form onSubmit={(event) => {
      event.preventDefault()
      onSubmit(Object.fromEntries(new FormData(event.currentTarget)))
    }}>
      <label>主题<input required name="topic" list="topics" maxLength={60} defaultValue={row.topic ?? ''} /></label>
      <datalist id="topics">{topics.map((topic) => <option key={topic} value={topic} />)}</datalist>
      <label>中文句子<textarea required name="zh" rows={2} maxLength={1000} defaultValue={row.zh ?? ''} /></label>
      <label>英文参考答案<textarea required name="en" lang="en" rows={3} maxLength={2000} defaultValue={row.en ?? ''} /></label>
      <label>词块笔记（可选）<textarea name="notes" rows={2} maxLength={2000} defaultValue={row.notes ?? ''}
        placeholder="每条一行，例如：文化遗产 = cultural heritage" /></label>
      <label>自己确认的可接受译法（可选，每行一条）
        <textarea name="variants" rows={3} maxLength={60030} defaultValue={(row.variants ?? []).join('\n')} /></label>
      {row.id && <p className="muted">修改中英文句子会重置该卡的排程和评分记录。只修改可接受译法不影响排程。</p>}
      <div className="modal-actions">
        <button type="button" className="secondary" disabled={busy} onClick={close}>取消</button>
        <button type="submit" className="primary" disabled={busy}>保存句子</button>
      </div>
    </form>
  </Modal>
}

function Backup({ busy, run, offlineReady }) {
  const [incoming, setIncoming] = useState(null)
  const [hasSnapshot, setHasSnapshot] = useState(false)
  const input = useRef(null)
  useEffect(() => {
    let active = true
    getRestoreSnapshot().then(snapshot => { if (active) setHasSnapshot(Boolean(snapshot)) }, () => {})
    return () => { active = false }
  }, [])
  return <>
    <div className="backup-grid">
      <section className="panel backup-card"><span className="empty-icon"><Download size={22} aria-hidden="true" /></span>
        <h2>导出备份</h2><p>下载 JSON，包含所有句子、词块笔记、错题、自存译法和 FSRS 复习记录。</p>
        <button className="primary" disabled={busy} onClick={() => run(downloadBackup, '已生成备份文件。', false)}>下载 JSON</button>
      </section>
      <section className="panel backup-card"><span className="empty-icon"><FileUp size={22} aria-hidden="true" /></span>
        <h2>恢复备份</h2><p>可只导入新句，保留本机进度；也可完整恢复。完整恢复前会自动保留一份本机备份。</p>
        <input ref={input} type="file" accept=".json,application/json" hidden onChange={(event) => {
          const file = event.currentTarget.files[0]
          event.currentTarget.value = ''
          if (file) void run(async () => setIncoming(await readBackup(file)), null, false)
        }} />
        <button className="secondary" disabled={busy} onClick={() => input.current.click()}>选择 JSON</button>
        {hasSnapshot && <button className="text-button" disabled={busy} onClick={() => run(async () => {
          const snapshot = await getRestoreSnapshot()
          if (!snapshot) throw new Error('没有找到恢复前的备份。')
          await downloadBackup(snapshot)
        }, '已下载覆盖前的备份。', false)}>下载覆盖前的备份</button>}
      </section>
    </div>
    <section className="panel install">
      <div className="panel-heading"><CloudDownload size={20} aria-hidden="true" /><h2>安装到 iPhone</h2></div>
      <p>在 Safari 中打开网站，点「分享」→「添加到主屏幕」。首次联网加载后，可离线使用句库和练习。朗读取决于设备提供的语音。</p>
      {offlineReady && <p className="muted" role="status">已缓存网页，可离线打开。</p>}
    </section>
    {incoming && <Modal title="怎么导入这份备份？" close={() => setIncoming(null)} busy={busy}>
      <p>备份有 {incoming.length} 条。只导入新句会跳过重复项，不会合并这些句子的两端复习记录。完整恢复则替换整套数据。</p>
      <div className="modal-actions">
        <button className="secondary" disabled={busy} onClick={() => setIncoming(null)}>取消</button>
        <button className="primary" disabled={busy} onClick={async () => {
          if (await run(() => mergeBackup(incoming), '已导入新句，本机记录未覆盖。')) setIncoming(null)
        }}>只导入新句</button>
        <button className="secondary danger" disabled={busy} onClick={async () => {
          if (await run(() => restoreBackup(incoming), '已恢复；覆盖前的数据已自动留存。')) {
            setHasSnapshot(true)
            setIncoming(null)
          }
        }}>完整恢复（覆盖）</button>
      </div>
    </Modal>}
  </>
}

createRoot(document.getElementById('root')).render(<App />)
