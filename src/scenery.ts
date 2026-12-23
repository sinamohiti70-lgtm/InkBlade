import { type C, paper, brush, black, line, oval, streak } from './brush'
import { add, mul, dir, lerp, v, type V } from './geometry'
import { home as paintHome } from './homes'
import { random } from './ai'
import type { View } from './rig'

function grain(c: C) {
  const tile = paper(440, 440),
    rnd = random(924)
  const data = tile.createImageData(440, 440)
  for (let i = 0; i < data.data.length; i += 4) {
    const light = rnd() > 0.43
    data.data.set(light ? [255, 255, 251, rnd() * 48] : [100, 48, 18, rnd() * 23], i)
  }
  tile.putImageData(data, 0, 0)
  for (let i = 0; i < 14500; i++) {
    const a = v(rnd() * 440, rnd() * 440),
      b = add(a, mul(dir(rnd() * 6.28), rnd() * 18))
    tile.beginPath()
    tile.moveTo(a.x, a.y)
    tile.quadraticCurveTo((a.x + b.x) / 2 + rnd() * 7 - 4, (a.y + b.y) / 2 + rnd() * 7 - 4, b.x, b.y)
    tile.strokeStyle = rnd() < 0.5 ? '#a0532410' : '#fffdf565'
    tile.lineWidth = 0.35 + rnd() * 0.94
    tile.stroke()
  }
  c.fillStyle = c.createPattern(tile.canvas, 'repeat')!
  c.fillRect(0, 0, c.canvas.width, c.canvas.height)
}
function hill(c: C, points: V[], density: number, seed: number) {
  const rnd = random(seed),
    pts: V[] = []
  function fractal(a: V, b: V, rough: number) {
    if (b.x - a.x < 2) {
      pts.push(a)
      return
    }
    const p = add(lerp(a, b, 0.5), v(0, (rnd() - 0.5) * rough))
    fractal(a, p, rough * 0.63)
    fractal(p, b, rough * 0.63)
  }
  points.slice(1).forEach((p, i) => fractal(points[i], p, Math.min(110, (p.x - points[i].x) * 0.45)))
  c.save()
  for (const p of pts) {
    const d = rnd() * 190
    const wash = c.createLinearGradient(0, p.y, 0, p.y + d + 75)
    wash.addColorStop(0, '#493e39')
    wash.addColorStop(1, '#62534900')
    c.globalAlpha = density * 0.54 * (0.058 + rnd() * 0.096)
    c.strokeStyle = wash
    c.lineWidth = 6 + 18 * rnd()
    c.beginPath()
    c.moveTo(p.x, p.y)
    c.lineTo(p.x - d * 0.58, p.y + d + 75)
    c.stroke()
    for (let j = 0; j < 12; j++) {
      const z = rnd() ** 2
      c.globalAlpha = density * 0.5 * (1 - z) * rnd() * 0.5
      oval(c, add(p, v(rnd() * 38 - 16, z * 120 + rnd() * 14 - 8)), rnd() * 9, rnd() * 12, '#594841', 0.65)
    }
  }
  c.restore()
}
function gate(c: C, x: number, y: number, size: number) {
  c.save()
  c.translate(x, y)
  c.scale(size, size)
  c.globalAlpha = 0.51
  for (const i of [-1, 1]) {
    brush(c, [v(i * 44, 0), v(i * 37, -98)], [6, 5], black, 15, 0.5)
    brush(c, [v(i * 46, 2), v(i * 43, -16)], [9, 8], black, 9, 0.3)
  }
  brush(c, [v(-65, -75), v(65, -75)], [3, 4])
  brush(c, [v(-79, -103), v(-46, -98), v(15, -98), v(58, -101), v(80, -106)], [5, 7, 6, 7, 5])
  line(c, [v(0, -96), v(0, -78)], 8, black)
  c.restore()
}

