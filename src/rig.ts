import {
  v,
  add,
  sub,
  mul,
  dir,
  len,
  unit,
  perp,
  thick,
  lerp,
  mix,
  turn,
  smooth,
  clamp,
  type V,
  type Capsule,
} from './geometry'
import { T } from './tuning'
import type { Beat, Style } from './ai'

export type View = { w: number; h: number }
export type Pose = {
  x: number
  size: number
  lean: number
  low: number
  grip: V
  angle: number
  reach: number
  step: number
}
export const rest: Pose = {
  x: 0,
  size: 0.86,
  lean: 0,
  low: 0,
  grip: v(252, -320),
  angle: 2.61,
  reach: 0.95,
  step: 0,
}
export function blend(a: Pose, b: Pose, k: number): Pose {
  return {
    x: mix(a.x, b.x, k),
    size: mix(a.size, b.size, k),
    lean: mix(a.lean, b.lean, k),
    low: mix(a.low, b.low, k),
    grip: lerp(a.grip, b.grip, k),
    angle: a.angle + turn(a.angle, b.angle) * k,
    reach: mix(a.reach, b.reach, k),
    step: mix(a.step, b.step, k),
  }
}
function anchor(beat: Beat, follow: boolean) {
  const motion = dir((beat.direction * Math.PI) / 4)
  const axis = perp(motion)
  // Project the hands onto the winding side of the cut, then drive them forward.
  const offset = add(mul(axis, -beat.mirror * (follow ? 336 : 270)), mul(motion, follow ? -149 : -219))
  if (beat.direction === 1 || beat.direction === 3) {
    // Raise both wrists past the temple before the descending diagonal.
    return v((beat.direction === 1 ? 1 : -1) * (follow ? 197 : 157), follow ? -379 : -479)
  }
  return v(offset.x, clamp(offset.y - 157, -432, -31))
}
export function stance(b: Beat) {
  const side = Math.cos(b.wind - 0.44 * b.mirror) > 0.05 ? -1 : 1
  return {
    ...rest,
    x: b.side,
    grip: v(side * rest.grip.x, rest.grip.y),
    angle: side === 1 ? rest.angle : Math.PI - rest.angle,
  }
}
export function prepare(beat: Beat, u: number, offset: number) {
  const start = stance(beat),
    wind = smooth((u - T.guardWindow) / (1 - T.guardWindow))
  const side = Math.sign(start.grip.x)
  return blend(
    { ...start, angle: start.angle + offset },
    {
      ...start,
      lean: 53 * side,
      low: -26,
      size: 0.92,
      grip: anchor(beat, false),
      angle: beat.wind,
      reach: 0.78,
      step: 1,
    },
    wind,
  )
}
export function swing(beat: Beat, u: number, bladeU = u) {
  const side = Math.sign(stance(beat).grip.x)
  const start = prepare(beat, 1, 0),
    end = {
      ...rest,
      x: beat.side,
      lean: 50 * side,
      low: 12,
      size: 1,
      grip: anchor(beat, true),
      angle: beat.cut,
      reach: 1.08,
      step: 2,
    }
  const p = blend(start, end, 0.3 * u + 0.7 * u * u)
  const blade = blend(start, end, 0.3 * bladeU + 0.7 * bladeU * bladeU)
  return { ...p, grip: blade.grip, angle: blade.angle, reach: blade.reach }
}
export function exposed(beat: Beat): Pose {
  const sign = Math.sign(stance(beat).grip.x)
  return {
    ...rest,
    x: beat.side + 34 * sign,
    lean: -70 * sign,
    low: 34,
    size: 0.95,
    grip: v(280 * sign, -158),
    angle: sign === 1 ? 0.81 : Math.PI - 0.81,
    reach: 0.68,
  }
}
export type Rig = ReturnType<typeof solve>
function elbow(a: V, b: V, bend: number, size: number) {
  const d = sub(b, a),
    extent = 190 * size
  const offset = Math.sqrt(Math.max(0, extent * extent - len(d) ** 2 / 4))
  return add(lerp(a, b, 0.48), mul(perp(unit(d)), bend * (size * 15 + offset * 0.31)))
}
// All coordinates are in the same combat plane. Grip acts as the anchor. A
// foreshortened edge and hilt fit against the viewport before the arm IK solve.
export function solve(p: Pose, view: View, time: number, style: Style) {
  const s = p.size * (style.name === 'Berserker' ? 1.035 : 1),
    air = Math.sin(time * 0.003) * 5
  const hip = v(500 + p.x - p.lean * 0.44, 888 + s * (-245 + p.low + air * 0.35))
  const point = (x: number, y: number) => add(hip, v(x * s, y * s))
  const neck = point(p.lean * 1.56, -269 + air + style.low)
  const head = add(neck, v(p.lean * 0.53 * s, -88 * s))
  const center = point(p.lean * 0.57, -122 + air * 0.35)
  const left = point(-328, 249 - p.low - air * 0.35 - Math.max(0, Math.sin(p.step * Math.PI)) * T.lift)
  const right = point(247, 201 - p.low - air * 0.35 - Math.max(0, -Math.sin(p.step * Math.PI)) * T.lift)
  const knees = [
    add(lerp(hip, left, 0.55), v(-74 * s, -70 * s)),
    add(lerp(hip, right, 0.61), v(41 * s, -56 * s)),
  ]
  const side = clamp(p.grip.x / 90, -1, 1)
  const shoulders = [add(neck, v(29 * s * side, -5 * s)), add(neck, v(-33 * s * side, 23 * s))]
  const margin = 32
  const direction = dir(p.angle)
  const anchor = point(p.grip.x, p.grip.y + air)
  const hilt = T.handle * s
  const fit = (n: number, d: number, r: number) =>
    clamp(n, 500 - d / 2 + margin + Math.max(0, r * hilt), 500 + d / 2 - margin + Math.min(0, r * hilt))
  const guard = v(fit(anchor.x, view.w, direction.x), fit(anchor.y, view.h, direction.y))
  function available(d: number, start: number, size: number) {
    if (Math.abs(d) < 1e-8) return Infinity
    return (500 + Math.sign(d) * (size / 2 - margin) - start) / d
  }
  const length = Math.min(
    T.sword * s * p.reach,
    available(direction.x, guard.x, view.w),
    available(direction.y, guard.y, view.h),
  )
  const tip = add(guard, mul(direction, length))
  const pommel = add(guard, mul(direction, -hilt))
  const hands = [lerp(guard, pommel, 0.78), lerp(guard, pommel, 0.24)]
  const elbows = hands.map((hand, i) => elbow(shoulders[i], hand, (i ? 1 : -1) * side, s))
  const body: Capsule[] = [
    thick(head, head, T.head * s),
    thick(neck, center, 33 * s),
    thick(center, hip, T.trunk * s),
  ]
  for (let i = 0; i < 2; i++)
    body.push(
      thick(hip, knees[i], 25 * s),
      thick(knees[i], i ? right : left, 21 * s),
      thick(shoulders[i], elbows[i], T.limb * s),
      thick(elbows[i], hands[i], T.limb * s),
      thick(hands[i], hands[i], 32 * s),
    )
  return {
    s,
    hip,
    neck,
    head,
    center,
    left,
    right,
    knees,
    shoulders,
    hands,
    elbows,
    pommel,
    body,
    blade: thick(guard, tip, T.blade * s),
    style,
  }
}
