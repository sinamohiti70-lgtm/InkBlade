import { T } from './tuning'
export type V = { x: number; y: number }
export type Line = { a: V; b: V }
export type Capsule = Line & { r: number }
export const v = (x: number, y: number): V => ({ x, y })
export const add = (a: V, b: V) => v(a.x + b.x, a.y + b.y)
export const sub = (a: V, b: V) => v(a.x - b.x, a.y - b.y)
export const mul = (a: V, s: number) => v(a.x * s, a.y * s)
export const dot = (a: V, b: V) => a.x * b.x + a.y * b.y
export const perp = (p: V) => v(-p.y, p.x)
export const len = (p: V) => Math.hypot(p.x, p.y)
export const dist = (a: V, b: V) => len(sub(a, b))
export const unit = (p: V) => mul(p, 1 / (len(p) || 1))
export const dir = (angle: number) => v(Math.cos(angle), Math.sin(angle))
export const clamp = (n: number, l = 0, h = 1) => Math.max(l, Math.min(h, n))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const lerp = (a: V, b: V, t: number) => v(mix(a.x, b.x, t), mix(a.y, b.y, t))
export const smooth = (u: number) => clamp(u) ** 2 * (3 - 2 * clamp(u))
export const turn = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a))
export const axis = (l: Line) => sub(l.b, l.a)
export const at = (l: Line, t: number) => lerp(l.a, l.b, t)
export const fraction = (p: V, l: Line) => {
  const d = axis(l)
  return clamp(dot(sub(p, l.a), d) / (dot(d, d) || 1))
}
export const closest = (p: V, l: Line) => at(l, fraction(p, l))
export const thick = (a: V, b: V, r: number): Capsule => ({ a, b, r })
export const angle = (a: V, b: V) =>
  len(a) && len(b) ? (Math.acos(clamp(Math.abs(dot(unit(a), unit(b))))) * 180) / Math.PI : NaN
export function defense(deg: number, remaining: number, position: number) {
  const [slip, weak, strong, perfect] = T.angles
  const d = deg + 1e-8
  if (!Number.isFinite(d) || d < slip) return 'through'
  if (d < weak) return 'slip'
  if (d < strong) return 'weak'
  if (
    d >= perfect &&
    remaining >= -1e-7 &&
    remaining <= T.perfectTime + 1e-7 &&
    position >= T.margin - 1e-9 &&
    position <= 1 - T.margin + 1e-9
  )
    return 'perfect'
  return 'strong'
}

// Entry of a line into a round-ended oriented box, ordered along the drawn path.
function circle(start: V, d: V, c: V, r: number) {
  const m = sub(start, c),
    k = dot(m, m) - r * r
  if (k <= 0) return 0
  const b = dot(m, d),
    a = dot(d, d),
    disc = b * b - a * k
  if (disc < 0 || b >= 0 || !a) return Infinity
  const t = (-b - Math.sqrt(disc)) / a
  return t <= 1 ? t : Infinity
}
export function enter(l: Line, c: Capsule, padding = 0) {
  const d = axis(l),
    r = c.r + padding,
    edge = axis(c),
    w = len(edge)
  let t = circle(l.a, d, c.a, r)
  if (!w || !t) return t
  t = Math.min(t, circle(l.a, d, c.b, r))
  const x = unit(edge),
    y = perp(x),
    m = sub(l.a, c.a),
    height = dot(m, y)
  const s = Math.abs(height) <= r ? 0 : (Math.sign(height) * r - height) / dot(d, y)
  if (s >= 0 && s <= 1 && s < t) {
    const u = dot(m, x) + s * dot(d, x)
    if (u >= 0 && u <= w) t = s
  }
  return t
}
export function bladeAt(a: Capsule, b: Capsule, t: number): Capsule {
  const start = lerp(a.a, b.a, t),
    da = axis(a),
    db = axis(b)
  const u = Math.atan2(da.y, da.x),
    delta = turn(u, Math.atan2(db.y, db.x))
  return thick(start, add(start, mul(dir(u + t * delta), mix(len(da), len(db), t))), mix(a.r, b.r, t))
}
// Conservative subdivision. A rotating edge cannot close more than the guard
// translation + change in length + arc travelled by its furthest point.
export function sweep(a: Capsule, b: Capsule, path: Line, end = 1) {
  const da = axis(a),
    db = axis(b),
    al = len(da),
    bl = len(db)
  const arc = Math.abs(turn(Math.atan2(da.y, da.x), Math.atan2(db.y, db.x)))
  const speed = dist(a.a, b.a) + Math.abs(al - bl) + Math.max(al, bl) * arc + Math.abs(b.r - a.r)
  const padding = T.trace
  if (enter(path, a, padding) !== Infinity) return 0
  function search(left: number, right: number): number {
    const span = (right - left) * speed,
      mid = (left + right) / 2
    const blade = bladeAt(a, b, mid)
    if (enter(path, blade, padding + span / 2) === Infinity) return Infinity
    if (span < T.sweepTolerance) return mid
    const hit = search(left, mid)
    return isFinite(hit) ? hit : search(mid, right)
  }
  return search(0, end)
}
