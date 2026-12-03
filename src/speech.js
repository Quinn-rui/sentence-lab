export function speakEnglish(en, onError) {
  if (!('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)) {
    onError('当前浏览器不支持朗读。')
    return
  }
  speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(en)
  utterance.lang = 'en-US'
  utterance.rate = 0.9
  const voices = speechSynthesis.getVoices()
  const voice = voices.find((item) => item.lang === 'en-US' && item.localService)
    ?? voices.find((item) => /^en[-_]/i.test(item.lang) && item.localService)
    ?? voices.find((item) => item.lang === 'en-US')
  if (voice) {
    utterance.voice = voice
    utterance.lang = voice.lang
  }
  utterance.onerror = ({ error }) => {
    if (!['canceled', 'interrupted'].includes(error)) onError('朗读失败，请检查浏览器或系统的英文语音设置。')
  }
  speechSynthesis.speak(utterance)
}
