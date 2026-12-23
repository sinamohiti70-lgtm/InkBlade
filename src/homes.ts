import { type C, brush, oval, black, ivory, red, polygon, streak, line } from './brush'
import { v, add, lerp, dir, mul, type V } from './geometry'
import { random } from './ai'

function bamboo(c: C, foot: V, lean: number, size: number, seed: number) {
  const rnd = random(seed)
  c.save()
  c.translate(foot.x, foot.y)
  c.rotate(lean)
  c.scale(size, size)
  for (let i = 0; i < 11; i++) {
    const y = -i * 169
    brush(c, [v(0, y), v(0, y - 82), v(0, y - 165)], [19, 15, 18], '#262b1c', seed + i, 0.6)
    line(c, [v(9, y - 4), v(10, y - 154)], 2, '#ffe6bf5c')
    brush(c, [v(-24, y), v(24, y + 3)], [4, 3], black, 3, 0.3)
    if (rnd() > 0.6) continue
    const sign = rnd() > 0.5 ? 1 : -1,
      p = v(0, y),
      q = v(sign * (116 + 91 * rnd()), y - 90)
    line(c, [p, lerp(p, q, 0.41), q], 3, black)
    for (let k = 0; k < 14; k++) {
      const a = lerp(p, q, 0.22 + 0.78 * rnd())
      const end = add(a, v(147 * sign * rnd(), 180 * rnd() - 68))
      brush(c, [a, add(lerp(a, end, 0.52), v(0, -19)), end], [1, 4 + rnd() * 7, 0], black, k, 0.18)
    }
  }
  c.restore()
}
function temple(c: C, x: number, y: number, size: number, floors: number) {
  c.save()
  c.translate(x, y)
  c.scale(size, size)
  for (let j = 0; j < floors; j++) {
    c.fillStyle = '#40352c'
    c.fillRect(-65, -66, 130, 66)
    for (let i = -2; i <= 2; i++) {
      c.fillStyle = '#ffe4ba'
      c.fillRect(i * 25 - 8, -45, 15, 28)
      line(c, [v(i * 25, -45), v(i * 25, -17)], 2, black)
    }
    for (const side of [-1, 1]) {
      brush(c, [v(side * 75, 0), v(side * 75, -64)], [4, 5])
      brush(c, [v(side * 97, -75), v(side * 99, -62), v(side * 59, -61), v(0, -68)], [0, 7, 13, 20])
      polygon(c, [v(0, -127), v(side * 37, -96), v(side * 122, -68), v(side * 55, -59), v(0, -62)], black)
      brush(c, [v(0, -71), v(side * 65, -61), v(side * 106, -66), v(side * 128, -78)], [9, 6, 5, 0])
    }
    c.translate(0, -85)
    c.scale(0.87, 0.92)
  }
  brush(c, [v(0, -20), v(0, -172)], [7, 1])
  for (let i = 0; i < 8; i++) oval(c, v(0, -55 - i * 10), 21 - i * 2, 3, black)
  c.restore()
}
function blossom(c: C, left: number, top: number, seed: number) {
  const rnd = random(seed)
  function branch(a: V, theta: number, length: number, width: number) {
    const b = add(a, mul(dir(theta), length))
    brush(
      c,
      [a, add(lerp(a, b, 0.45), v(-11, 21)), b],
      [width, width * 0.8, width * 0.54],
      black,
      seed,
      0.9,
    )
    if (width > 3.4) {
      branch(b, theta + 0.69 * rnd() - 0.72, length * 0.77, width * 0.63)
      branch(b, theta + 0.53 * rnd() + 0.15, length * 0.68, width * 0.55)
      branch(lerp(a, b, 0.64), theta + 0.86 * rnd() - 0.29, length * 0.84, width * 0.5)
    } else {
      for (let j = 0; j < 23; j++) {
        const center = add(b, v(rnd() * 98 - 51, rnd() * 84 - 43))
        for (let k = 0; k < 5; k++) {
          const t = k * 1.257
          oval(c, add(center, mul(dir(t), 5)), 6, 3.6, rnd() < 0.65 ? '#c9464286' : '#fff0e3ad', t)
        }
      }
    }
  }
  branch(v(left - 70, top + 490), -0.95, 264, 26)
}
export function home(c: C, name: string, L: number, R: number, U: number, B: number) {
  const rnd = random(92),
    w = R - L
  c.save()
  if (name === 'Bamboo forest') {
    c.fillStyle = '#adb17540'
    c.fillRect(L, U, w, B - U)
    for (let i = 0; i < 25; i++) {
      c.globalAlpha = 0.05 + rnd() * 0.14
      bamboo(c, v(L + rnd() * w, 760 + rnd() * 110), rnd() * 0.41 - 0.22, 0.6 + rnd() * 0.27, i)
    }
    c.globalAlpha = 0.77
    for (const x of [L + 88, L - 40, R - 60]) bamboo(c, v(x, 915), rnd() * 0.24 - 0.15, 1.23, x)
  } else if (name === 'Moonlit lake') {
    c.fillStyle = '#223a5990'
    c.fillRect(L, U, w, B - U)
    const p = v(R - w * 0.21, U + (B - U) * 0.26)
    c.shadowBlur = 35
    c.shadowColor = ivory
    oval(c, p, 100, 100, '#fff8e9')
    c.shadowBlur = 0
    c.fillStyle = '#bcc1c6aa'
    c.fillRect(L, 646, w, 139)
    for (let i = 0; i < 480; i++) {
      const a = v(L + w * rnd(), 647 + 130 * rnd())
      streak(
        c,
        a,
        add(a, v(rnd() * 130, 0)),
        rnd() * 3,
        Math.abs(a.x - p.x) < rnd() * 140 ? '#ffeed1c5' : '#39445a65',
      )
    }
  } else if (name === 'Japanese temple') {
    c.globalAlpha = 0.64
    temple(c, R - w * 0.15, 754, 1.2, 5)
    temple(c, L + 105, 725, 0.94, 2)
    for (let j = 0; j < 5; j++)
      brush(c, [v(R - 480 - j * 16, 768 + 19 * j), v(R, 768 + 19 * j)], [2, 8], black, 13, 1.5)
  } else if (name === 'Burning village') {
    c.fillStyle = '#c2462136'
    c.fillRect(L, U, w, B - U)
    for (let i = 0; i < 130; i++) {
      const x = L + w * rnd(),
        y = 720 - 460 * rnd()
      oval(c, v(x, y), rnd() * 128, rnd() * 154, '#44302b0f')
    }
    for (let i = 0; i < 11; i++) {
      const x = L + (i * w) / 10
      c.globalAlpha = 0.56
      temple(c, x, 730 + rnd() * 65, 0.61 + rnd() * 0.57, 1)
      for (let j = 0; j < 19; j++) {
        const p = v(x + rnd() * 166 - 83, 733)
        const q = add(p, v(-62, -rnd() * 211 - 44))
        brush(
          c,
          [p, add(lerp(p, q, 0.55), v(34, 0)), q],
          [12, rnd() * 20, 0],
          rnd() < 0.52 ? '#ec6d1c' : '#b63412',
          i,
          0.3,
        )
      }
    }
  } else if (name === 'Cherry blossom garden') {
    c.fillStyle = '#ffbaba31'
    c.fillRect(L, U, w, B - U)
    blossom(c, L, U, 32)
    c.translate(R + L, 0)
    c.scale(-1, 1)
    blossom(c, L, U - 165, 89)
  } else if (name === 'Snowy battlefield') {
    c.fillStyle = '#e8f1fe90'
    c.fillRect(L, U, w, B - U)
    for (let i = 0; i < 33; i++) {
      const x = L + w * rnd(),
        y = 655 + rnd() * 205
      const base = v(x, y),
        pole = add(base, v(rnd() * 135 - 55, -rnd() * 267 - 97))
      c.globalAlpha = 0.11 + rnd() * 0.43
      brush(c, [base, pole], [4, 2], black, i, 0.57)
      if (i % 3 === 0)
        brush(
          c,
          [pole, add(pole, v(52, 7)), add(pole, v(119, -17))],
          [29, 31, 3],
          i % 2 ? red : black,
          i,
          1.45,
        )
      else streak(c, base, add(pole, v(0, -52)), 5, black)
      streak(c, add(base, v(-51, 9)), add(base, v(153, -1)), 12, ivory)
    }
  }
  c.restore()
}
