import { prefs } from './persistence'
import type { Effect } from './game'
// Both music stems start on the same AudioContext tick and wrap at 36 seconds.
export const assets = {
  still: ['./audio/still.mp3', 36],
  pressure: ['./audio/pressure.mp3', 36],
  wind: ['./audio/wind.mp3', 18],
  rush: ['./audio/rush.mp3', 0],
  guard: ['./audio/guard.mp3', 0],
  slip: ['./audio/slip.mp3', 0],
  perfect: ['./audio/perfect.mp3', 0],
  disperse: ['./audio/disperse.mp3', 0],
} as const
type Key = keyof typeof assets
class Sound {
  context?: AudioContext
  buffers: Partial<Record<Key, AudioBuffer>> = {}
  levels: Partial<Record<Key, GainNode>> = {}
  pressure = 0
  init() {
    if (this.context) {
      void this.context.resume().catch(() => {})
      return
    }
    try {
      const ctx = (this.context = new AudioContext())
      void ctx.resume().catch(() => {})
      const keys = Object.keys(assets) as Key[]
      void Promise.allSettled(
        keys.map(async (key) => {
          const res = await fetch(assets[key][0])
          if (res.ok) this.buffers[key] = await ctx.decodeAudioData(await res.arrayBuffer())
        }),
      ).then(() => {
        const start = ctx.currentTime + 0.045
        for (const key of keys) if (assets[key][1]) this.play(key, 1, start)
        this.mix(this.pressure)
      })
    } catch {
      /* Web Audio unavailable. The simulation continues silently. */
    }
  }
  mix(p: number) {
    this.pressure = p
    if (!this.context) return
    const time = this.context.currentTime
    const volumes = {
      wind: prefs.effects * 0.48,
      still: prefs.music * (0.88 - 0.26 * p),
      pressure: prefs.music * p * 0.84,
    }
    for (const [key, volume] of Object.entries(volumes)) {
      this.levels[key as Key]?.gain.setTargetAtTime(
        prefs.mute || document.hidden ? 0 : volume,
        time,
        prefs.mute ? 0.012 : 0.17,
      )
    }
  }
  play(key: Key, rate = 1, when = 0) {
    const ctx = this.context,
      buffer = this.buffers[key]
    const loop = assets[key][1]
    if (!ctx || !buffer || (!loop && prefs.mute)) return
    const node = ctx.createBufferSource(),
      level = ctx.createGain()
    node.buffer = buffer
    node.playbackRate.value = rate
    level.gain.value = loop ? 0 : prefs.effects
    if (loop) {
      this.levels[key] = level
      node.loop = true
      node.loopEnd = loop
    }
    node.connect(level).connect(ctx.destination)
    node.start(when)
  }
  event(e: Effect) {
    switch (e.kind) {
      case 'weak':
        return this.play('guard', 0.69)
      case 'strong':
        return this.play('perfect', 0.76)
      case 'hit':
        return this.play('disperse', 1.6)
      case 'kill':
      case 'death':
        return this.play('disperse', e.kind === 'kill' ? 1 : 0.67)
      case 'guard':
      case 'perfect':
      case 'rush':
      case 'slip':
        return this.play(e.kind)
    }
  }
}
export const sound = new Sound()
window.addEventListener('pointerdown', () => sound.init(), { once: true, capture: true })
window.addEventListener('keydown', () => sound.init(), { once: true, capture: true })
document.addEventListener('visibilitychange', () => sound.mix(sound.pressure))
