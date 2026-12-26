import { type C, black, ivory, red, brush, line, oval, polygon, streak } from './brush'
import { type Rig } from './rig'
import { type V, v, add, mul, perp, unit, axis, lerp } from './geometry'
import { random } from './ai'
import { T } from './tuning'
import { cutLine, faceAngle, onHand, type Cut } from './cuts'

function disk(c: C, p: V, r: number, color = black) {
  const rnd = random(61)
  oval(c, p, r, r * 0.964, color)
  for (let i = 0; i < 46; i++) {
    const a = rnd() * Math.PI * 2,
      off = r * (0.96 + rnd() * 0.068)
    c.beginPath()
    c.ellipse(p.x, p.y, off, off * 0.965, 0, a, a + 0.05 + rnd() * 0.44)
    c.strokeStyle = color
    c.lineWidth = rnd() * 2 + 0.35
    c.stroke()
  }
}
function face(c: C, rig: Rig, time: number) {
  const { head: p, s } = rig,
    name = rig.style.name
  const band =
    name === 'Apprentice' || name === 'Berserker'
      ? red
      : name === 'Trickster'
        ? '#942850'
        : name === 'Master'
          ? ivory
          : '#6e6050'
  c.save()
  c.translate(p.x, p.y)
  c.scale(s, s)
  c.rotate(faceAngle(rig))
  const rnd = random(81)
  brush(c, [v(-7, -82), v(-11, -120), v(-58, -155), v(-112, -134)], [9, 21, 17, 0])
  for (let i = 0; i < 36; i++) {
    const y = rnd() * 56
    c.beginPath()
    c.moveTo(-5, -98)
    c.quadraticCurveTo(-20 + rnd() * 22, -218 + y, -60 - rnd() * 79, -178 + y * 1.1)
    c.quadraticCurveTo(-13, -202 + y, 1, -97)
    c.fillStyle = black
    c.fill()
  }
  disk(c, v(-5, -108), 14)
  disk(c, v(0, 0), T.head)
  for (const side of [-1, 1]) {
    c.save()
    c.scale(side, 1)
    c.beginPath()
    c.moveTo(10, 40)
    c.lineTo(69, 10)
    c.quadraticCurveTo(49, 50, 10, 40)
    c.fillStyle = ivory
    c.fill()
    c.restore()
  }
  for (let j = 0; j < (name === 'Apprentice' || name === 'Trickster' ? 2 : 0); j++) {
    const pts = [],
      width = []
    for (let i = 0; i <= 24; i++) {
      const x = i / 24,
        z = Math.sin(x * 8 - time * 0.005 + j) * 18 * Math.sin(x * 2.5)
      pts.push(v(-76 - x * (j ? 297 : 260), -39 + z - (j ? 1 : 98) * x + Math.sin(x * 5 + j) * 14))
      width.push((i === 24 ? 0 : 10 + Math.sin(x * 11) * 3) * (1 - x ** 8))
    }
    brush(c, pts, width, band, 28 + j, 0.85)
  }
  brush(
    c,
    [v(-102, -51), v(-66, -43), v(-18, -35), v(37, -35), v(92, -47)],
    [13, 18, 19, 17, 14],
    band,
    13,
    1.4,
  )
  brush(c, [v(-100, -59), v(-65, -49), v(-20, -45), v(78, -50)], [1, 3, 2, 0], '#fba48366', 45, 0.2)
  disk(c, v(-97, -53), 15, band)
  c.restore()
}

