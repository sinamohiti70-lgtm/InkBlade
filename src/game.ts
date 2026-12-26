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
import { guardProfile, plan, random, Watch } from './ai'
import {
  rest,
  stance,
  prepare,
  swing,
  followThrough,
  interceptPose,
  exposed,
  blend,
  solve,
  type Pose,
  type Rig,
  type View,
} from './rig'
import { T } from './tuning'
import { bindCut, type Cut } from './cuts'

type Phase =
  | 'waiting'
  | 'bluff'
  | 'cancel'
  | 'reset'
  | 'approach'
  | 'ready'
  | 'attack'
  | 'intercept'
  | 'rearm'
  | 'recoil'
  | 'opening'
  | 'recover'
  | 'hurt'
  | 'defeat'
  | 'won'
  | 'dead'
export type Effect = { kind: Result | 'rush' | 'death' | 'arrival'; time: number; p: V; t: V; tip: V }
type Incoming = { stroke: Stroke; lines: Segment[]; lands: number; seen: number; aim?: V }
type Touch = { stroke: Stroke; line: Segment; u: number; target: 'blade' | number; rig: Rig }
export class Game {
  time = 0
  tick = 0
  queue: Sample[] = []
  private incoming: Incoming[] = []
  private challenged = false
  private attempted = new WeakSet<Stroke>()
  private guardRoll: () => number
  private intercept = { target: rest, duration: 0 }
  ink = new Ink()
  watch = new Watch()
  score = 0
  health: number
  cuts: Cut[] = []
  sequence = 0
  beatIndex = 0
  phase: Phase = 'waiting'
  start = 0
  end = Infinity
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
    public readonly opponent?: number,
  ) {
    this.health = this.single ? T.duelHealth : 1
    this.pattern = plan(seed, this.rank, 0)
    this.guardRoll = random(seed ^ Math.imul(this.rank + 1, 0x436f7665))
    this.previous = this.pose()
  }
  get single() {
    return this.opponent !== undefined
  }
  get rank() {
    return this.opponent ?? this.score
  }
  get finished() {
    return this.phase === 'dead' || this.phase === 'won'
  }
  get showingCut() {
    return this.phase === 'dead' && this.time - this.start < T.screenCut
  }
  get beat() {
    return this.pattern.beats[this.beatIndex]
  }
  get style() {
    return this.pattern.style
  }
  get alive() {
    return !this.finished && this.phase !== 'defeat'
  }
  get progress() {
    return clamp((this.time - this.start) / (this.end - this.start || 1))
  }
  get attacking() {
    return this.phase === 'attack'
  }
  get attackProgress() {
    return this.attacking ? this.travel(this.time) : undefined
  }
  get preparation() {
    return clamp((this.time - this.start) / (this.beat.prep - this.beat.charge))
  }
  get windingUp() {
    return this.phase === 'ready' || this.phase === 'rearm'
  }
  get guarding() {
    return (
      this.phase === 'waiting' ||
      this.phase === 'approach' ||
      (this.phase === 'ready' && this.preparation < T.guardWindow)
    )
  }
  private get canRedirect() {
    return this.attacking || this.phase === 'rearm' || (this.phase === 'ready' && !this.guarding)
  }
  bladeAgo(ms: number) {
    const t = Math.max(this.start, this.time - ms)
    return solve(this.attackPose(t), this.view, t, this.style).blade
  }
  // A slip slows the remaining travel of both the blade and its timing bar.
  private travel(t: number) {
    return this.extended && t >= this.slipTime
      ? this.slipU + ((1 - this.slipU) * (t - this.slipTime)) / (this.end - this.slipTime)
      : clamp((t - this.start) / this.beat.swing)
  }
  private attackPose(t: number) {
    return swing(this.beat, clamp((t - this.start) / this.beat.swing), this.travel(t))
  }
  // Apply the defensive motion after the regular stance blend. Keeping the
  // two angles separate avoids a change of rotation direction near ±π.
  private guardPose(base: Pose, weight = 1): Pose {
    return {
      ...base,
      angle: base.angle + this.watch.offset * weight,
      grip: { x: base.grip.x, y: base.grip.y + (weight * this.watch.lift) / base.size },
    }
  }
  pose(): Pose {
    const u = this.progress,
      b = this.beat,
      open = exposed(b)
    switch (this.phase) {
      case 'waiting':
        return this.guardPose(stance(b))
      case 'bluff':
        return blend(
          this.origin,
          prepare({ ...b, direction: (b.direction + 2) % 8, wind: b.wind - 0.9 }, 1),
          smooth(u),
        )
      case 'reset':
      case 'cancel':
        return blend(this.origin, stance(b), smooth(u))
      case 'approach': {
        const start = stance(b)
        return this.guardPose(
          blend(
            {
              ...start,
              x: b.side + (b.direction % 2 === 0 ? -132 : 132),
              size: 0.52,
              step: -1,
              angle: start.angle + Math.sign(start.grip.x) * 0.36,
            },
            start,
            smooth(u),
          ),
        )
      }
      case 'ready': {
        const weight = 1 - smooth((this.preparation - T.guardWindow) / (T.raised - T.guardWindow))
        return this.guardPose(prepare(b, this.preparation), weight)
      }
      case 'intercept':
        return blend(
          this.origin,
          this.intercept.target,
          smooth((this.time - this.start) / this.intercept.duration),
        )
      case 'rearm':
        return blend(this.origin, prepare(b, 1), smooth(u / T.raised))
      case 'attack':
        return this.attackPose(this.time)
      case 'dead':
        return followThrough(b, this.origin, this.time - this.start)
      case 'recoil':
        return blend(
          this.origin,
          open,
          smooth((this.time - this.start - T.contact) / (this.end - this.start - T.contact)),
        )
      case 'opening':
        return open
      case 'hurt': {
        const p = blend(this.origin, prepare(b, 0), smooth(u))
        const kick = Math.sin(Math.PI * smooth(u)) * (1 - u)
        return { ...p, low: p.low + 36 * kick, lean: p.lean - 54 * kick }
      }
      case 'recover':
        return blend(this.origin, prepare(b, 0), smooth(u))
      default:
        return this.origin
    }
  }
  rig(p = this.pose()) {
    return solve(p, this.view, this.alive ? this.time : this.start, this.style)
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
    if (this.phase === 'dead') return this.rig()
    return this.rig(
      !this.alive ? this.origin : blend(this.previous, this.pose(), clamp((target - this.time) / T.step)),
    )
  }
  private step(to: number) {
    while (this.time < to - 1e-8 || this.queue[0]?.time <= to || this.incoming[0]?.lands <= to) {
      if (this.finished) {
        this.time = to
        this.queue = []
        return
      }
      const landing = this.incoming[0]?.lands ?? Infinity
      const until = Math.max(this.time, Math.min(to, this.queue[0]?.time ?? Infinity, landing, this.end))
      if (until > this.time) {
        if (!this.moveTo(until)) continue
      }
      // At impact a simultaneous contact takes precedence over a lethal cut.
      while (this.queue[0]?.time <= this.time) this.input(this.queue.shift()!)
      while (this.incoming[0]?.lands <= this.time) {
        const strike = this.incoming.shift()!
        if (!strike.stroke.result && this.alive) this.land(strike)
      }
      if (this.time >= this.end - 1e-8) this.next()
    }
  }
  private redirect() {
    const threat = this.incoming.find(
      (a) =>
        a.aim &&
        a.seen <= this.time &&
        !this.attempted.has(a.stroke) &&
        (!this.attacking || a.lands <= this.end),
    )
    if (!threat?.aim) return
    // One decision per threatening stroke, regardless of pointer sample rate.
    // A mistake leaves the original attack intact. No roll awards a block.
    this.attempted.add(threat.stroke)
    const profile = guardProfile(this.style, this.rank)
    if (this.guardRoll() < profile.fault) return
    const origin = this.pose()
    this.intercept = interceptPose(origin, this.rig(origin), threat.aim, profile.speed)
    this.switch('intercept', this.intercept.duration + T.guardHold)
  }
  private moveTo(to: number) {
    const from = this.time
    if (this.canRedirect && this.incoming.length) this.redirect()
    const guarding = this.guarding
    const observed =
      guarding || this.phase === 'intercept'
        ? this.incoming.filter((a) => !a.stroke.result && a.seen <= from)
        : []
    const live = this.attacking && this.ink.strokes.some((s) => s.armed)
    const before = live || observed.length ? this.rig() : undefined
    const { offset, lift } = this.watch
    if (guarding && (observed.length || offset || lift)) {
      const pose = this.pose()
      const grip = this.rig(pose).blade.a
      const neutral = { x: grip.x, y: grip.y - lift }
      const aim = observed.find((a) => a.aim)?.aim
      if (aim || from - this.lastGuard >= T.guardHold) {
        this.watch.follow(
          to - from,
          aim,
          neutral,
          pose.angle - offset,
          guardProfile(this.style, this.rank).speed,
        )
      }
    }
    if (before) {
      this.time = to
      const after = this.rig()
      let earliest = Infinity,
        touch: Touch | undefined
      const scan = (stroke: Stroke, lines: Segment[]) => {
        for (const line of lines) {
          const expiry = live ? line.time + T.life : Infinity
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
      // A guard can physically meet a cut in flight. Live edge contacts
      // instead use the parry rules and the original 300 ms trace lifetime.
      if (live) {
        for (const stroke of this.ink.strokes) if (stroke.armed) scan(stroke, stroke.segments)
      } else {
        for (const a of observed) scan(a.stroke, a.lines)
      }
      if (touch) {
        this.time = from + (to - from) * earliest
        this.watch.offset = offset + (this.watch.offset - offset) * earliest
        this.watch.lift = lift + (this.watch.lift - lift) * earliest
        this.ink.recharge(from, this.time)
        this.resolve(touch)
        return false
      }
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
      if (fresh) this.fresh(fresh.s, fresh.before)
    }
    if (kind === 'up') this.ink.release()
  }
  private fresh(stroke: Stroke, first: number) {
    // The first armed stroke counts even if it misses or is drawn during approach.
    if (!this.challenged) {
      this.challenged = true
      if (this.phase === 'waiting') this.beginBeat()
    }
    const rig = this.rig()
    const lines = stroke.segments.slice(first).filter((l) => this.time - l.time < T.life)
    if (!lines.length) return
    let aim: V | undefined
    for (const line of lines) {
      if (this.attacking) {
        const u = enter(line, rig.blade, T.trace)
        if (isFinite(u)) {
          this.resolve({ stroke, line, u, target: 'blade', rig })
          return
        }
      }
      // Estimate the threatened point from these samples only. Later
      // segments must wait out their own reaction delay.
      if (!aim) {
        for (const part of rig.body) {
          const t = enter(line, part, T.trace)
          if (isFinite(t)) {
            aim = at(line, t)
            break
          }
        }
      }
    }
    const lands = this.time + T.attackDelay
    stroke.lastLanding = lands
    const profile = guardProfile(this.style, this.rank)
    const delay = this.canRedirect ? profile.reflex : profile.reaction
    this.incoming.push({ stroke, lines, aim, lands, seen: this.time + delay })
  }

  private land({ stroke, lines }: Incoming) {
    // Nothing was reserved at draw time. Recheck the current pose at impact.
    const rig = this.rig()
    for (const line of lines) {
      const edge = enter(line, rig.blade, T.trace)
      let body = Infinity,
        part = -1
      for (let i = 0; i < rig.body.length; i++) {
        const contact = enter(line, rig.body[i], T.trace)
        if (contact < body) {
          body = contact
          part = i
        }
      }
      if (!isFinite(Math.min(edge, body))) continue
      const intercept = edge <= body + 1e-8
      this.resolve(
        { stroke, line, u: intercept ? edge : body, target: intercept ? 'blade' : part, rig },
        true,
      )
      return
    }
  }
  private resolve({ stroke, line, u, target, rig }: Touch, landing = false) {
    const arc = line.start + u * line.length,
      t = stroke.tangent(arc),
      point = at(line, u)
    const p = target === 'blade' ? closest(point, rig.blade) : point
    let result: Result
    if (target === 'blade') {
      result =
        this.attacking && !landing
          ? defense(angle(axis(rig.blade), t), this.end - this.time, arc / stroke.length)
          : 'guard'
    } else {
      this.health--
      result = this.health === 0 ? 'kill' : 'hit'
      if (result === 'hit') this.cuts.push(bindCut(rig, target, point, t.x || t.y ? t : axis(line)))
    }
    stroke.result = result
    this.incoming = this.incoming.filter((a) => a.stroke !== stroke)
    stroke.contact = arc
    stroke.resolvedAt = this.time
    const effect = { kind: result, time: this.time, p, t, tip: rig.blade.b }
    this.effects.push(effect)
    if (result === 'hit') {
      this.recover('hurt')
    } else if (result === 'kill') {
      if (!this.single) this.score++
      this.finishing = effect
      this.incoming = []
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
  private beginBeat() {
    if (this.phase !== 'cancel' && this.beat.feint) this.switch('bluff', T.bluff)
    else this.switch('ready', this.beat.prep)
  }
  private recover(phase: 'hurt' | 'recover') {
    this.switch(phase, this.style.recovery)
    this.beatIndex = 0
    this.pattern = plan(this.seed, this.rank, ++this.sequence)
  }
  private next() {
    switch (this.phase) {
      case 'approach':
        if (this.challenged) this.beginBeat()
        else this.switch('waiting', Infinity)
        break
      case 'hurt':
      case 'recover':
      case 'reset':
      case 'cancel':
        this.watch = new Watch()
        this.beginBeat()
        break
      case 'bluff':
        this.switch('cancel', T.reset)
        break
      case 'intercept':
        // Breaking a swing cancels its lethal deadline. Telegraph the next
        // attempt from the actual guard pose before making the blade live.
        this.switch('rearm', T.rearm)
        break
      case 'ready':
      case 'rearm':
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
        this.incoming = []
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
        this.recover('recover')
        break
      case 'defeat':
        if (this.single) {
          this.switch('won', Infinity)
          this.cancel()
          break
        }
        this.health = 1
        this.challenged = false
        this.sequence = 0
        this.beatIndex = 0
        this.pattern = plan(this.seed, this.score, 0)
        this.guardRoll = random(this.seed ^ Math.imul(this.score + 1, 0x436f7665))
        this.watch = new Watch()
        this.switch('approach', T.approach)
        this.finishing = undefined
        this.cue('arrival')
        break
    }
  }
}
