import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Game } from '../src/game'
import { add, axis, at, unit, mul, perp, v, sub, enter, type V } from '../src/geometry'
import { T } from '../src/tuning'
import { plan } from '../src/ai'
import { mapPointer } from '../src/input'

function strike(g: Game, a: V, b: V) {
  g.enqueue({ time: g.time, kind: 'down', p: a })
  g.enqueue({ time: g.time, kind: 'up', p: b })
  g.advance(g.time + T.step)
}
test('the longest chain is survivable with economical blocks and a fresh counter', () => {
  const g = new Game(113)
  let index = 7
  while (plan(g.seed, index, 0).beats.length < 5 && index < 500) index++
  g.pattern = plan(g.seed, index, 0)
  assert.equal(g.pattern.beats.length, 5)
  g.score = index
  g.end = g.beat.prep
  for (let i = 0; i < 5; i++) {
    while (!g.attacking && g.time < 15000 && g.alive) g.advance(g.time + T.step)
    assert.ok(g.attacking)
    assert.equal(g.beatIndex, i)
    g.advance(g.end - 84)
    const { blade, body } = g.rig(),
      n = perp(unit(axis(blade)))
    const path = [0.86, 0.66, 0.42, 0.25, 0.93]
      .map((t) => {
        const p = at(blade, t)
        return { a: sub(p, mul(n, 60)), b: add(p, mul(n, 60)) }
      })
      .find((line) => body.every((b) => enter(line, b, T.trace) === Infinity))
    assert.ok(path, 'a clear part of the blade should be reachable')
    strike(g, path.a, path.b)
    assert.equal(g.phase, 'recoil')
    assert.ok(g.ink.amount > 0)
  }
  g.advance(g.end + 40)
  assert.equal(g.phase, 'opening')
  const chest = g.rig().center
  strike(g, sub(chest, v(90, 0)), add(chest, v(90, 0)))
  assert.equal(g.score, index + 1)
  assert.equal(g.effects.filter((e) => e.kind === 'kill').length, 1)
  const ink = g.ink.amount
  g.advance(g.end + 60)
  assert.equal(g.phase, 'approach')
  assert.ok(g.ink.amount > ink)
})
test('run visits every home in order, including a one-hit Master, then continues', () => {
  const g = new Game(58)
  const homes = new Set()
  for (let i = 0; i < 12; i++) {
    if (i < 7) homes.add(g.style.home)
    assert.equal(g.score, i)
    const p = g.rig().head
    strike(g, p, add(p, v(66, 0)))
    assert.equal(g.phase, 'defeat')
    g.advance(g.end + T.approach + 20)
    assert.ok(g.alive)
  }
  assert.equal(homes.size, 7)
})
test('letterbox and shifted camera correctly invert CSS scaling', () => {
  const rect = { left: 28, top: 70, width: 1200, height: 900 } as DOMRect
  const view = { w: 2000, h: 1000 }
  assert.deepEqual(mapPointer(v(628, 520), rect, view, v(100, 200)), v(100, 200))
  assert.deepEqual(mapPointer(v(28, 220), rect, view), v(-500, 0))
})
test('exposed anatomy at the beginning of a stroke resolves before a later guard', () => {
  const g = new Game(9)
  strike(g, g.rig().center, v(0, 590))
  assert.equal(g.phase, 'defeat')
})
test('an unarmed line cannot retroactively save the player after impact', () => {
  const g = new Game(1)
  g.enqueue({ time: 960, kind: 'down', p: v(260, 410) })
  g.enqueue({ time: 962, kind: 'move', p: v(260, 440) })
  g.enqueue({ time: 1171, kind: 'up', p: v(260, 810) })
  g.advance(1300)
  assert.equal(g.phase, 'dead')
  assert.equal(g.effects.filter((e) => e.kind === 'death').length, 1)
})
