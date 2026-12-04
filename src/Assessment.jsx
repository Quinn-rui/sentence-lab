import { Check, CircleAlert, Lightbulb, Volume2 } from 'lucide-react'
import { alternateSamples, assessmentNote, studyPhrases } from './translation.js'
import { speakEnglish } from './speech.js'

const accepted = (result) => ['reference', 'equivalent', 'online-correct'].includes(result?.state)
export function Assessment({ row, result, exam, onError, transfer = false }) {
  const lang = exam === '考研' ? 'zh' : 'en'
  const reference = lang === 'zh' ? row.zh : row.en
  const samples = transfer ? [] : alternateSamples(row, exam)
  const phrases = transfer || lang === 'zh' ? [] : studyPhrases(row)
  const Icon = accepted(result) ? Check : ['check', 'online-revise'].includes(result.state) ? CircleAlert : Lightbulb
  return <>
    <div className={`learn-feedback assess-result ${accepted(result) ? 'good' : result.state === 'online-revise' ? 'again' : 'assess-neutral'}`} role="status">
      <div className="result-title"><Icon size={19} aria-hidden="true" /><strong>
        {result.state === 'online-correct' ? 'AI 批改：这个译法也对' : result.state === 'online-revise' ? 'AI 批改：建议修改' : result.online ? 'AI 暂未判定，不代表译错' : result.state === 'reference' ? '答对了' : result.state === 'equivalent' ? '可以，这也是一种正确译法'
          : result.state === 'check' ? '有几处建议核对' : result.state === 'empty' ? '这次先看参考' : '暂未判定，不代表译错'}
      </strong></div>
      {result.state === 'equivalent' && <p>与一种可接受的译法一致，不必和参考译文一字不差。</p>}
      {result.online && <><p>{result.online.feedback}</p>{result.online.suggestion &&
        <p>可以这样写：<span lang={lang}>{result.online.suggestion}</span></p>}</>}
      {result.onlineError && <p>{result.onlineError}</p>}
      {!result.online && !accepted(result) && result.state !== 'empty' && <>
        {result.tips?.length > 0 && <ul>{result.tips.map(tip => <li key={tip}>{tip}</li>)}</ul>}
        {result.unchecked?.length > 0 && <p>再核对这些信息有没有译到：{result.unchecked.join('、')}。</p>}
        <p>{assessmentNote(exam)}</p>
      </>}
    </div>
    <div className="answer-box">
      <div className="answer-head"><strong>{transfer ? '参考表达' : '参考译文'}</strong>
        {onError && <button className="secondary small" data-sound="off" onClick={() => speakEnglish(row.en, onError)}>
          <Volume2 size={17} aria-hidden="true" />朗读英文</button>}</div>
      <p lang={lang}>{reference}</p>
      {samples.length > 0 && <details className="other-answers"><summary>看看还能怎么说</summary>
        <ul lang={lang}>{samples.map(sample => <li key={sample}>{sample}</li>)}</ul></details>}
    </div>
    {phrases.length > 0 && onError && <div className="listen-phrases">
      <span className="muted">听一听句中搭配</span>
      <div className="tiles">{phrases.map(phrase => <button key={phrase} lang="en" className="secondary small"
        data-sound="off" onClick={() => speakEnglish(phrase, onError)}><Volume2 size={15} aria-hidden="true" />{phrase}</button>)}</div>
    </div>}
  </>
}
