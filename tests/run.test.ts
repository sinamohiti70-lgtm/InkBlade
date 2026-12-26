import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Game } from '../src/game'
import { add, axis, at, unit, mul, perp, v, sub, enter, type V } from '../src/geometry'
import { T } from '../src/tuning'
import { plan } from '../src/ai'
import { mapPointer } from '../src/input'
import { challenge, startedDuel } from './duel'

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
  challenge(g)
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
  g.advance(g.time + T.attackDelay)
  assert.equal(g.score, index + 1)
  assert.equal(g.effects.filter((e) => e.kind === 'kill').length, 1)
  const ink = g.ink.amount
  g.advance(g.end + 60)
  assert.equal(g.phase, 'approach')
  assert.ok(g.ink.amount > ink)
  const arrival = g.end
  challenge(g)
  g.advance(arrival + T.step)
  assert.ok(g.phase === 'bluff' || g.phase === 'ready')
})
test('run visits every home in order, including a one-hit Master, then continues', () => {
  const g = new Game(58)
  const homes = new Set()
  for (let i = 0; i < 12; i++) {
    if (i < 7) homes.add(g.style.home)
    assert.equal(g.score, i)
    g.advance(g.time + 5000)
    const beforeChallenge = g.phase
    assert.equal(beforeChallenge, 'waiting')
    assert.equal(g.attackProgress, undefined)
    challenge(g)
    // Force a genuine opening via the final beat of each encounter.
    while (g.phase !== 'opening' && g.alive) {
      assert.ok(Number.isFinite(g.end), 'the first stroke should start the whole exchange')
      if (g.attacking) {
        const { blade } = g.rig()
        const contact = at(blade, 0.6)
        const cross = mul(perp(unit(axis(blade))), 60)
        strike(g, sub(contact, cross), add(contact, cross))
      } else g.advance(g.end + T.step)
    }
    const p = g.rig().center
    strike(g, p, add(p, v(66, 0)))
    g.advance(g.time + T.attackDelay)
    assert.equal(g.phase, 'defeat')
    g.advance(g.end + T.approach + 20)
    assert.ok(g.alive)
  }
  assert.equal(homes.size, 7)
})
test('dragging the finishing stroke into a new encounter cannot start it', () => {
  const g = startedDuel(10)
  g.advance(1200)
  g.enqueue({ time: g.time, kind: 'down', p: g.rig().center })
  g.enqueue({ time: g.time, kind: 'move', p: v(0, 590) })
  g.advance(g.time + T.attackDelay + T.step)
  assert.equal(g.score, 1)
  g.advance(g.end + T.approach + T.step)
  g.enqueue({ time: g.time, kind: 'move', p: v(900, 550) })
  g.enqueue({ time: g.time + 10, kind: 'up', p: v(920, 550) })
  g.advance(g.time + 5000)
  assert.equal(g.phase, 'waiting')
  assert.equal(g.score, 1)
})
test('letterbox and shifted camera correctly invert CSS scaling', () => {
  const rect = { left: 28, top: 70, width: 1200, height: 900 } as DOMRect
  const view = { w: 2000, h: 1000 }
  assert.deepEqual(mapPointer(v(628, 520), rect, view, v(100, 200)), v(100, 200))
  assert.deepEqual(mapPointer(v(28, 220), rect, view), v(-500, 0))
})
test('a misread during windup leaves exposed anatomy vulnerable at landing', () => {
  const g = startedDuel(10)
  g.advance(1200)
  strike(g, g.rig().center, v(0, 590))
  assert.equal(g.score, 0)
  g.advance(g.time + T.attackDelay)
  assert.equal(g.phase, 'defeat')
})
test('an unarmed line cannot retroactively save the player after impact', () => {
  const g = startedDuel(1)
  g.enqueue({ time: T.prep + 100, kind: 'down', p: v(260, 410) })
  g.enqueue({ time: T.prep + 102, kind: 'move', p: v(260, 440) })
  g.enqueue({ time: T.prep + T.swing + 1, kind: 'up', p: v(260, 810) })
  g.advance(T.prep + T.swing + 10)
  assert.equal(g.phase, 'dead')
  assert.equal(g.effects.filter((e) => e.kind === 'death').length, 1)
})
