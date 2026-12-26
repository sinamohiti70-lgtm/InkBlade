import { type C, black, brush, line, oval, paper, path, red, streak } from './brush'
import { type V, v, add, sub, unit, mul, perp, dir, lerp, clamp, smooth, at, axis } from './geometry'
import { type Effect, type Game } from './game'
import { type Rig, type View } from './rig'
import { body, katana, scars, shadow } from './fighter'
import type { Cut } from './cuts'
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
function paint(c: C, r: Rig, time: number, cuts: Cut[] = []) {
  body(c, r, time)
  scars(c, r, cuts, false)
  katana(c, r)
  scars(c, r, cuts, true)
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
    paint(c, r, g.start, g.cuts)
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

// The cut belongs to the viewer's plane. Split the whole painted scene,
// including the landscape, along the direction of the incoming swing.
export function screenCut(c: C, g: Game, land: HTMLCanvasElement) {
  const { w, h } = g.view
  const age = g.time - g.start
  const reduced = prefs.reduced
  const theta = (g.beat.direction * Math.PI) / 4 - 0.21 * g.beat.mirror
  const half = Math.min(w / Math.abs(Math.cos(theta)), h / Math.abs(Math.sin(theta))) / 2 + 32
  const sweep = reduced ? 1 : clamp(age / 155)
  const tip = half * (2 * sweep - 1)
  const open = reduced ? 0 : smooth((age - 125) / 210)
  const fade = 1 - smooth((age - 510) / (T.screenCut - 510))
  const rnd = random(73 + g.beat.direction)
  c.save()
  c.translate(500, 500)
  c.rotate(theta)
  const extent = Math.hypot(w, h)
  if (open > 0 && fade > 0) {
    // Sample the canvas in device pixels. Each half moves away from the seam
    // so the second copy never samples pixels touched by the first one.
    c.save()
    c.resetTransform()
    c.globalCompositeOperation = 'destination-over'
    c.drawImage(land, 0, 0, c.canvas.width, c.canvas.height)
    c.restore()
    for (const sign of [-1, 1]) {
      c.save()
      c.beginPath()
      c.rect(-extent, 0, 2 * extent, sign * extent)
      c.clip()
      c.translate(sign * open * fade * 21, sign * open * fade * 8)
      c.rotate(sign * open * fade * 0.009)
      c.rotate(-theta)
      c.drawImage(c.canvas, -w / 2, -h / 2, w, h)
      c.restore()
    }
  }
  const shade = c.createRadialGradient(0, 0, 210, 0, 0, extent / 2)
  shade.addColorStop(0, '#5e0e0600')
  shade.addColorStop(1, '#640c04d9')
  c.globalAlpha = fade * (reduced ? 0.4 : 0.85)
  c.fillStyle = shade
  c.fillRect(-extent, -extent, 2 * extent, 2 * extent)
  c.globalAlpha = fade
  c.beginPath()
  c.rect(-extent, -extent, extent + tip, 2 * extent)
  c.clip()
  const pts = [],
    widths = []
  for (let i = 0; i <= 24; i++) {
    const u = i / 24
    pts.push(v(half * (2 * u - 1), (rnd() - 0.5) * 4))
    widths.push((7 + 13 * Math.sin(u * Math.PI) + rnd() * 4) * (0.66 + 0.34 * open))
  }
  brush(c, pts, widths, '#991909', 54, 2.4)
  brush(
    c,
    pts,
    widths.map((r) => r * 0.57),
    '#280f0d',
    15,
    0.65,
  )
  for (let i = 0; i < 110; i++) {
    const x = (rnd() * 2 - 1) * half
    const y = (rnd() < 0.5 ? -1 : 1) * (12 + rnd() ** 3 * 95) * (reduced ? 0.65 : 0.45 + open)
    const size = 0.8 + rnd() ** 4 * 5
    oval(c, v(x, y), size * 1.6, size * 0.7, red, 0.12)
  }
  c.globalAlpha = fade * (reduced ? 0.75 : 1 - 0.8 * smooth((age - 145) / 180))
  streak(c, v(-half - 80, 0), v(half + 80, 0), 8, white)
  c.restore()
  if (!reduced && sweep < 1) {
    const point = add(v(500, 500), mul(dir(theta), tip))
    glow(c, point, 116, '#ffb35a', 0.95)
    const ray = mul(perp(dir(theta)), 68)
    streak(c, sub(point, ray), add(point, ray), 5, white)
  }
}
// Light catches the steel at the end of the windup. Only the part of the
// sweep already travelled leaves a wash, so the current edge stays distinct.
function swordLight(c: C, g: Game, r: Rig) {
  const raised = g.windingUp && (g.phase === 'rearm' ? g.progress : g.preparation) >= T.raised
  if (!raised && !g.attacking) return
  const windup = g.phase === 'rearm' ? T.rearm : g.beat.prep - g.beat.charge
  const wind = clamp(1 - (g.end - g.time) / ((1 - T.raised) * windup))
  const intensity = raised ? smooth(wind) : 1
  const blade = r.blade
  c.save()
  if (g.attacking && !prefs.reduced) {
    let last = blade
    for (let i = 1; i <= 6; i++) {
      const old = g.bladeAgo((T.trail * i) / 6)
      c.globalAlpha = 0.19 * (1 - i / 7)
      path(c, [at(last, 0.12), last.b, old.b, at(old, 0.12)], true)
      c.fillStyle = '#623820'
      c.fill()
      c.globalAlpha *= 1.6
      streak(c, at(old, 0.48), old.b, 3.4, white)
      last = old
    }
  }
  const normal = perp(unit(axis(blade)))
  const edge = (t: number) => add(at(blade, t), mul(normal, r.s * (t > 0.93 ? -3 : -9)))
  c.globalAlpha = intensity
  c.shadowColor = '#fffadc'
  c.shadowBlur = 9
  line(c, [edge(0.025), edge(0.88), edge(0.963)], 5 * r.s, white)
  c.shadowBlur = 0
  const p = edge(raised ? 0.2 + wind * 0.68 : 0.88)
  const strength = (raised ? intensity : clamp(1 - g.progress * 3.6)) * (prefs.reduced ? 0.45 : 1)
  if (strength > 0) {
    glow(c, p, 39, white, strength * 0.85)
    c.globalAlpha = strength
    for (const theta of [0.23, 1.8]) {
      const d = mul(dir(theta), (theta < 1 ? 54 : 31) * strength)
      streak(c, sub(p, d), add(p, d), 4, white)
    }
  }
  c.restore()
}
function trail(c: C, s: Stroke, now: number) {
  const { segments, result } = s
  const age = now - s.resolvedAt
  const hit = result === 'strong' || result === 'weak' || result === 'perfect'
  const broken = result === 'slip' || result === 'through'
  const cut = result === 'kill' || result === 'hit'
  const col = cut ? red : hit ? cyan : result === 'guard' ? white : broken ? '#d88539' : '#958f85'
  const rnd = random(333)
  c.save()
  c.lineCap = 'round'
  c.lineJoin = 'round'
  const group: V[] = []
  let previousAlpha = 0
  function flush() {
    if (group.length < 2) return
    c.globalAlpha = previousAlpha * (broken ? 0.56 : 1)
    if (hit || cut) {
      c.shadowBlur = 19
      c.shadowColor = col
      line(c, group, 12, col)
      c.shadowBlur = 0
    } else line(c, group, 8, col)
    line(c, group, cut ? 8 : 4, cut ? '#ae0b03' : white)
    group.length = 0
  }
  for (const l of segments) {
    const dt = now - l.time
    const ageAfterContact = result ? now - Math.max(l.time, s.resolvedAt) : 0
    const lifetime = s.armed ? Math.max(T.life, T.attackDelay) : T.life
    if (dt > lifetime + T.fade && (!result || ageAfterContact > T.fade)) continue
    if (broken && Math.abs(l.start - (s.contact ?? 0)) < age * 0.45) {
      flush()
      continue
    }
    const alpha = result
      ? clamp(1 - Math.max(0, ageAfterContact - T.flash) / T.fade)
      : clamp((lifetime + T.fade - dt) / T.fade) * (s.armed ? 0.94 : 0.58)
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
        e.kind === 'kill' || e.kind === 'hit' || e.kind === 'death'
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
    if (g.phase === 'won') return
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
    else {
      paint(c, r, time, g.cuts)
      swordLight(c, g, r)
    }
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
              : e.kind === 'kill' || e.kind === 'hit' || e.kind === 'death'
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