function pine(c: C, x: number, y: number, scale: number, seed: number) {
  c.save()
  c.translate(x, y)
  c.scale(scale, scale)
  const rnd = random(seed)
  const trunk = (pts: V[], width: number[]) => {
    brush(c, pts, width, '#302720', seed, 1.85)
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1],
        b = pts[i]
      for (let j = 0; j < 46; j++) {
        const k = (rnd() - 0.5) * 2,
          u = rnd() * 0.75
        c.globalAlpha = 0.12 + rnd() * 0.37
        const l = add(a, v(k * width[i - 1], k * width[i - 1] * 0.7)),
          r = add(b, v(k * width[i], k * width[i] * 0.7))
        streak(
          c,
          lerp(l, r, u),
          lerp(l, r, Math.min(1, u + rnd() * 0.8)),
          rnd() * width[i] * 0.36,
          rnd() > 0.42 ? '#100d0c' : '#d8c1aa',
        )
      }
    }
    c.globalAlpha = 1
  }
  trunk(
    [v(8, 0), v(34, -145), v(8, -276), v(33, -381), v(116, -479), v(61, -528), v(5, -549), v(103, -700)],
    [53, 26, 25, 34, 28, 23, 27, 18],
  )
  function twig(p: V, a: number, d: number, w: number) {
    const end = add(p, mul(dir(a), d))
    const mid = add(lerp(p, end, 0.62), v(3, 12 * rnd()))
    brush(c, [p, mid, end], [w, w * 0.58, w * 0.28], black, seed, 0.57)
    if (w > 3) {
      twig(end, a + 0.68 * rnd() - 0.27, d * (0.52 + 0.36 * rnd()), w * 0.63)
      twig(mid, a - rnd() * 0.71 - 0.14, d * 0.71, w * 0.58)
      if (w > 6) twig(end, a + rnd() * 0.91, d * 0.64, w * 0.45)
    } else {
      for (let i = 0; i < 33; i++) {
        const n = add(end, v(rnd() * 16 - 8, rnd() * 10 - 5))
        c.globalAlpha = 0.53 + rnd() * 0.47
        streak(c, n, add(n, mul(dir(-3 + rnd() * 3.8), 10 + rnd() * 33)), 0.55 + rnd() * 2, black)
      }
      c.globalAlpha = 1
    }
  }
  twig(v(97, -478), 0.03, 136, 13)
  twig(v(52, -540), -0.36, 135, 9)
  twig(v(85, -673), 0.18, 128, 10)
  for (let i = 0; i < 34; i++) {
    const a = v(rnd() * 171 - 14, rnd() * 74 - 29)
    const b = add(a, v(rnd() * 160 - 56, -rnd() * 148))
    brush(c, [a, add(lerp(a, b, 0.6), v(-15, -25)), b], [4, 3, 0], '#40332d', seed, 0.27)
  }
  hill(c, [v(-110, 70), v(30, -44), v(156, 7), v(270, 98)], 0.82, 89)
  c.restore()
}
export function landscape(c: C, view: View, home: string, menu: boolean) {
  const { w, h } = view,
    L = 500 - w / 2,
    R = 500 + w / 2,
    U = 500 - h / 2,
    B = 500 + h / 2
  const rnd = random(42)
  c.save()
  const sky = c.createLinearGradient(0, U, 0, B)
  sky.addColorStop(0, '#f8dfc5')
  sky.addColorStop(0.48, '#fff0dc')
  sky.addColorStop(1, '#ffe4cd')
  c.fillStyle = sky
  c.fillRect(L - 1, U - 1, w + 2, h + 2)
  const m = menu && w > 1150 ? 245 : 0
  hill(
    c,
    [
      v(L - 100, 496 + m),
      v(L + w * 0.17, 405 + m),
      v(L + w * 0.34, 508 + m),
      v(L + w * 0.6, 561),
      v(R - w * 0.08, 303),
      v(R + 80, 361),
    ],
    0.22,
    20,
  )
  hill(
    c,
    [
      v(L - 100, 613 + m),
      v(L + w * 0.13, 467 + m),
      v(L + w * 0.37, 623 + m),
      v(R - 412, 690),
      v(R - 83, 552),
      v(R + 64, 581),
    ],
    0.29,
    44,
  )
  if (menu || home === 'Misty mountains') {
    const loc = R - w * 0.079
    gate(c, loc, 559, 0.95)
    for (let i = 0; i < 11; i++) {
      const x = loc + 210 * rnd() - 139,
        y = 555 + rnd() * 46
      c.globalAlpha = 0.45
      line(c, [v(x, y + 17), v(x - 3, y - 22)], 3, black)
      for (let j = 0; j < 9; j++)
        oval(c, v(x + 30 * rnd() - 15, y - rnd() * 23), 5 + rnd() * 6, 2 + rnd() * 5, black)
    }
    c.globalAlpha = 1
    hill(c, [v(R - 331, 737), v(loc - 27, 563), v(R + 114, 526)], 0.42, 939)
    const scale = w < 1150 ? 0.61 : menu ? 0.82 : 1
    pine(c, L - (menu ? 103 : 16), menu ? 568 : 730, scale, 98)
  } else paintHome(c, home, L, R, U, B)
  for (let i = 0; i < 430; i++) {
    const p = v(L + w * rnd(), 778 + (B - 765) * rnd() ** 0.8)
    c.globalAlpha = rnd() * (p.y < 850 ? 0.15 : 0.28)
    streak(c, p, add(p, v(8 * rnd() + rnd() ** 4 * 268, 10 * rnd() - 5)), 0.3 + rnd() ** 3 * 6, black)
  }
  c.restore()
  c.save()
  c.resetTransform()
  c.globalAlpha = 0.34
  grain(c)
  c.restore()
}
