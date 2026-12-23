import { type C, black, line, oval, paper, path, red, streak } from './brush'
import { type V, v, add, sub, unit, mul, perp, dir, lerp, clamp, smooth } from './geometry'
import { type Effect, type Game } from './game'
import { type Rig, type View } from './rig'
import { body, katana, shadow } from './fighter'
import { T } from './tuning'
import { random } from './ai'
import { prefs } from './persistence'
import type { Stroke } from './ink'
const cyan = '#00edfa',
  gold = '#f49a0c',
  white = '#fffdf4'
const grain = paper(256, 256)
const rng = random(53)
for (let i = 0; i < 2600; i++) {
  const a = v(rng() * 256, rng() * 256)
  streak(
    grain,
    a,
    add(a, v(rng() * 14 - 5, rng() * 8 - 9)),
    rng() * 2,
    rng() > 0.53 ? '#ffdbbd0c' : '#0002',
  )
}
function paint(c: C, r: Rig, time: number) {
  body(c, r, time)
  katana(c, r)
  c.save()
  c.globalCompositeOperation = 'source-atop'
  c.translate(r.hip.x, r.hip.y)
  c.fillStyle = c.createPattern(grain.canvas, 'repeat')!
  c.fillRect(-515, -710, 1030, 1010)
  c.restore()
}
function dissolve(c: C, g: Game, r: Rig) {
  const effect = g.finishing!,
    u = g.progress,
    n = perp(unit(effect.t)),
    a = unit(effect.t)
  for (const sign of [-1, 1]) {
    const off = mul(n, sign * (prefs.reduced ? 5 : 15 + u * 53))
    c.save()
    c.translate(off.x, off.y + (prefs.reduced ? 0 : u * u * 98))
    const start = add(effect.p, mul(a, -2400)),
      end = add(effect.p, mul(a, 2400)),
      extend = mul(n, 2600 * sign)
    path(c, [start, end, add(end, extend), add(start, extend)], true)
    c.clip()
    c.globalAlpha = 1 - smooth((u - 0.12) / 0.76)
    paint(c, r, g.start)
    c.restore()
  }
}

