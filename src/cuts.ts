import { add, at, axis, dir, dot, enter, len, mul, perp, sub, unit, type Line, type V } from './geometry'
import type { Rig } from './rig'

// Store both ends in the struck body's local coordinates. A limb can stretch
// and turn, while the circular head and hands rotate with the face and grip.
export type Cut = Line & { part: number }

export function faceAngle(rig: Rig) {
  return (rig.hip.x - rig.head.x) * -0.00086
}

export function onHand(rig: Rig, cut: Cut) {
  return rig.hands.includes(rig.body[cut.part].a)
}

function frame(rig: Rig, part: number) {
  const bone = rig.body[part]
  let x = axis(bone)
  if (bone.a === bone.b) {
    const facing = bone.a === rig.head ? dir(faceAngle(rig)) : unit(axis(rig.blade))
    x = mul(facing, bone.r)
  }
  const y = mul(perp(unit(x)), bone.r)
  return { origin: bone.a, x, y }
}

export function bindCut(rig: Rig, part: number, point: V, tangent: V): Cut {
  const bone = rig.body[part]
  const { origin, x, y } = frame(rig, part)
  const local = (p: V) => {
    const offset = sub(p, origin)
    return { x: dot(offset, x) / dot(x, x), y: dot(offset, y) / dot(y, y) }
  }
  // Clip the slash to the capsule, pulling a grazing touch just inside the ink.
  const d = unit(tangent),
    normal = perp(d)
  const a = dot(sub(bone.a, point), normal),
    b = dot(sub(bone.b, point), normal)
  const gap = a * b <= 0 ? 0 : Math.abs(a) < Math.abs(b) ? a : b
  const center = add(point, mul(normal, Math.sign(gap) * Math.max(0, Math.abs(gap) - bone.r * 0.84)))
  const reach = mul(d, len(axis(bone)) + bone.r * 3)
  const path = { a: sub(center, reach), b: add(center, reach) }
  const reverse = { a: path.b, b: path.a }
  return { part, a: local(at(path, enter(path, bone))), b: local(at(reverse, enter(reverse, bone))) }
}

export function cutLine(rig: Rig, cut: Cut): Line {
  const { origin, x, y } = frame(rig, cut.part)
  const world = (p: V) => add(origin, add(mul(x, p.x), mul(y, p.y)))
  return { a: world(cut.a), b: world(cut.b) }
}
