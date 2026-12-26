import { test } from 'node:test'
import assert from 'node:assert/strict'
import { guardProfile, roster } from '../src/ai'
import type { Game } from '../src/game'
import { startedDuel } from './duel'
import { add, at, axis, closest, dist, mul, perp, sub, unit, v, type V } from '../src/geometry'
import { T } from '../src/tuning'

function attack(game: Game, from: V, to: V, samples = 1) {
  const time = game.time
  game.enqueue({ kind: 'down', time, p: from })
  for (let i = 1; i <= samples; i++) {
    const u = i / samples
    const p = v(from.x + (to.x - from.x) * u, from.y + (to.y - from.y) * u)
    game.enqueue({ kind: i === samples ? 'up' : 'move', time, p })
  }
}

test('guard improves faster than attack pacing, with a nonzero fault floor', () => {
  const first = guardProfile(roster[0], 0)
  const fifth = guardProfile(roster[0], 5)
  const late = guardProfile(roster[0], 1000)
  assert.ok(first.reaction < T.react && first.reflex < first.reaction)
  assert.ok(fifth.reaction < first.reaction * 0.75)
  assert.ok(fifth.speed > first.speed * 1.3)
  assert.ok(fifth.fault <= first.fault / 2 + 1e-8)
  assert.ok(late.speed > fifth.speed && late.reaction >= T.reactionFloor)
  assert.ok(late.fault >= T.faultFloor && late.fault < fifth.fault)
})

test('raised and swinging katana physically cover either ankle in both orientations', () => {
  for (const view of [
    { w: 1779, h: 1000 },
    { w: 1000, h: 2164 },
  ]) {
    for (const when of [T.prep - 165, T.prep + 75]) {
      for (const foot of ['left', 'right'] as const) {
        const g = startedDuel(235, view)
        g.advance(when)
        const ankle = g.rig()[foot],
          start = g.time
        const path = { a: sub(ankle, v(90, 0)), b: add(ankle, v(90, 0)) }
        const before = g.rig().blade
        attack(g, path.a, path.b)
        g.advance(start + guardProfile(g.style, 0).reflex - 1)
        assert.notEqual(g.phase, 'intercept')
        assert.equal(g.lastGuard, -Infinity)
        g.advance(g.time + 2 * T.step)
        assert.equal(g.phase, 'intercept')
        assert.equal(g.attackProgress, undefined)
        assert.ok(dist(before.a, g.rig().blade.a) < 100, 'no instant change to low guard')
        while (g.time < start + T.attackDelay && g.lastGuard === -Infinity) g.advance(g.time + T.step)
        const contact = g.effects.find((e) => e.kind === 'guard')
        assert.ok(contact && contact.time < start + T.attackDelay)
        assert.ok(dist(contact.p, closest(contact.p, path)) <= T.blade + T.trace + 1)
        assert.ok(dist(contact.p, closest(contact.p, g.rig().blade)) < 35)
        g.advance(T.prep + T.swing + T.step)
        assert.equal(g.score, 0)
        assert.equal(g.alive, true)
        assert.equal(
          g.effects.some((e) => e.kind === 'death'),
          false,
        )
        g.advance(4100)
        assert.equal(g.phase, 'dead')
        assert.equal(g.effects.filter((e) => e.kind === 'rush').length, when > T.prep ? 2 : 1)
      }
    }
  }
})

test('a redirected swing gives a fresh warning and can be parried and countered', () => {
  const g = startedDuel(235)
  g.advance(T.prep + 75)
  attack(g, v(110, 886), v(330, 886))
  g.advance(g.time + T.attackDelay + T.guardHold)
  assert.equal(g.phase, 'rearm')
  assert.equal(g.windingUp, true)
  assert.equal(g.end, g.start + T.rearm)
  assert.equal(g.effects.at(-1)?.kind, 'guard')
  const release = g.end
  g.advance(release + g.beat.swing - 75)
  assert.equal(g.phase, 'attack')
  assert.equal(g.effects.at(-1)?.kind, 'rush')
  assert.equal(g.effects.at(-1)?.time, release)
  const blade = g.rig().blade
  const midpoint = at(blade, 0.65)
  const cross = mul(perp(unit(axis(blade))), 115)
  attack(g, sub(midpoint, cross), add(midpoint, cross))
  g.advance(g.time + T.recoil + T.step)
  assert.equal(g.lastDefense, 'perfect')
  assert.equal(g.phase, 'opening')
  attack(g, v(282, 510), v(750, 510))
  g.advance(g.time + T.attackDelay + T.step)
  assert.equal(g.score, 1)
  assert.equal(g.phase, 'defeat')
})

test('an attack-mode fault is rolled once per stroke, independent of sample count or display rate', () => {
  for (const samples of [1, 12, 60]) {
    for (const fps of [30, 60, 120]) {
      const g = startedDuel(10)
      g.advance(T.prep + 75)
      const start = g.time
      attack(g, v(90, 886), v(360, 886), samples)
      for (let frame = 1; frame <= fps * 0.5; frame++) g.advance(start + (frame * 1000) / fps)
      assert.equal(g.phase, 'defeat')
      assert.equal(g.finishing?.time, start + T.attackDelay)
      assert.equal(g.lastGuard, -Infinity)
      assert.equal(g.score, 1)
    }
  }
})

test('a late slash cannot cancel an earlier lethal impact or bait an emergency guard', () => {
  const g = startedDuel(235)
  g.advance(T.prep + T.swing - 240)
  attack(g, v(100, 885), v(360, 885))
  g.advance(T.prep + T.swing + T.step)
  assert.equal(g.phase, 'dead')
  assert.equal(g.lastGuard, -Infinity)
})
