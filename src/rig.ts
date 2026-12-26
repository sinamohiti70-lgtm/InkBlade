import {
  v,
  add,
  sub,
  mul,
  dir,
  dist,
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
  const offset = add(mul(axis, -beat.mirror * (follow ? 316 : 285)), mul(motion, follow ? -47 : -234))
  if (beat.direction === 1 || beat.direction === 3) {
    // Raise both wrists past the temple before the descending diagonal.
    return v((beat.direction === 1 ? 1 : -1) * (follow ? 251 : 138), follow ? -295 : -479)
  }
  if (beat.direction === 6) return v(offset.x, follow ? -143 : 16)
  return v(offset.x, clamp(offset.y - 157, -445, -31))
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
export function prepare(beat: Beat, u: number) {
  const start = stance(beat),
    wind = smooth((u - T.windup) / (T.raised - T.windup))
  const side = Math.sign(start.grip.x)
  return blend(
    start,
    {
      ...start,
      lean: -27 * side,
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
  const start = prepare(beat, 1),
    end = {
      ...rest,
      x: beat.side,
      lean: 55 * side,
      low: 12,
      size: 1,
      grip: anchor(beat, true),
      angle: beat.cut,
      reach: 1.08,
      step: 2,
    }
  // Ease out of the loaded stance, then carry the edge across the screen.
  const drive = (t: number) => t * t * (2 - t)
  const p = blend(start, end, drive(u))
  const blade = blend(start, end, drive(bladeU))
  return { ...p, grip: blade.grip, angle: blade.angle, reach: blade.reach }
}

// Carry the wrists past contact and let the hips settle over the planted feet.
export function followThrough(beat: Beat, impact: Pose, elapsed: number): Pose {
  const motion = dir((beat.direction * Math.PI) / 4)
  const u = clamp(elapsed / T.followThrough)
  const carry = 1 - (1 - u) ** 2
  const settle = smooth(u)
  return {
    ...impact,
    lean: impact.lean + motion.x * 32 * settle,
    low: impact.low + (17 + motion.y * 19) * settle,
    grip: add(impact.grip, mul(motion, 138 * carry)),
    // On diagonals, lead with the hands to keep the tip moving past the corner.
    angle: impact.angle - beat.mirror * (beat.direction % 2 ? 0.28 : 0.66) * carry,
    reach: impact.reach - 0.16 * settle,
  }
}
// Fold the hands toward the center for a low block so either ankle is in
// reach. The body sinks into the stance while the feet stay planted.
export function interceptPose(origin: Pose, rig: Rig, aim: V, speed: number) {
  const { hip, blade, s } = rig
  const low = aim.y >= hip.y - 20 * s
  const side = Math.sign(origin.grip.x) || 1
  const sink = low ? Math.max(0, 46 - origin.low) : 0
  const grip = low ? v(side * 114, -195) : v(side * 250, -272)
  const guard = add(hip, v(grip.x * s, (grip.y + sink) * s))
  const angle = Math.atan2(aim.y - guard.y, aim.x - guard.x)
  const target = { ...origin, low: origin.low + sink, reach: 1, angle, grip }
  // Smoothstep reaches 1.5 times the average angular and linear velocity.
  const duration = Math.max(
    T.interceptMin,
    (1.5 * Math.abs(turn(origin.angle, angle))) / (T.interceptTurn * speed),
    (1.5 * dist(blade.a, guard)) / (T.interceptTravel * speed),
  )
  return { target, duration }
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
