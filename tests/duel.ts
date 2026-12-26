import { Game } from '../src/game'
import { v } from '../src/geometry'
import type { View } from '../src/rig'
import { T } from '../src/tuning'

// Start an encounter with a real stroke clear of the fighter and blade.
export function challenge(g: Game) {
  g.enqueue({ time: g.time, kind: 'down', p: v(50, 50) })
  g.enqueue({ time: g.time, kind: 'up', p: v(115, 50) })
  g.advance(g.time + T.step)
  return g
}

export function startedDuel(seed: number, view?: View) {
  return challenge(new Game(seed, view))
}
