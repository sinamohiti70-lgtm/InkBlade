import { type C, brush, streak, black, ivory, red, flecks } from './brush'
import { v, mul, unit, perp, add, sub, lerp } from './geometry'
import { random } from './ai'

// Hand-lettered paths. Each knot has a pressure, tapering toward a dry exit.
type Knot = [number, number, number]
function pigment(c: C, pts: Knot[], ink: string, seed: number) {
  const rnd = random(seed)
  const knots = pts.map(([x, y]) => v(x, y))
  brush(
    c,
    knots,
    pts.map((q) => q[2]),
    ink,
    seed,
    1.25,
  )
  for (let j = 0; j < 54; j++) {
    const k = Math.floor(rnd() * (pts.length - 1))
    const a = knots[k],
      b = knots[k + 1],
      normal = perp(unit(sub(b, a)))
    const z = (rnd() > 0.5 ? 1 : -1) * (0.6 + rnd() * 0.7)
    const p = add(a, mul(normal, z * pts[k][2])),
      q = add(b, mul(normal, z * pts[k + 1][2]))
    const u = rnd() * 0.8
    c.globalAlpha = 0.2 + rnd() * 0.73
    streak(c, lerp(p, q, u), lerp(p, q, u + 0.12 + rnd() * 0.42), rnd() * 1.63, ink)
  }
  c.globalAlpha = 1
}
function seal(c: C, x: number, y: number, s: number) {
  c.save()
  c.translate(x, y)
  c.rotate(-0.08)
  c.scale(s, s)
  const draw = (pts: Knot[], ink: string) =>
    brush(
      c,
      pts.map(([a, b]) => v(a, b)),
      pts.map((p) => p[2]),
      ink,
      12,
      0.45,
    )
  draw(
    [
      [0, 31, 30],
      [31, 31, 32],
      [60, 31, 30],
    ],
    red,
  )
  draw(
    [
      [8, 16, 2],
      [46, 12, 3],
      [45, 43, 3],
      [39, 51, 3],
      [31, 44, 0],
    ],
    ivory,
  )
  draw(
    [
      [30, 14, 4],
      [25, 34, 3],
      [10, 51, 0],
    ],
    ivory,
  )
  draw(
    [
      [11, 23, 4],
      [37, 37, 0],
    ],
    ivory,
  )
  c.restore()
}
export function letter() {
  const c = (document.getElementById('title') as HTMLCanvasElement).getContext('2d')!
  c.scale(2, 2)
  c.translate(56, 37)
  c.transform(1, -0.052, -0.14, 1, 0, 33)
  let seed = 7
  const draw = (...points: Knot[]) => pigment(c, points, black, seed++)
  // I
  draw([5, 23, 15], [55, 15, 12], [111, 1, 0])
  draw([52, 10, 18], [46, 70, 16], [37, 156, 11])
  draw([-8, 164, 10], [48, 148, 10], [102, 143, 0])
  // N
  draw([89, 155, 12], [105, 48, 7], [111, 32, 1])
  draw([101, 42, 15], [122, 65, 13], [158, 157, 6])
  draw([158, 151, 6], [177, 42, 11], [174, 17, 1])
  // K
  draw([210, 37, 15], [200, 113, 13], [192, 167, 1])
  draw([284, 24, 12], [239, 69, 11], [201, 102, 6])
  draw([224, 82, 10], [264, 136, 15], [303, 166, 0])
  c.translate(10, 0)
  // B
  draw([308, 32, 14], [301, 107, 14], [296, 155, 9])
  draw([281, 47, 7], [334, 25, 11], [358, 26, 9], [365, 37, 8], [359, 49, 8], [316, 88, 6])
  draw(
    [300, 88, 5],
    [345, 74, 10],
    [367, 82, 10],
    [368, 100, 9],
    [352, 121, 12],
    [320, 139, 11],
    [296, 146, 4],
  )
  c.translate(3, 0)
  // L
  draw([404, 33, 15], [389, 146, 10])
  draw([382, 146, 11], [425, 133, 10], [461, 133, 0])
  // A
  draw([454, 156, 9], [513, 32, 8])
  draw([517, 23, 12], [539, 152, 13])
  draw([452, 114, 7], [495, 100, 9], [562, 87, 0])
  c.translate(7, 0)
  // D
  draw([578, 32, 13], [566, 148, 12])
  draw(
    [551, 40, 8],
    [591, 30, 11],
    [620, 38, 10],
    [638, 59, 12],
    [637, 78, 11],
    [618, 106, 11],
    [585, 132, 12],
    [559, 147, 7],
  )
  c.translate(8, 0)
  // E
  draw([680, 41, 13], [663, 148, 11])
  draw([654, 51, 10], [702, 33, 11], [773, 25, 0])
  draw([650, 99, 8], [684, 89, 8], [742, 78, 0])
  draw([657, 145, 11], [702, 131, 10], [777, 128, 0])
  draw([53, 200, 0], [208, 182, 6], [418, 177, 3], [612, 183, 0])
  flecks(c, v(11, 41), 39, 34, black)
  flecks(c, v(274, 39), 26, 24, black)
  flecks(c, v(681, 138), 32, 40, black)
  seal(c, 753, 57, 0.84)
  for (const button of document.querySelectorAll('.action')) {
    const ink = button.id === 'single' ? black : red
    const canvas = document.createElement('canvas')
    canvas.width = 780
    canvas.height = 212
    button.prepend(canvas)
    const paint = canvas.getContext('2d')!
    paint.scale(2, 2)
    paint.translate(24, 57)
    paint.rotate(-0.018)
    pigment(
      paint,
      [
        [12, 2, 29],
        [31, 0, 38],
        [91, -1, 37],
        [262, -1, 37],
        [324, -2, 34],
        [345, -7, 25],
      ],
      ink,
      42,
    )
    brush(paint, [v(6, 42), v(108, 38), v(299, 38), v(362, 24)], [0, 3, 2, 0], ink, 23, 1.2)
    brush(paint, [v(-9, -32), v(70, -39), v(332, -39)], [0, 2, 0], ink, 14, 1)
    flecks(paint, v(336, -25), 21, 25, ink)
  }
}
