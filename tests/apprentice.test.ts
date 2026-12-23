import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Game } from '../src/game'
import { at, v, axis, perp, mul, unit, add, sub, type V } from '../src/geometry'
function swipe(g: Game, time: number, a: V, b: V) {
  g.enqueue({ time, kind: 'down', p: a })
  g.enqueue({ time, kind: 'up', p: b })
}
test('an idle run ends only at impact', () => {
  const g = new Game(7)
  g.advance(1166)
  assert.equal(g.phase, 'attack')
  g.advance(1200)
  assert.equal(g.phase, 'dead')
  assert.equal(g.score, 0)
})
test('first guard catches a cross-body swipe and cannot be cut through', () => {
  const g = new Game(10)
  swipe(g, 100, v(150, 560), v(840, 560))
  g.advance(150)
  assert.equal(g.effects[0]?.kind, 'guard')
  assert.equal(g.score, 0)
})
test('late perpendicular parry, fresh counter and one kill', () => {
  const g = new Game(11)
  g.advance(1100)
  const blade = g.rig().blade,
    p = at(blade, 0.76),
    t = mul(perp(unit(axis(blade))), 100)
  swipe(g, 1100, sub(p, t), add(p, t))
  g.advance(1300)
  assert.equal(g.effects[1]?.kind, 'perfect')
  assert.equal(g.phase, 'opening')
  swipe(g, 1320, v(282, 510), v(750, 510))
  swipe(g, 1330, v(282, 510), v(750, 510))
  g.advance(1400)
  assert.equal(g.score, 1)
  assert.equal(g.phase, 'defeat')
})
