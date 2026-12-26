import { letter } from './lettering'
import { options, close } from './settings'
import { sound } from './sound'
import Phaser from 'phaser'
import { Game } from './game'
import { Pen, viewport } from './input'
import { prefs, save } from './persistence'
import { paper, type C } from './brush'
import { Effects, air, paint, screenCut } from './effects'
import { shadow } from './fighter'
import { landscape } from './scenery'
import { type View, solve, rest } from './rig'
import { plan, roster } from './ai'
import { T } from './tuning'

letter()
options()
const fx = new Effects()
const el = (id: string) => document.getElementById(id)!
type Mode = 'menu' | 'pick' | 'play' | 'pause' | 'over'
let mode: Mode = 'menu',
  selected = 0,
  duel: Game | undefined,
  epoch = 0,
  pen: Pen,
  ended = 0
let view: View = viewport(innerWidth, innerHeight)
const clock = (stamp: number) => stamp - epoch
const current = () => (mode === 'play' ? duel : undefined)
const attackBar = el('attackBar')
const attackFill = el('attackFill')
const drawFirst = el('drawFirst')
const healthBar = el('healthBar')
healthBar.setAttribute('aria-valuemax', String(T.duelHealth))
const segments = Array.from({ length: T.duelHealth }, () =>
  healthBar.appendChild(document.createElement('span')),
)
function updateHealth(g: Game) {
  if (!g.single || healthBar.getAttribute('aria-valuenow') === String(g.health)) return
  healthBar.setAttribute('aria-valuenow', String(g.health))
  segments.forEach((part, i) => part.classList.toggle('full', i < g.health))
}
function updateCue(g: Game) {
  drawFirst.hidden = g.phase !== 'waiting'
  const progress = prefs.attackBar ? g.attackProgress : undefined
  attackBar.hidden = progress === undefined
  if (progress === undefined) return
  attackFill.style.transform = 'scaleX(' + progress + ')'
  attackBar.classList.toggle('perfect', g.end - g.time <= T.perfectTime)
  attackBar.setAttribute('aria-valuenow', String(Math.round(progress * 100)))
}
function display(next: Mode) {
  close()
  mode = next
  el('tools').hidden = mode !== 'menu'
  sound.mix(mode === 'play' ? 0.3 : 0)
  el('menu').hidden = mode !== 'menu'
  el('picker').hidden = mode !== 'pick'
  el('hud').hidden = mode !== 'play'
  el('pauseMenu').hidden = mode !== 'pause'
  el('over').hidden = mode !== 'over'
  pen?.clear()
  duel?.cancel()
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
}
const choices = roster.map((style, index) => {
  const button = document.createElement('button')
  button.title = style.name
  button.setAttribute('aria-label', style.name)
  button.onclick = () => selectOpponent(index)
  el('roster').append(button)
  return button
})
function selectOpponent(index: number) {
  selected = (index + roster.length) % roster.length
  el('foeName').textContent = roster[selected].name
  el('foeHome').textContent = roster[selected].home
  choices.forEach((button, i) => button.setAttribute('aria-pressed', String(i === selected)))
}
function pick() {
  duel = undefined
  selectOpponent(selected)
  el('rules').textContent = 'Land ' + T.duelHealth + ' cuts to win. One hit defeats you.'
  display('pick')
}
function start(opponent?: number) {
  const param = new URLSearchParams(location.search).get('seed')
  const seed =
    param !== null && Number.isFinite(+param)
      ? Number(param) >>> 0
      : crypto.getRandomValues(new Uint32Array(1))[0]
  fx.reset()
  duel = new Game(seed, view, opponent)
  el('vitality').hidden = !duel.single
  el('opponent').textContent = duel.style.name
  el('inkLabel').hidden = !duel.single
  el('score').hidden = duel.single
  updateHealth(duel)
  updateCue(duel)
  console.info('Inkblade', seed, duel.rank, duel.style.name)
  epoch = performance.now()
  display('play')
}
function pause() {
  if (mode === 'play') display('pause')
}
function resume() {
  if (mode === 'pause' && duel) {
    epoch = performance.now() - duel.time
    display('play')
  }
}
function retry() {
  if (mode === 'over' && performance.now() - ended > T.retry) start(duel?.opponent)
}
function menu() {
  duel = undefined
  display('menu')
}
el('play').onclick = () => start()
el('single').onclick = el('changeFoe').onclick = pick
el('prevFoe').onclick = () => selectOpponent(selected - 1)
el('nextFoe').onclick = () => selectOpponent(selected + 1)
el('fight').onclick = () => start(selected)
el('cancelPick').onclick = menu
el('pause').onclick = pause
el('resume').onclick = resume
el('retry').onclick = retry
el('leave').onclick = el('back').onclick = menu
window.addEventListener('blur', pause)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause()
})
window.addEventListener('orientationchange', pause)
window.addEventListener('keydown', (e) => {
  if (e.repeat) return
  if (mode === 'pick') {
    if (e.code === 'Escape') menu()
    if (e.code === 'ArrowRight') selectOpponent(selected + 1)
    if (e.code === 'ArrowLeft') selectOpponent(selected - 1)
    return
  }
  if (e.code === 'Escape' && close()) return
  if (e.code === 'Escape' || e.code === 'KeyP') mode === 'pause' ? resume() : pause()
  if (e.code === 'KeyR' || (e.code === 'Enter' && mode === 'over')) retry()
})
pen = new Pen(el('surface'), current, clock)

