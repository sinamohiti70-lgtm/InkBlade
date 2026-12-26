import { T, roster, type Style } from './tuning'
import { type V, clamp, turn } from './geometry'
export { roster, type Style }
export type Beat = {
  direction: number
  prep: number
  swing: number
  wind: number
  cut: number
  side: number
  feint: boolean
  charge: number
  mirror: number
}
export function random(seed: number) {
  let n = seed
  return () => {
    n = (n + 0x6d2b79f5) | 0
    let k = Math.imul(n ^ (n >>> 15), 1 | n)
    k = (k + Math.imul(k ^ (k >>> 7), 61 | k)) ^ k
    return ((k ^ (k >>> 14)) >>> 0) / 4294967296
  }
}
function choose(weights: number[], rnd: () => number) {
  let d = rnd() * weights.reduce((total, w) => total + w, 0)
  for (let i = 0; i < weights.length; i++) if ((d -= weights[i]) <= 0) return i
  return weights.length - 1
}
export function plan(seed: number, index: number, sequence: number) {
  const roll = random(seed + Math.imul(index, 3917))
  const pressure = index / (index + T.prepScale)
  const rank =
    index < roster.length ? index : choose([0.4, 0.9, 1.3, 1.2, 1.2, 1.4, 1 + 2 * pressure], roll)
  const style = roster[rank]
  const rnd = random(seed + index * 7129 + sequence * 1597)
  const n =
    1 +
    choose(
      style.combo.map((w, i) => w * (1 + pressure * i)),
      rnd,
    )
  const beats: Beat[] = []
  for (let i = 0; i < n; i++) {
    const first = index === 0 && sequence === 0
    let direction = first
      ? 2
      : rank === 2 && rnd() < 0.85
        ? 1 + 2 * Math.floor(rnd() * 4)
        : Math.floor(rnd() * 8)
    if (direction === beats.at(-1)?.direction) direction = (direction + 3) % 8
    const mirror = direction === 3 || direction === 4 || direction === 5 ? -1 : 1
    const motion = (direction * Math.PI) / 4
    const normal = motion + (mirror * Math.PI) / 2
    const charge = first || rnd() > style.charge ? 0 : T.charge * (0.73 + rnd())
    const variance = first ? 0 : (rnd() - 0.5) * 2 * T.jitterTime * (rank === 5 ? 2 : 1)
    const prep =
      T.prepFloor + (T.prep - T.prepFloor) * (1 - pressure) * style.speed * (i ? 0.68 : 1) + variance
    const swing = T.swingFloor + ((T.swing - T.swingFloor) / (1 + index / T.swingScale)) * style.speed
    beats.push({
      direction,
      mirror,
      wind: normal + 0.44 * mirror,
      cut: normal - 0.49 * mirror,
      side: first ? 0 : (rnd() * 2 - 1) * Math.min(T.maxStep, style.step * (1 + pressure * 0.35)),
      prep: Math.max(T.prepFloor, prep) + charge,
      charge,
      swing: Math.max(T.swingFloor, swing),
      feint: rnd() < style.feint,
    })
  }
  return { style, beats }
}

// Defense ramps faster than the tempo of enemy cuts, including repeat encounters.
export function guardProfile(style: Style, score: number) {
  const progress = score / (score + T.guardScale)
  const reaction = style.react * (T.reactionFactor - T.reactionGain * progress)
  return {
    reaction: Math.max(T.reactionFloor, Math.round(reaction)),
    reflex: Math.max(T.reactionFloor, Math.round(reaction * T.interceptReaction)),
    speed: 1 + progress * T.guardAcceleration,
    fault: T.interceptFault + progress * (T.faultFloor - T.interceptFault),
  }
}

// Only a delayed, already visible threat is passed to the guard controller.
export class Watch {
  offset = 0
  lift = 0
  follow(dt: number, target: V | undefined, grip: V, base: number, speedFactor: number) {
    const speed = T.guardSpeed * dt * speedFactor
    const lift = target ? clamp((target.y - grip.y) * 0.4, -T.guardLift, T.guardLift) : 0
    const angle = target ? Math.atan2(target.y - grip.y - lift, target.x - grip.x) : base
    const desired = clamp(turn(base, angle), -T.guardReach, T.guardReach)
    const limit = target ? speed : speed * 0.52
    this.offset += clamp(desired - this.offset, -limit, limit)
    this.lift += clamp(lift - this.lift, -limit * T.guardLift, limit * T.guardLift)
  }
}
