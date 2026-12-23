import { random } from './ai'
import { type V, v, lerp, sub, add, mul, perp, unit, dist } from './geometry'
export type C = CanvasRenderingContext2D
export const black = '#171412',
  red = '#bd2413',
  ivory = '#fff0d9'
export function paper(w: number, h: number) {
  if (typeof document === 'undefined') return new OffscreenCanvas(w, h).getContext('2d') as unknown as C
  const surface = document.createElement('canvas')
  surface.width = Math.ceil(w)
  surface.height = Math.ceil(h)
  return surface.getContext('2d')!
}
export function path(c: C, points: V[], close = false) {
  c.beginPath()
  points.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)))
  if (close) c.closePath()
}
export function polygon(c: C, points: V[], color: string) {
  path(c, points, true)
  c.fillStyle = color
  c.fill()
}
export function oval(c: C, p: V, w: number, h: number, col: string, a = 0) {
  c.beginPath()
  c.ellipse(p.x, p.y, w, h, a, 0, Math.PI * 2)
  c.fillStyle = col
  c.fill()
}
export function line(c: C, pts: V[], width: number, color: string) {
  path(c, pts)
  c.strokeStyle = color
  c.lineWidth = width
  c.stroke()
}
// Stable dry brush hairs in local coordinates. Radius values are half-widths.
export function brush(c: C, pts: V[], r: number[], color = black, seed = 1, dry = 1) {
  const rnd = random(seed),
    edges: V[][] = [[], []]
  const tangents = pts.map((p, i) => perp(unit(sub(pts[i + 1] ?? p, pts[i - 1] ?? p))))
  for (let j = 0; j < 2; j++) {
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i],
        n = tangents[i],
        side = j * 2 - 1
      const end = add(p, mul(n, r[i] * side))
      if (i) {
        const a = edges[j].at(-1)!
        for (let k = 1; k < 15; k++)
          edges[j].push(
            add(lerp(a, end, k / 15), mul(n, (rnd() - 0.5) * Math.min(2.4, r[i] * 0.09 + 1) * dry)),
          )
      }
      edges[j].push(end)
    }
  }
  polygon(c, [...edges[0], ...edges[1].slice().reverse()], color)
  const alpha = c.globalAlpha
  for (const edge of edges) {
    for (let i = 0; i < dry * 8; i++) {
      const a = Math.floor(rnd() * edge.length * 0.8),
        n = Math.ceil(edge.length * (0.1 + rnd() * 0.45))
      const offset = (rnd() - 0.46) * 9 * dry
      c.globalAlpha = alpha * (0.24 + 0.67 * rnd())
      c.save()
      c.translate(tangents[0].x * offset, tangents[0].y * offset)
      line(c, edge.slice(a, a + n), 0.5 + rnd() * 1.8, color)
      c.restore()
    }
  }
  c.globalAlpha = alpha
}
export function streak(c: C, a: V, b: V, w: number, col: string) {
  const n = mul(perp(unit(sub(b, a))), w)
  polygon(c, [a, add(lerp(a, b, 0.25), n), b, sub(lerp(a, b, 0.4), n)], col)
}
export function flecks(c: C, p: V, r: number, count: number, color: string, seed = 1) {
  const rnd = random(seed)
  for (let i = 0; i < count; i++) {
    const q = v(p.x + (rnd() - 0.5) * r * 2, p.y + (rnd() - 0.5) * r * 2)
    const s = Math.max(0.3, (1 - dist(p, q) / r) * r * rnd() * 0.12)
    oval(c, q, s, s * 0.8, color)
  }
}