function render(c: C, now: number) {
  const g = duel
  const pose = {
    ...rest,
    x: view.w > 1150 ? view.w * 0.194 : 35,
    size: view.w > 1150 ? 0.96 : Math.min(0.86, (0.54 * view.h) / 1000),
    lean: 27,
  }
  const rig =
    g?.phase === 'dead' && prefs.reduced
      ? g.rig(g.origin)
      : g
        ? g.interpolated(clock(now))
        : solve(pose, view, now, roster[mode === 'pick' ? selected : 0])
  air(c, view, rig.style.home, g?.time ?? now)
  if (g) {
    fx.draw(c, g, rig, pen.preview)
    if (g.showingCut) screenCut(c, g, el('land') as HTMLCanvasElement)
  } else {
    // On short portrait layouts, keep the preview above the menu controls.
    if (view.w <= 1150) c.translate(0, -Math.max(0, 410 - view.h * 0.2))
    shadow(c, rig)
    paint(c, rig, now)
  }
}
const scale = () =>
  Math.min(
    window.devicePixelRatio || 1,
    1800 / Math.max(innerWidth, innerHeight),
    navigator.hardwareConcurrency <= 4 ? 1.3 : 2,
  )
class Stage extends Phaser.Scene {
  texture?: Phaser.Textures.CanvasTexture
  plane?: Phaser.GameObjects.Image
  frameStart = 0
  budget = Infinity
  samples = 0
  background = ''
  plates = new Map<string, HTMLCanvasElement | ImageBitmap>()
  worker?: Worker
  pending = ''
  cachePlate(scene: string, plate: ImageBitmap | HTMLCanvasElement) {
    this.plates.set(scene, plate)
    if (this.plates.size > 4) {
      const key = this.plates.keys().next().value!
      const evicted = this.plates.get(key)
      if (evicted && 'close' in evicted) evicted.close()
      this.plates.delete(key)
    }
  }
  prepareNext(w: number, h: number) {
    if (duel?.single || mode === 'pick') return
    const scene = duel
      ? plan(duel.seed, duel.score + (duel.finishing ? 0 : 1), 0).style.home
      : roster[0].home
    if (!this.worker || this.pending || this.plates.has(scene)) return
    this.pending = scene
    this.worker.postMessage({ scene, view, w, h })
  }
  create() {
    if (this.game.renderer.type === Phaser.WEBGL) {
      this.texture = this.textures.createCanvas('combat', 1, 1)!
      this.plane = this.add.image(0, 0, 'combat').setOrigin(0)
    } else {
      // Draw directly into Phaser's fallback renderer after its camera clear.
      this.game.events.on(Phaser.Core.Events.POST_RENDER, () => {
        this.draw(this.game.canvas.getContext('2d')!, performance.now())
      })
    }
    this.fit()
    window.addEventListener('resize', () => {
      pause()
      this.fit()
    })
  }
  fit() {
    view = viewport(innerWidth, innerHeight)
    if (duel) duel.view = view
    this.resizeCombat()
    this.worker?.terminate()
    this.pending = ''
    this.plates.clear()
    if (typeof OffscreenCanvas !== 'undefined' && typeof Worker !== 'undefined') {
      try {
        this.worker = new Worker(new URL('./landscape.worker.ts', import.meta.url), { type: 'module' })
        this.worker.onmessage = ({ data: { scene, image } }) => {
          this.pending = ''
          if (!this.plates.has(scene)) this.cachePlate(scene, image)
          else image.close()
        }
        this.worker.onerror = () => {
          this.worker?.terminate()
          this.worker = undefined
        }
      } catch {
        this.worker = undefined
      }
    }
    this.background = ''
  }
  resizeCombat() {
    const d = Math.min(scale(), Math.sqrt(this.budget / (innerWidth * innerHeight)))
    const w = Math.round(innerWidth * d),
      h = Math.round(innerHeight * d)
    this.scale.resize(w, h)
    this.texture?.setSize(w, h)
    this.plane?.setTexture('combat').setSizeToFrame()
  }
  draw(c: C, now: number) {
    c.save()
    const w = c.canvas.width,
      h = c.canvas.height
    c.resetTransform()
    c.clearRect(0, 0, w, h)
    const k = Math.min(w / view.w, h / view.h)
    c.setTransform(k, 0, 0, k, w / 2 - 500 * k, h / 2 - 500 * k)
    render(c, now)
    c.restore()
  }
  update() {
    const now = performance.now(),
      g = current()
    if (g) {
      g.advance(clock(now))
      for (const e of g.effects.splice(0)) {
        fx.add(e, g)
        sound.event(e)
        if (e.kind === 'arrival') console.info('Inkblade', g.seed, g.score, g.style.name)
      }
      if (!g.finished) sound.mix(g.attacking ? 1 : Math.min(0.8, 0.25 + g.rank * 0.04))
      if (el('score').textContent !== String(g.score)) el('score').textContent = String(g.score)
      updateHealth(g)
      updateCue(g)
      el('ink').style.transform = 'scaleX(' + g.ink.amount / T.capacity + ')'
      el('ink').style.background = g.ink.amount < T.low ? '#b62012' : ''
      if (!g.single && g.score > prefs.best) {
        prefs.best = g.score
        save()
      }
      if (g.showingCut) el('hud').hidden = true
      if (g.finished && !g.showingCut) {
        ended = performance.now()
        const won = g.phase === 'won'
        el('outcome').textContent = won ? 'Victory' : 'Defeated'
        el('reason').textContent = won ? 'You defeated the ' + g.style.name + '.' : g.reason
        el('record').textContent = g.single
          ? g.style.name + '  ·  ' + (T.duelHealth - g.health) + ' of ' + T.duelHealth + ' cuts landed'
          : 'Kills  ' + g.score + '    ·    Best  ' + prefs.best
        el('changeFoe').hidden = !g.single
        el('retryText').textContent = g.single ? 'Rematch' : 'Retry'
        display('over')
      }
    }
    // Only lower the moving layer resolution on slow frames. Keep the paper
    // and interface at full resolution, and pointer coordinates unchanged.
    if (this.samples === 0) this.frameStart = now
    if (++this.samples === 28) {
      const average = (now - this.frameStart) / 27
      if (average > 23) {
        this.budget = average > 43 ? 520000 : 880000
        this.resizeCombat()
      }
    }
    const w = Math.round(innerWidth * scale()),
      h = Math.round(innerHeight * scale())
    const setView = (ctx: C) => {
      const k = Math.min(w / view.w, h / view.h)
      ctx.setTransform(k, 0, 0, k, w / 2 - 500 * k, h / 2 - 500 * k)
    }
    const scene = duel?.style.home ?? (mode === 'pick' ? roster[selected].home : 'menu')
    if (scene !== this.background) {
      const land = el('land') as HTMLCanvasElement
      land.width = w
      land.height = h
      const ctx = land.getContext('2d')!
      const before = performance.now()
      if (!this.plates.has(scene)) {
        const plate = paper(w, h)
        setView(plate)
        landscape(plate, view, scene, mode === 'menu')
        this.cachePlate(scene, plate.canvas)
      }
      ctx.drawImage(this.plates.get(scene)!, 0, 0)
      // Loading paper and ink is outside combat time.
      if (g) epoch += performance.now() - before
      this.background = scene
      this.prepareNext(w, h)
    }
    if (this.texture) {
      this.draw(this.texture.context, now)
      this.texture.refresh()
    }
  }
}
function renderer() {
  const request = new URLSearchParams(location.search).get('renderer')
  if (request === 'canvas') return Phaser.CANVAS
  if (request === 'webgl') return Phaser.AUTO
  // Avoid an expensive CPU round-trip for each frame on software GL drivers.
  const probe = document.createElement('canvas').getContext('webgl', { failIfMajorPerformanceCaveat: true })
  if (!probe) return Phaser.CANVAS
  const info = probe.getExtension('WEBGL_debug_renderer_info')
  const software =
    info && /swiftshader|llvmpipe|software|lavapipe/i.test(probe.getParameter(info.UNMASKED_RENDERER_WEBGL))
  probe.getExtension('WEBGL_lose_context')?.loseContext()
  return software ? Phaser.CANVAS : Phaser.AUTO
}
new Phaser.Game({
  type: renderer(),
  parent: 'surface',
  width: innerWidth,
  height: innerHeight,
  transparent: true,
  banner: false,
  scene: Stage,
  input: { mouse: false, touch: false, keyboard: false },
  audio: { noAudio: true },
  render: { antialias: true },
})
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register('./sw.js').catch(() => console.warn('Offline cache unavailable'))
}
