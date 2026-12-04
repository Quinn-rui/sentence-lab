const key = 'sentence-lab-sound'
let ctx
let current = []

export const soundPatterns = {
  tap: [[520, 0, .032, .024]],
  correct: [[659.25, 0, .10, .064], [880, .085, .15, .053]],
  incorrect: [[415.3, 0, .09, .055], [311.1, .075, .13, .046]],
  neutral: [[560, 0, .075, .040]],
}
export function soundsEnabled() {
  try { return window.localStorage.getItem(key) !== 'off' } catch { return true }
}
let enabled = typeof window !== 'undefined' && soundsEnabled()
export function setSoundsEnabled(value) {
  enabled = value
  try { window.localStorage.setItem(key, value ? 'on' : 'off') } catch { /* Works for this session. */ }
  if (!enabled) stop()
}
function stop() {
  for (const node of current) { try { node.stop() } catch { /* Already ended. */ } }
  current = []
}
export function playSound(kind) {
  if (!enabled || typeof window === 'undefined' || !soundPatterns[kind]) return
  const Context = window.AudioContext || window.webkitAudioContext
  if (!Context) return
  try {
    ctx ??= new Context()
    if (ctx.state !== 'running') void ctx.resume().catch(() => {})
    if (kind !== 'tap') stop()
    const now = ctx.currentTime
    soundPatterns[kind].forEach(([frequency, delay, length, volume]) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      const start = now + delay
      osc.type = 'sine'
      osc.frequency.value = frequency
      gain.gain.setValueAtTime(.0001, start)
      gain.gain.exponentialRampToValueAtTime(volume, start + .009)
      gain.gain.exponentialRampToValueAtTime(.0001, start + length)
      osc.connect(gain)
      gain.connect(ctx.destination)
      current.push(osc)
      osc.onended = () => { osc.disconnect(); gain.disconnect(); current = current.filter(item => item !== osc) }
      osc.start(start)
      osc.stop(start + length + .005)
    })
  } catch { /* The visual feedback always remains available. */ }
}