function glow(c: C, p: V, radius: number, color: string, strength: number) {
  c.save()
  const light = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius)
  light.addColorStop(0, white)
  light.addColorStop(0.2, color)
  light.addColorStop(1, color + '00')
  c.fillStyle = light
  c.globalAlpha = strength
  c.fillRect(p.x - radius, p.y - radius, 2 * radius, 2 * radius)
  c.restore()
}
function trail(c: C, s: Stroke, now: number) {
  const { segments, result } = s
  const age = now - s.resolvedAt
  const hit = result === 'strong' || result === 'weak' || result === 'perfect'
  const broken = result === 'slip' || result === 'through'
  const col =
    result === 'kill' ? red : hit ? cyan : result === 'guard' ? white : broken ? '#d88539' : '#958f85'
  const rnd = random(333)
  c.save()
  c.lineCap = 'round'
  c.lineJoin = 'round'
  const group: V[] = []
  let previousAlpha = 0
  function flush() {
    if (group.length < 2) return
    c.globalAlpha = previousAlpha * (broken ? 0.56 : 1)
    if (hit || result === 'kill') {
      c.shadowBlur = 19
      c.shadowColor = col
      line(c, group, 12, col)
      c.shadowBlur = 0
    } else line(c, group, 8, col)
    line(c, group, result === 'kill' ? 8 : 4, result === 'kill' ? '#ae0b03' : white)
    group.length = 0
  }
  for (const l of segments) {
    const dt = now - l.time
    if (dt > T.life + T.fade) continue
    if (broken && Math.abs(l.start - (s.contact ?? 0)) < age * 0.45) {
      flush()
      continue
    }
    const alpha =
      clamp((T.life + T.fade - dt) / T.fade) *
      (hit || result === 'kill' ? 1 : 1 - 0.65 * clamp(dt / T.life))
    if (Math.abs(previousAlpha - alpha) > 0.09) flush()
    if (!group.length) {
      group.push(l.a)
      previousAlpha = alpha
    }
    group.push(l.b)
    if (rnd() < 0.53) {
      c.globalAlpha = alpha * rnd()
      const p = add(l.a, v((rnd() - 0.5) * (14 + dt * 0.064), (rnd() - 0.5) * (18 + dt * 0.08)))
      oval(c, p, 1.8, 1.7, col)
    }
  }
  flush()
  c.restore()
}
type Particle = {
  p: V
  velocity: V
  w: number
  lifetime: number
  born: number
  color: string
  ink: boolean
}
export class Effects {
  private pool: Particle[] = Array.from({ length: 420 }, () => ({
    p: v(0, 0),
    velocity: v(0, 0),
    w: 0,
    lifetime: 0,
    born: -1,
    color: '',
    ink: false,
  }))
  private cursor = 0
  private events: Effect[] = []
  private random = random(9412)
  private lastTime = 0
  reset() {
    this.events = []
    for (const drop of this.pool) drop.lifetime = 0
    this.lastTime = 0
  }
  private spawn(p: V, velocity: V, w: number, lifetime: number, born: number, color: string, ink = false) {
    const drop = this.pool[this.cursor++ % this.pool.length]
    Object.assign(drop, { p, velocity, w, lifetime, born, color, ink })
  }
  add(e: Effect, g: Game) {
    const rnd = this.random
    if (e.kind === 'arrival' || e.kind === 'rush' || e.kind === 'through') return
    this.events.push(e)
    if (e.kind === 'kill') {
      const bones = g.rig().body
      for (let i = 0; i < (prefs.reduced ? 48 : 236); i++) {
        const bone = bones[i % bones.length]
        const start = add(lerp(bone.a, bone.b, rnd()), mul(dir(rnd() * 6.28), rnd() * bone.r))
        this.spawn(
          start,
          v((rnd() - 0.5) * 0.47, 0.07 - rnd() * 0.52),
          1 + rnd() ** 3 * 12,
          170 + rnd() * 410,
          e.time + rnd() * 335,
          black,
          true,
        )
      }
    }
    const count = e.kind === 'guard' ? 40 : e.kind === 'slip' ? 18 : 93
    for (let i = 0; i < (prefs.reduced ? 15 : count); i++) {
      const velocity = mul(dir(rnd() * Math.PI * 2), 0.42 + rnd() ** 2 * 2.8)
      const color =
        e.kind === 'kill' || e.kind === 'death'
          ? red
          : e.kind === 'guard'
            ? white
            : rnd() < 0.22 && e.kind !== 'perfect'
              ? cyan
              : gold
      this.spawn(e.p, velocity, 0.8 + rnd() * 2.7, 135 + rnd() * 220, e.time - 42, color)
    }
  }
  draw(c: C, g: Game, r: Rig, preview?: V) {
    const time = g.time,
      delta = Math.max(0, time - this.lastTime)
    this.lastTime = time
    this.events = this.events.filter((e) => time - e.time < 460)
    const last = this.events.at(-1)
    c.save()
    if (last && !prefs.reduced) {
      const dt = time - last.time
      const force = (last.kind === 'weak' ? 10 : last.kind === 'guard' ? 2 : 5) * clamp(1 - dt / T.shake)
      c.translate(Math.sin(dt * 0.12) * force, Math.sin(dt * 0.23) * force)
    }
    c.globalAlpha = g.finishing ? 1 - g.progress : 1
    shadow(c, r)
    c.globalAlpha = 1
    if (g.finishing) dissolve(c, g, r)
    else paint(c, r, time)
    c.restore()
    for (const stroke of g.ink.strokes) trail(c, stroke, time)
    if (preview && g.ink.active && !g.ink.exhausted) line(c, [g.ink.active.last, preview], 4, white)
    for (const e of this.events) {
      const dt = time - e.time
      const slip = e.kind === 'slip'
      const p = slip ? lerp(e.p, g.attacking ? r.blade.b : e.tip, smooth(dt / 180)) : e.p
      if (slip && dt < 180 && delta)
        for (let j = 0; j < 4; j++) this.spawn(p, mul(dir(this.random() * 6.28), 0.39), 2, 105, time, gold)
      const fade = clamp(1 - dt / 225)
      if (!fade) continue
      const col =
        e.kind === 'perfect'
          ? '#ffbd21'
          : e.kind === 'guard'
            ? white
            : slip
              ? gold
              : e.kind === 'kill' || e.kind === 'death'
                ? red
                : cyan
      glow(c, p, (slip ? 43 : 66) * fade + 18, col, fade * 0.74)
      c.globalAlpha = fade
      for (let i = 0; i < 9; i++) {
        const offset = mul(dir(i * 2.41), fade * (i % 2 ? 32 : 61))
        streak(c, sub(p, offset), add(p, offset), 5 * fade, white)
      }
      c.globalAlpha = 1
    }
    c.save()
    for (const drop of this.pool) {
      const dt = time - drop.born
      if (dt < 0 || dt >= drop.lifetime) continue
      const q = dt / drop.lifetime
      const point = add(drop.p, mul(drop.velocity, dt * (1 - 0.31 * q)))
      point.y += dt * dt * (drop.ink ? 0.00047 : 0.00081)
      c.globalAlpha = 1 - q * q
      if (drop.ink) oval(c, point, drop.w * (1 - q), drop.w * (1 - q) * 1.4, black, dt * 0.01)
      else {
        const start = sub(point, mul(drop.velocity, Math.min(dt * 0.63, 37 * (1 - q))))
        streak(c, start, point, drop.w, drop.color)
        streak(c, start, point, drop.w * 0.36, white)
      }
    }
    c.restore()
    for (const e of this.events) {
      const strength = clamp(1 - (time - e.time) / 126)
      if (!strength || e.kind === 'slip') continue
      glow(c, e.p, 33 * strength + 6, '#fffffb', strength)
      c.globalAlpha = strength
      for (const theta of [0.42, 1.18, 2.18, 2.76]) {
        const offset = mul(dir(theta), strength * (theta === 1.18 ? 45 : 85))
        streak(c, sub(e.p, offset), add(e.p, offset), 5 * strength, white)
      }
      c.globalAlpha = 1
    }
  }
}
export function air(c: C, view: View, home: string, time: number) {
  if (prefs.reduced) return
  const rnd = random(8),
    fire = home === 'Burning village',
    snow = home === 'Snowy battlefield',
    sakura = home === 'Cherry blossom garden'
  const count = fire || snow ? 87 : sakura ? 47 : 18
  c.save()
  for (let i = 0; i < count; i++) {
    const x = rnd() * view.w + (28 + rnd() * 40) * Math.sin(time * 0.00081 + i)
    let y = (rnd() * view.h + time * (0.025 + 0.046 * rnd())) % view.h
    if (fire) y = view.h - y
    const p = v(500 - view.w / 2 + x, 500 - view.h / 2 + y)
    c.globalAlpha = (0.23 + 0.52 * rnd()) * (count === 18 ? 0.48 : 1)
    oval(
      c,
      p,
      1 + 4 * rnd(),
      sakura ? 9 : 2 + rnd() * 2,
      fire ? '#f35d1b' : snow ? white : sakura ? '#db5853' : '#83695d',
      time * 0.002 + i,
    )
  }
  c.restore()
}
export { paint }
