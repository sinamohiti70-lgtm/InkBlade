import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Game } from '../src/game'
import { bindCut, cutLine } from '../src/cuts'
import { add, at, axis, closest, dist, mul, perp, sub, unit, v, type V } from '../src/geometry'
import { roster, T } from '../src/tuning'
import { challenge } from './duel'

function swipe(g: Game, center: V, half: V) {
  g.enqueue({ time: g.time, kind: 'down', p: sub(center, half) })
  g.enqueue({ time: g.time, kind: 'up', p: add(center, half) })
  g.advance(g.time + T.step)
}

function openGuard(g: Game) {
  while (g.phase !== 'opening' && g.alive && g.time < 75000) {
    assert.ok(Number.isFinite(g.end))
    if (g.attacking) {
      g.advance(g.end - 80)
      const blade = g.rig().blade
      swipe(g, at(blade, 0.54), mul(perp(unit(axis(blade))), 72))
    } else g.advance(g.end + 20)
  }
  assert.equal(g.phase, 'opening')
}

test('every selected fighter keeps their style and scars, splitting only on the last hit', () => {
  for (const [index, style] of roster.entries()) {
    const g = new Game(235, undefined, index)
    g.advance(5000)
    assert.equal(g.phase, 'waiting')
    challenge(g)
    for (let hit = 0; hit < T.duelHealth; hit++) {
      openGuard(g)
      assert.equal(g.style, style)
      assert.equal(g.health, T.duelHealth - hit)
      const r = g.rig()
      const target = [r.head, r.center, r.knees[0], r.center][hit % 4]
      const direction = [v(120, -50), v(84, 42), v(80, -35), v(-125, 64)][hit % 4]
      const landing = g.time + T.attackDelay
      swipe(g, target, direction)
      g.advance(landing - 1)
      assert.equal(g.health, T.duelHealth - hit)
      g.advance(landing + T.step)
      assert.equal(g.health, T.duelHealth - hit - 1)
      if (g.health > 0) {
        assert.equal(g.phase, 'hurt')
        assert.equal(g.finishing, undefined)
        assert.equal(g.cuts.length, hit + 1)
        g.advance(g.end + 80)
        for (const cut of g.cuts) {
          const rig = g.rig(),
            bone = rig.body[cut.part],
            line = cutLine(rig, cut)
          const center = at(line, 0.5)
          assert.ok(dist(center, closest(center, bone)) <= bone.r + 1)
        }
      }
    }
    assert.equal(g.phase, 'defeat')
    assert.equal(g.finishing?.kind, 'kill')
    assert.equal(g.score, 0)
    g.advance(g.end + 5000)
    assert.equal(g.phase, 'won')
    assert.equal(g.alive, false)
    assert.equal(g.style, style)
    assert.equal(g.effects.filter((e) => e.kind === 'hit').length, T.duelHealth - 1)
    assert.equal(g.effects.filter((e) => e.kind === 'kill').length, 1)
    assert.ok(!g.effects.some((e) => e.kind === 'arrival'))
  }
})

test('guards, misses and a sustained drag cannot drain extra health', () => {
  const g = new Game(10, undefined, 0)
  swipe(g, v(500, 555), v(330, 0))
  g.advance(530)
  assert.equal(g.effects[0].kind, 'guard')
  swipe(g, v(110, 50), v(60, 0))
  g.advance(990)
  assert.equal(g.health, T.duelHealth)
  assert.equal(g.cuts.length, 0)
  openGuard(g)
  const center = g.rig().center
  g.enqueue({ time: g.time, kind: 'down', p: center })
  for (let i = 1; i <= 20; i++)
    g.enqueue({ time: g.time + i * 30, kind: 'move', p: add(center, v(i % 2 ? 75 : -75, 0)) })
  g.advance(g.time + 1000)
  assert.equal(g.health, T.duelHealth - 1)
  assert.equal(g.cuts.length, 1)
  g.advance(g.time + 6000)
  assert.equal(g.phase, 'dead')
  assert.equal(g.health, T.duelHealth - 1)
  assert.equal(g.finishing, undefined)
})

test('scars follow every moving collider including hands and grazing cuts', () => {
  const g = challenge(new Game(235, undefined, 0))
  const initial = g.rig()
  g.advance(T.prep + T.swing * 0.8)
  const moved = g.rig()
  for (const [i, bone] of initial.body.entries()) {
    const p = at(bone, 0.5)
    const cut = bindCut(initial, i, p, v(1, 0.3))
    const line = cutLine(moved, cut)
    assert.ok(dist(at(line, 0.5), at(moved.body[i], 0.5)) < 1e-6)
    const graze = bindCut(initial, i, add(bone.a, v(0, bone.r + T.trace)), v(1, 0))
    const changed = cutLine(moved, graze)
    assert.ok(dist(changed.a, changed.b) > 1)
  }
})
