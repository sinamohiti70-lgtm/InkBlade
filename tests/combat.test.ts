import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Game } from '../src/game'
import { Stroke, Ink } from '../src/ink'
import { guardProfile, plan, roster } from '../src/ai'
import { solve, swing, prepare, followThrough } from '../src/rig'
import {
  at,
  axis,
  dir,
  thick,
  sweep,
  enter,
  v,
  angle,
  defense,
  mul,
  sub,
  add,
  len,
  dot,
  type V,
} from '../src/geometry'
import { T } from '../src/tuning'
import { challenge, startedDuel } from './duel'
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, a + ' != ' + b)
function swipe(g: Game, time: number, a: V, b: V) {
  g.enqueue({ time, kind: 'down', p: a })
  g.enqueue({ time, kind: 'up', p: b })
}
function block(g: Game, degrees: number, place = 0.8) {
  const blade = g.rig().blade,
    d = axis(blade),
    contact = at(blade, place)
  const t = mul(dir(Math.atan2(d.y, d.x) + (degrees * Math.PI) / 180), 90)
  swipe(g, g.time, sub(contact, t), add(contact, t))
  g.advance(g.time + T.step)
}
test('angle thresholds, reversal and timing / position limits', () => {
  for (const [i, d] of [14.999, 15, 34.999, 35, 54.999, 55, 74.999, 75, 90].entries()) {
    for (const sign of [-1, 1]) {
      const deg = angle(dir(0), mul(dir((d * Math.PI) / 180), sign))
      close(deg, d)
      assert.equal(
        defense(deg, 100, 0.15),
        ['through', 'slip', 'slip', 'weak', 'weak', 'strong', 'strong', 'perfect', 'perfect'][i],
      )
    }
  }
  assert.equal(defense(90, 0, 0.85), 'perfect')
  for (const [time, pos] of [
    [0, 0.851],
    [100.01, 0.5],
    [22, 0.1499],
  ])
    assert.equal(defense(90, time, pos), 'strong')
  assert.ok(Number.isNaN(angle(v(0, 0), v(4, 5))))
})
test('arc tangent through a corner uses local path and preserves endpoints', () => {
  const s = new Stroke(v(0, 0))
  for (const pt of [v(90, 0), v(90, 180), v(320, 180)]) s.append(pt, 0, 100)
  close(angle(s.tangent(125), dir(0)), 90)
  close(angle(s.tangent(90), dir(0)), 45)
  assert.ok(s.segments.every((l) => l.length <= T.spacing))
  assert.deepEqual(s.point(s.length), v(320, 180))
})
test('sweep includes rotating tip and excludes near misses', () => {
  const a = thick(v(0, 0), v(700, 0), 10),
    b = thick(v(0, 0), v(0, 700), 10)
  const path = { a: v(495, 495), b: v(530, 530) }
  assert.ok(Math.abs(sweep(a, b, path) - 0.5) < 0.04)
  assert.equal(sweep(a, b, { a: v(518, 518), b: v(531, 531) }), Infinity)
  assert.equal(enter({ a: v(710, 0), b: v(755, 0) }, a), 0)
})
test('sampling invariant ink, backtracking, exact exhaustion, no drawing until release, capped refund', () => {
  for (const count of [1, 10, 60, 240]) {
    const ink = new Ink()
    ink.begin(v(0, 0))
    for (let j = 1; j <= count; j++) ink.draw(v((300 * j) / count, 0), 1)
    close(ink.amount, 88)
    ink.draw(v(0, 0), 2)
    close(ink.amount, 76)
    ink.draw(v(4000, 0), 4)
    close(ink.active!.last.x, 1900)
    close(ink.amount, 0)
    ink.recharge(4, 1204)
    close(ink.amount, 20)
    assert.equal(ink.draw(v(1950, 0), 1204), undefined)
    ink.release()
    ink.begin(v(1950, 0))
    ink.draw(v(2000, 0), 1210)
    close(ink.amount, 18)
    ink.amount = 98
    ink.refund()
    close(ink.amount, 100)
  }
})
test('parallel resistance and slips do not damage, only first slip delays, fresh rescue', () => {
  const g = startedDuel(41)
  g.advance(T.prep + 175)
  block(g, 0)
  assert.equal(g.lastDefense, 'through')
  close(g.end, T.prep + T.swing)
  const beforeSlip = g.attackProgress!
  block(g, 26)
  assert.equal(g.lastDefense, 'slip')
  assert.ok(g.attackProgress! > beforeSlip)
  assert.ok(g.attackProgress! < beforeSlip + T.step / T.swing)
  close(g.end, T.prep + T.swing + T.slipDelay)
  block(g, 22)
  close(g.end, T.prep + T.swing + T.slipDelay)
  block(g, 71)
  assert.equal(g.phase, 'recoil')
  assert.equal(g.score, 0)
})
test('released line expires after 300ms with no idle hits, taps stay harmless', () => {
  const idle = new Game(4)
  swipe(idle, 13, v(500, 550), v(500, 550))
  swipe(idle, 30, v(480, 550), v(520, 550))
  idle.advance(T.prep + T.swing + 30)
  assert.equal(idle.phase, 'waiting')
  assert.equal(idle.effects.length, 0)
  const run = (time: number) => {
    const g = startedDuel(4)
    swipe(g, time, v(200, 390), v(200, 500))
    g.advance(T.prep + T.swing + 50)
    return g
  }
  const saved = run(1780)
  assert.equal(saved.phase, 'opening')
  const intercept = saved.effects[1].time
  assert.equal(run(intercept - 301).phase, 'dead')
  assert.equal(run(intercept - 299).phase, 'opening')
})
test('repeated horizontal torso swipes meet both the ready guard and the windup defense', () => {
  const g = new Game(1)
  for (const t of [25, 115, 205]) swipe(g, t, v(235, 552), v(760, 552))
  g.advance(570)
  assert.deepEqual(
    g.effects.map((x) => x.kind),
    ['guard', 'guard', 'guard'],
  )
  swipe(g, 1140, v(650, 552), v(380, 552))
  g.advance(1140 + T.attackDelay + T.step)
  assert.equal(g.score, 0)
  assert.equal(g.effects.filter((e) => e.kind === 'guard').length, 4)
})
test('recorded inputs at 30, 60 and 120 fps give equivalent contacts and ink', () => {
  const play = (fps: number) => {
    const g = new Game(1000)
    swipe(g, 50, v(300, 556), v(760, 556))
    swipe(g, 1780, v(200, 390), v(200, 500))
    swipe(g, 2300, v(350, 536), v(650, 536))
    for (let i = 1; i <= fps * 3; i++) g.advance((i * 1000) / fps)
    assert.equal(g.score, 1)
    return [g.effects, g.phase, g.ink.amount, g.pattern]
  }
  assert.deepEqual(play(30), play(120))
  assert.deepEqual(play(60), play(120))
})
test('guard reacts to visible samples only after the reaction delay, at bounded speed', () => {
  const g = new Game(4)
  swipe(g, 4, v(505, 310), v(685, 310))
  const seen = 4 + guardProfile(g.style, g.score).reaction
  g.advance(seen - 1)
  close(g.watch.offset, 0)
  g.advance(seen + 26)
  assert.ok(g.watch.offset > 0 && g.watch.offset <= T.guardSpeed * 26)
  g.advance(410)
  assert.equal(g.effects[0].kind, 'guard')
  assert.equal(g.score, 0)
})
test('seeded styles, all cuts, fixed homes and frame bounds over 300 encounters', () => {
  const directions = new Set(),
    lengths = new Set()
  for (let i = 0; i < 300; i++) {
    const p = plan(9999, i, 0)
    assert.deepEqual(p, plan(9999, i, 0))
    if (i < 7) assert.equal(p.style, roster[i])
    assert.equal(p.style, plan(9999, i, 5).style)
    lengths.add(p.beats.length)
    for (const b of p.beats) {
      assert.ok(b.prep >= 350 && b.prep + b.swing >= 260)
      directions.add(b.direction)
      for (const view of [
        { w: 1000, h: 2164 },
        { w: 1779, h: 1000 },
        { w: 1000, h: 1000 },
      ]) {
        for (const u of [0, 0.25, 0.5, 0.75, 1])
          for (const pose of [prepare(b, u), swing(b, u)]) {
            const rig = solve(pose, view, 450, p.style)
            assert.ok(len(axis(rig.blade)) >= 120)
            for (const q of [rig.blade.a, rig.blade.b, rig.pommel, rig.head]) {
              assert.ok(Math.abs(q.x - 500) <= view.w / 2 - 31 && Math.abs(q.y - 500) <= view.h / 2 - 31)
            }
          }
      }
    }
  }
  assert.equal(directions.size, 8)
  assert.deepEqual([...lengths].sort(), [1, 2, 3, 4, 5])
})
test('one resolved stroke cannot stop a second combo beat', () => {
  const g = new Game(7)
  g.pattern = plan(3, 1, 0)
  g.pattern.beats = [g.beat, g.beat]
  challenge(g)
  g.advance(g.end + 126)
  block(g, 65)
  assert.equal(g.phase, 'recoil')
  g.advance(8000)
  assert.equal(g.beatIndex, 1)
  assert.equal(g.phase, 'dead')
})

