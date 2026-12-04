import { Check, CircleAlert, Lightbulb, Volume2 } from 'lucide-react'
import { alternateSamples, assessTranslation, assessmentNote, studyPhrases } from './translation.js'
import { playSound } from './sounds.js'
import { speakEnglish } from './speech.js'

export const accepted = (result) => result?.state === 'reference' || result?.state === 'equivalent'
export function submitTranslation(row, draft, exam, options) {
  const result = assessTranslation(row, draft, exam, options)
  playSound(accepted(result) ? 'correct' : 'neutral')
  return result
}

export function Assessment({ row, result, exam, onError, transfer = false }) {
  const lang = exam === '考研' ? 'zh' : 'en'
  const reference = lang === 'zh' ? row.zh : row.en
  const samples = transfer ? [] : alternateSamples(row, exam)
  const phrases = transfer || lang === 'zh' ? [] : studyPhrases(row)
  const Icon = accepted(result) ? Check : result.state === 'check' ? CircleAlert : Lightbulb
  return <>
    <div className={`learn-feedback assess-result ${accepted(result) ? 'good' : 'assess-neutral'}`} role="status">
      <div className="result-title"><Icon size={19} aria-hidden="true" /><strong>
        {result.state === 'reference' ? '答对了' : result.state === 'equivalent' ? '可以，这也是一种正确译法'
          : result.state === 'check' ? '有几处建议核对' : result.state === 'empty' ? '这次先看参考' : '暂未判定，不代表译错'}
      </strong></div>
      {result.state === 'equivalent' && <p>与一种可接受的译法一致，不必和参考译文一字不差。</p>}
      {!accepted(result) && result.state !== 'empty' && <>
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
