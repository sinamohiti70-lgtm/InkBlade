import { type Line, type V, dist, lerp, sub, at, clamp } from './geometry'
import { T } from './tuning'

export type Result = 'strong' | 'weak' | 'slip' | 'through' | 'perfect' | 'guard' | 'hit' | 'kill'
export type Segment = Line & { time: number; start: number; length: number }
export class Stroke {
  segments: Segment[] = []
  length = 0
  result?: Result
  resolvedAt = 0
  lastLanding = -Infinity
  contact?: number
  constructor(public last: V) {}
  get armed() {
    return !this.result && this.length >= T.arm - 1e-7
  }
  append(point: V, time: number, amount: number) {
    const d = dist(this.last, point)
    if (d < T.jitter || amount <= 0) return 0
    const travel = Math.min(d, amount / T.cost),
      count = Math.ceil(travel / T.spacing)
    const stop = lerp(this.last, point, travel / d)
    for (let i = 0; i < count; i++) {
      const a = lerp(this.last, stop, i / count),
        b = lerp(this.last, stop, (i + 1) / count)
      this.segments.push({ a, b, time, start: this.length + (travel * i) / count, length: travel / count })
    }
    this.length += travel
    this.last = stop
    return Math.min(amount, travel * T.cost)
  }
  point(s: number) {
    const segment = this.segments.find((l) => s <= l.start + l.length)
    return segment ? at(segment, clamp((s - segment.start) / segment.length)) : this.last
  }
  tangent(s: number) {
    return sub(this.point(s + T.tangent), this.point(s - T.tangent))
  }
}

export type Sample = { time: number; kind: 'down' | 'move' | 'up'; p: V }
export class Ink {
  amount: number = T.capacity
  lastDraw = -Infinity
  strokes: Stroke[] = []
  active?: Stroke
  exhausted = false
  recharge(from: number, to: number) {
    this.amount = Math.min(
      T.capacity,
      this.amount + Math.max(0, to - Math.max(from, this.lastDraw + T.delay)) * T.refill,
    )
    this.strokes = this.strokes.filter(
      (s) =>
        s === this.active ||
        to <
          Math.max((s.segments.at(-1)?.time ?? -Infinity) + T.life, s.lastLanding, s.resolvedAt + T.flash) +
            T.fade,
    )
  }
  begin(p: V) {
    if (this.active) return
    this.active = new Stroke(p)
    this.strokes.push(this.active)
  }
  release() {
    this.active = undefined
    this.exhausted = false
  }
  draw(p: V, time: number) {
    const s = this.active
    if (!s || this.exhausted) return
    const before = s.armed ? s.segments.length : 0
    const cost = s.append(p, time, this.amount)
    if (!cost) return
    this.amount -= cost
    if (this.amount < 1e-8) {
      this.amount = 0
      this.exhausted = true
    }
    this.lastDraw = time
    if (s.armed) return { s, before }
  }
  refund() {
    this.amount = Math.min(T.capacity, this.amount + T.refund)
  }
}
