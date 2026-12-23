import {
  type V,
  axis,
  angle,
  at,
  bladeAt,
  clamp,
  closest,
  defense,
  enter,
  fraction,
  smooth,
  sweep,
} from './geometry'
import { Ink, type Stroke, type Result, type Sample, type Segment } from './ink'
import { plan, Watch } from './ai'
import { rest, stance, prepare, swing, exposed, blend, solve, type Pose, type Rig, type View } from './rig'
import { T } from './tuning'

type Phase =
  | 'bluff'
  | 'cancel'
  | 'reset'
  | 'approach'
  | 'ready'
  | 'attack'
  | 'recoil'
  | 'opening'
  | 'recover'
  | 'defeat'
  | 'dead'
export type Effect = { kind: Result | 'rush' | 'death' | 'arrival'; time: number; p: V; t: V; tip: V }
type Touch = { stroke: Stroke; line: Segment; u: number; target: 'blade' | 'body'; rig: Rig }
export class Game {
  time = 0
  tick = 0
  queue: Sample[] = []
  ink = new Ink()
  watch = new Watch()
  score = 0
  sequence = 0
  beatIndex = 0
  phase: Phase = 'ready'
  start = 0
  end = 0
  extended = false
  slipTime = 0
  slipU = 0
  weak = false
  origin = rest
  effects: Effect[] = []
  finishing?: Effect
  reason = ''
  lastDefense?: Result
  lastGuard = -Infinity
  pattern: ReturnType<typeof plan>
  previous: Pose = rest
  constructor(
    public seed: number,
    public view: View = { w: 1778, h: 1000 },
  ) {
    this.pattern = plan(seed, 0, 0)
    this.end = this.beat.prep
    this.previous = this.pose()
  }
  get beat() {
    return this.pattern.beats[this.beatIndex]
  }
  get style() {
    return this.pattern.style
  }
  get alive() {
    return this.phase !== 'dead' && this.phase !== 'defeat'
  }
  get progress() {
    return clamp((this.time - this.start) / (this.end - this.start || 1))
  }
  get attacking() {
    return this.phase === 'attack'
  }
  pose(): Pose {
    const u = this.progress,
      b = this.beat,
      open = exposed(b)
    switch (this.phase) {
      case 'bluff':
        return prepare({ ...b, direction: (b.direction + 2) % 8, wind: b.wind - 0.9 }, 0.3 + 0.7 * u, 0)
      case 'reset':
      case 'cancel':
        return blend(this.origin, stance(b), smooth(u))
      case 'approach': {
        const start = stance(b)
        return blend(
          {
            ...start,
            x: b.side + (b.direction % 2 === 0 ? -132 : 132),
            size: 0.52,
            step: -1,
            angle: start.angle + Math.sign(start.grip.x) * 0.36,
          },
          start,
          smooth(u),
        )
      }
      case 'ready':
        return prepare(b, clamp((this.time - this.start) / (b.prep - b.charge)), this.watch.offset)
      case 'attack':
        return swing(
          b,
          clamp((this.time - this.start) / b.swing),
          this.extended
            ? this.slipU + ((1 - this.slipU) * (this.time - this.slipTime)) / (this.end - this.slipTime)
            : u,
        )
      case 'recoil':
        return blend(
          this.origin,
          open,
          smooth((this.time - this.start - T.contact) / (this.end - this.start - T.contact)),
        )
      case 'opening':
        return open
      case 'recover':
        return blend(this.origin, prepare(b, 0, 0), smooth(u))
      default:
        return this.origin
    }
  }
  rig(p = this.pose()) {
    return solve(
      p,
      this.view,
      this.phase === 'defeat' || this.phase === 'dead' ? this.start : this.time,
      this.style,
    )
  }
  enqueue(sample: Sample) {
    const i = this.queue.findIndex((q) => q.time > sample.time)
    this.queue.splice(i < 0 ? this.queue.length : i, 0, sample)
  }
  cancel() {
    this.queue = []
    this.ink.release()
  }
  advance(target: number) {
    while ((this.tick + 1) * T.step <= target + 1e-7) {
      this.previous = this.pose()
      this.tick++
      this.step(this.tick * T.step)
    }
  }
  interpolated(target: number) {
    return this.rig(
      this.phase === 'defeat' || this.phase === 'dead'
        ? this.origin
        : blend(this.previous, this.pose(), clamp((target - this.time) / T.step)),
    )
  }
  private step(to: number) {
    while (this.time < to - 1e-8 || this.queue[0]?.time <= to) {
      if (this.phase === 'dead') {
        this.time = to
        this.queue = []
        return
      }
      const until = Math.max(this.time, Math.min(to, this.queue[0]?.time ?? Infinity, this.end))
      if (until > this.time) {
        if (!this.moveTo(until)) continue
      }
      // At impact a simultaneous contact takes precedence over a lethal cut.
      while (this.queue[0]?.time <= this.time) this.input(this.queue.shift()!)
      if (this.time >= this.end - 1e-8) this.next()
    }
  }
  private moveTo(to: number) {
    const from = this.time
    const live = this.attacking && this.ink.strokes.some((s) => s.armed)
    if (live) {
      const before = this.rig()
      this.time = to
      const after = this.rig()
      let earliest = Infinity,
        touch: Touch | undefined
      for (const stroke of this.ink.strokes) {
        if (!stroke.armed) continue
        for (const line of stroke.segments) {
          const expiry = line.time + T.life
          if (expiry <= from) continue
          const t = sweep(before.blade, after.blade, line, clamp((expiry - from) / (to - from)))
          if (t < earliest && from + (to - from) * t < expiry) {
            earliest = t
            const blade = bladeAt(before.blade, after.blade, t)
            const u = enter(line, blade, T.trace + T.sweepTolerance)
            touch = {
              stroke,
              line,
              u: isFinite(u) ? u : fraction(closest(line.a, blade), line),
              target: 'blade',
              rig: { ...before, blade },
            }
          }
        }
      }
      if (touch) {
        this.time = from + (to - from) * earliest
        this.ink.recharge(from, this.time)
        this.resolve(touch)
        return false
      }
    }
    if (this.phase === 'ready') {
      const base = this.rig(prepare(this.beat, this.progress, 0))
      this.watch.follow(
        from,
        to - from,
        this.style,
        base.blade.a,
        stance(this.beat).angle,
        this.progress < T.guardWindow,
        this.score / (this.score + T.prepScale),
      )
    }
    this.time = to
    this.ink.recharge(from, to)
    return true
  }
  private input(sample: Sample) {
    const { kind, p } = sample
    if (this.alive) {
      if (kind === 'down') this.ink.begin(p)
      const fresh = this.ink.draw(p, this.time)
      if (kind === 'down' || fresh) this.watch.seen.push({ p, time: this.time })
      if (fresh) this.fresh(fresh.s, fresh.before)
    }
    if (kind === 'up') this.ink.release()
  }
  private fresh(stroke: Stroke, first: number) {
    const rig = this.rig()
    for (const line of stroke.segments.slice(first)) {
      if (this.time - line.time >= T.life) continue
      const edge = enter(line, rig.blade, T.trace)
      let body = Infinity
      for (const part of rig.body) body = Math.min(body, enter(line, part, T.trace))
      if (!isFinite(Math.min(edge, body))) continue
      const intercept = edge <= body + 1e-8
      this.resolve({ stroke, line, u: intercept ? edge : body, target: intercept ? 'blade' : 'body', rig })
      return
    }
  }
  private resolve({ stroke, line, u, target, rig }: Touch) {
    const arc = line.start + u * line.length,
      t = stroke.tangent(arc),
      point = at(line, u)
    const p = target === 'blade' ? closest(point, rig.blade) : point
    const result: Result =
      target === 'body'
        ? 'kill'
        : this.attacking
          ? defense(angle(axis(rig.blade), t), this.end - this.time, arc / stroke.length)
          : 'guard'
    stroke.result = result
    stroke.contact = arc
    stroke.resolvedAt = this.time
    const effect = { kind: result, time: this.time, p, t, tip: rig.blade.b }
    this.effects.push(effect)
    if (result === 'kill') {
      this.score++
      this.finishing = effect
      this.switch('defeat', T.defeat)
      this.ink.release()
    } else if (result === 'guard') {
      this.lastGuard = this.time
    } else {
      this.lastDefense = result
      if (result === 'through') return
      if (result === 'slip') {
        if (!this.extended) {
          this.slipTime = this.time
          this.slipU = this.progress
          this.end += T.slipDelay
          this.extended = true
        }
        return
      }
      if (result === 'perfect') this.ink.refund()
      this.weak = result === 'weak'
      this.switch('recoil', this.weak ? T.weakRecoil : T.recoil)
    }
  }
  private switch(phase: Phase, duration: number) {
    this.origin = this.pose()
    this.phase = phase
    this.start = this.time
    this.end = this.time + duration
  }
  private cue(kind: 'rush' | 'death' | 'arrival') {
    const blade = this.rig().blade
    this.effects.push({ kind, time: this.time, p: blade.a, t: axis(blade), tip: blade.b })
  }
  private next() {
    switch (this.phase) {
      case 'approach':
      case 'recover':
      case 'reset':
      case 'cancel':
        this.watch = new Watch()
        if (this.phase !== 'cancel' && this.beat.feint) this.switch('bluff', T.bluff)
        else this.switch('ready', this.beat.prep)
        break
      case 'bluff':
        this.switch('cancel', T.reset)
        break
      case 'ready':
        this.extended = false
        this.lastDefense = undefined
        this.switch('attack', this.beat.swing)
        this.cue('rush')
        break
      case 'attack':
        this.reason =
          this.lastDefense === 'slip'
            ? 'Your stroke slipped along the edge.'
            : this.lastDefense === 'through'
              ? 'Your stroke ran parallel to the blade.'
              : this.ink.amount < T.arm * T.cost
                ? 'You ran out of ink.'
                : this.lastGuard >= this.ink.lastDraw && isFinite(this.lastGuard)
                  ? 'The guard stopped your stroke.'
                  : this.ink.lastDraw + T.life <= this.time && isFinite(this.ink.lastDraw)
                    ? 'Your ink faded before the cut.'
                    : 'The cut landed unblocked.'
        this.cue('death')
        this.switch('dead', Infinity)
        this.cancel()
        break
      case 'recoil':
        if (this.beatIndex + 1 < this.pattern.beats.length) {
          this.switch(
            'reset',
            Math.max(
              T.beatFloor - this.pattern.beats[this.beatIndex + 1].swing,
              T.reset * (this.weak ? 0.69 : 1),
            ),
          )
          this.beatIndex++
        } else this.switch('opening', this.weak ? T.weakOpen : this.style.open)
        break
      case 'opening':
        this.switch('recover', this.style.recovery)
        this.beatIndex = 0
        this.pattern = plan(this.seed, this.score, ++this.sequence)
        break
      case 'defeat':
        this.sequence = 0
        this.beatIndex = 0
        this.pattern = plan(this.seed, this.score, 0)
        this.switch('approach', T.approach)
        this.finishing = undefined
        this.cue('arrival')
        break
    }
  }
}