export function shadow(c: C, rig: Rig) {
  const { left, right, s } = rig
  c.save()
  c.globalAlpha = 0.47
  brush(
    c,
    [add(left, v(-138, 28)), left, add(rig.hip, v(10, 222 * s)), right, add(right, v(214, 10))],
    [0, 9, 21, 11, 0],
    black,
    40,
    2,
  )
  const rnd = random(32)
  for (let i = 0; i < 42; i++) {
    const a = add(lerp(left, right, rnd()), v(30 * rnd(), 20 * rnd()))
    c.globalAlpha = rnd() * 0.78
    streak(c, a, add(a, v(-rnd() * 190, 6 + rnd() * 36)), rnd() * 7, black)
  }
  c.restore()
}
export function body(c: C, rig: Rig, time: number) {
  const { hip, center, neck, left, right, knees, shoulders, hands, elbows, s } = rig
  const name = rig.style.name
  const radius = (n: number) => n * s
  const limb = (points: V[], r: number[], seed: number) =>
    brush(c, points, r.map(radius), black, seed, (name === 'Berserker' ? 3.4 : 1.35) * s)
  for (const i of [1, 0]) {
    const foot = i ? right : left,
      sign = i ? 1 : -1
    limb([add(hip, v(0, -8)), knees[i], foot], [25, 25, i ? 19 : 29], i + 5)
    disk(c, knees[i], 25 * s)
    limb(
      [
        add(foot, v(-sign * 23 * s, 7 * s)),
        add(foot, v(sign * 14 * s, -3 * s)),
        add(foot, v(sign * 68 * s, 1 * s)),
        add(foot, v(sign * 126 * s, 12 * s)),
      ],
      [9, 23, 17, 0],
      24,
    )
    disk(c, foot, 21 * s)
  }
  limb([hip, center, neck], [28, 27, 40], 6)
  disk(c, hip, 27 * s)
  disk(c, neck, 38 * s)
  for (const i of [0, 1]) {
    limb([shoulders[i], elbows[i], hands[i]], [22, 17, i ? 19 : 16], 14 + i)
    disk(c, shoulders[i], 23 * s)
  }
  if (name === 'Guardian') {
    for (const i of [0, 1]) {
      const a = shoulders[i],
        side = i * 2 - 1
      for (let j = 0; j < 3; j++) {
        const q = add(a, v(side * 100, j * 29 - 14))
        brush(c, [add(a, v(0, j * 23 - 6)), q, add(q, v(41 * side, 15))], [29, 22, 2], black, j, 1.8)
        line(c, [add(a, v(0, j * 23 + 14)), add(q, v(20 * side, 13))], 3, '#ba9665')
      }
    }
  }
  if (['Ronin', 'Master', 'Assassin'].includes(name)) {
    const scarf = name === 'Assassin',
      q = scarf ? neck : lerp(hip, center, 0.35)
    const color = scarf ? '#ad3426' : name === 'Ronin' ? '#7d3824' : ivory
    for (let i = 0; i < 2; i++) {
      const a = add(q, v(-30, i * 8)),
        b = add(a, v(scarf ? -171 : -249, (scarf ? -56 : 85) + i * 39))
      brush(
        c,
        [a, add(lerp(a, b, 0.45), v(26, 24 * Math.sin(time * 0.007 + i))), b],
        [14, 12, 0],
        color,
        i,
        1,
      )
    }
    brush(c, [add(q, v(-42, 11)), add(q, v(39, -9))], [17, 19], color)
  }
  face(c, rig, time)
}

export function scars(c: C, rig: Rig, cuts: Cut[], hands: boolean) {
  if (!cuts.length) return
  c.save()
  c.globalCompositeOperation = 'source-atop'
  for (const cut of cuts) {
    if (onHand(rig, cut) !== hands) continue
    const { a, b } = cutLine(rig, cut)
    const s = rig.s
    brush(c, [a, lerp(a, b, 0.38), lerp(a, b, 0.74), b], [0, 7 * s, 5 * s, 0], '#d73822', 81, 0.45)
    streak(c, lerp(a, b, 0.02), lerp(a, b, 0.98), 3.6 * s, ivory)
  }
  c.restore()
}

export function katana(c: C, rig: Rig) {
  const { blade, pommel, s, hands } = rig
  const d = unit(axis(blade)),
    n = perp(d)
  const point = (u: number, w: number) => add(lerp(blade.a, blade.b, u), mul(n, w * s))
  const handle = (u: number, w: number) => add(lerp(blade.a, pommel, u), mul(n, w * s))
  polygon(
    c,
    [
      point(0, 12),
      point(0.57, 11),
      point(0.94, 9),
      point(1, 5),
      point(0.934, -8),
      point(0.5, -12),
      point(0, -13),
    ],
    '#110f0d',
  )
  line(c, [point(0, -10), point(0.5, -9), point(0.935, -6), point(0.99, 4)], 2 * s, ivory)
  polygon(c, [point(0.93, -6), point(0.99, 4), point(0.957, 2)], ivory)
  line(c, [blade.a, pommel], 39 * s, black)
  disk(c, pommel, 18 * s)
  for (let i = 1; i < 13; i++) {
    const u = i / 13
    polygon(c, [handle(u, -10), handle(u - 0.044, 0), handle(u, 10), handle(u + 0.044, 0)], '#edd6be')
    line(c, [handle(u - 0.02, 18), handle(u + 0.05, -17)], 1 * s, '#b39881')
  }
  hands.forEach((hand, i) => {
    disk(c, hand, 36 * s)
    for (let j = -1; j < 2; j++) {
      const p = add(hand, mul(d, (i * 2 + j * 12) * s))
      c.beginPath()
      const a = add(p, mul(n, -32 * s)),
        b = add(p, mul(n, 31 * s))
      c.moveTo(a.x, a.y)
      const q = add(p, mul(d, 16 * s))
      c.quadraticCurveTo(q.x, q.y, b.x, b.y)
      c.strokeStyle = '#8a7563'
      c.lineWidth = s
      c.stroke()
    }
  })
  const a = Math.atan2(d.y, d.x)
  oval(c, blade.a, 21 * s, 50 * s, ivory, a)
  oval(c, blade.a, 20 * s, 47 * s, black, a)
  oval(c, point(0.012, 0), 15 * s, 42 * s, '#b39881', a)
  oval(c, point(0.014, 0), 14 * s, 40 * s, black, a)
}
