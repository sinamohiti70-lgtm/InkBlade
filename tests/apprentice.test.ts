import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Game } from '../src/game'
import { at, v, axis, perp, mul, unit, add, sub, type V } from '../src/geometry'
import { T } from '../src/tuning'
import { startedDuel } from './duel'
const impact = T.prep + T.swing
function swipe(g: Game, time: number, a: V, b: V) {
  g.enqueue({ time, kind: 'down', p: a })
  g.enqueue({ time, kind: 'up', p: b })
}
test('the opponent waits as long as needed until a stroke arms, even before release', () => {
  const g = new Game(7)
  const start = 12000
  g.enqueue({ time: 10, kind: 'down', p: v(100, 500) })
  g.enqueue({ time: 12, kind: 'move', p: v(100 + T.arm - 1, 500) })
  g.advance(start)
  assert.equal(g.phase, 'waiting')
  assert.equal(g.attackProgress, undefined)
  assert.equal(g.effects.length, 0)
  g.enqueue({ time: start, kind: 'move', p: v(100 + T.arm, 500) })
  g.advance(start + T.step)
  assert.equal(g.phase, 'ready')
  assert.equal(g.start, start)
  g.advance(start + T.prep - 1)
  assert.equal(g.attackProgress, undefined)
  g.advance(start + T.prep)
  assert.equal(g.attackProgress, 0)
  g.advance(start + T.prep + T.swing / 2)
  assert.ok(Math.abs(g.attackProgress! - 0.5) < 1e-8)
  g.advance(start + impact - 1)
  assert.equal(g.phase, 'attack')
  g.advance(start + impact + T.step)
  assert.equal(g.phase, 'dead')
  assert.equal(g.attackProgress, undefined)
  assert.equal(g.score, 0)
})
test('first guard catches a cross-body swipe and cannot be cut through', () => {
  const g = new Game(10)
  swipe(g, 100, v(150, 560), v(840, 560))
  g.advance(100 + T.attackDelay + T.step)
  assert.equal(g.effects[0]?.kind, 'guard')
  assert.equal(g.score, 0)
})
test('late perpendicular parry, fresh counter and one kill', () => {
  const g = startedDuel(11)
  g.advance(impact - 75)
  const blade = g.rig().blade,
    p = at(blade, 0.76),
    t = mul(perp(unit(axis(blade))), 100)
  swipe(g, g.time, sub(p, t), add(p, t))
  g.advance(g.time + T.recoil + T.step)
  assert.equal(g.effects[1]?.kind, 'perfect')
  assert.equal(g.phase, 'opening')
  const counter = g.time
  swipe(g, counter, v(282, 510), v(750, 510))
  swipe(g, counter + 10, v(282, 510), v(750, 510))
  g.advance(counter + T.attackDelay - 1)
  assert.equal(g.score, 0)
  g.advance(counter + T.attackDelay + 20)
  assert.equal(g.finishing?.time, counter + T.attackDelay)
  assert.equal(g.score, 1)
  assert.equal(g.phase, 'defeat')
})

test('a queued body hit cannot beat a live blade that lands first', () => {
  const g = startedDuel(99)
  g.advance(impact - 110)
  const head = g.rig().head
  swipe(g, g.time, head, add(head, v(75, 0)))
  g.advance(impact + T.attackDelay)
  assert.equal(g.phase, 'dead')
  assert.equal(g.score, 0)
  assert.equal(g.effects.filter((e) => e.kind === 'kill').length, 0)
})

test('defending on the raised edge stays instant and cancels the delayed attack', () => {
  const g = startedDuel(23)
  g.advance(T.prep + 65)
  const blade = g.rig().blade
  const center = at(blade, 0.55)
  const cross = mul(perp(unit(axis(blade))), 125)
  swipe(g, g.time, sub(center, cross), add(center, cross))
  g.advance(g.time + T.step)
  assert.equal(g.phase, 'recoil')
  assert.equal(g.attackProgress, undefined)
  g.advance(g.time + T.attackDelay + T.step)
  assert.equal(g.phase, 'opening')
  assert.equal(g.score, 0)
})

test('a delayed slash misses when the head moves clear before impact', () => {
  const g = startedDuel(84)
  g.advance(T.prep - 50)
  const old = g.rig().head
  // Graze the left side of the head just before the weight shift.
  swipe(g, g.time, sub(old, v(138, 0)), sub(old, v(78, 0)))
  g.advance(g.time + T.attackDelay + T.step)
  assert.deepEqual(
    g.effects.map((e) => e.kind),
    ['rush'],
  )
  assert.equal(g.score, 0)
})