test('all eight cuts travel in their telegraphed direction in both orientations', () => {
  const seen = new Set<number>()
  for (let seed = 1; seed <= 200; seed++) {
    const beat = plan(seed, 1, 0).beats[0]
    if (seen.has(beat.direction)) continue
    seen.add(beat.direction)
    for (const view of [
      { w: 1000, h: 2164 },
      { w: 1779, h: 1000 },
    ]) {
      const motion = dir((beat.direction * Math.PI) / 4)
      const position = (u: number) => at(solve(swing(beat, u), view, 0, roster[1]).blade, 0.45)
      const start = position(0)
      let previous = start
      for (let i = 1; i <= 20; i++) {
        const current = position(i / 20)
        assert.ok(dot(sub(current, previous), motion) >= -0.1)
        previous = current
      }
      assert.ok(dot(sub(previous, start), motion) > 300)
      const contact = previous
      for (let i = 1; i <= 4; i++) {
        const pose = followThrough(beat, swing(beat, 1), T.followThrough * i / 4)
        const current = at(solve(pose, view, 0, roster[1]).blade, 0.45)
        assert.ok(dot(sub(current, previous), motion) > 0)
        previous = current
      }
      assert.ok(dot(sub(previous, contact), motion) > 30)
    }
  }
  assert.equal(seen.size, 8)
})

test('only an unblocked impact cuts the screen and input cannot reverse it', () => {
  for (const blocked of [true, false]) {
    const g = startedDuel(235)
    const impact = T.prep + T.swing
    g.advance(impact - 70)
    assert.equal(g.showingCut, false)
    if (blocked) block(g, 90)
    g.advance(impact + T.step)
    assert.equal(g.showingCut, !blocked)
    if (!blocked) {
      swipe(g, g.time, v(100, 550), v(900, 550))
      g.advance(impact + T.screenCut - T.step)
      assert.ok(g.showingCut)
      assert.equal(g.score, 0)
      g.advance(impact + T.screenCut + T.step)
      assert.equal(g.showingCut, false)
      assert.equal(g.phase, 'dead')
    }
  }
})
