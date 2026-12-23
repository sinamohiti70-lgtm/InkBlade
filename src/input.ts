import { v, type V } from './geometry'
import type { View } from './rig'
import type { Game } from './game'
import { T } from './tuning'

export function viewport(width: number, height: number): View {
  const unit = T.side / Math.min(width, height)
  return { w: width * unit, h: height * unit }
}
export function mapPointer(p: V, rect: DOMRect, world: View, camera = v(500, 500)) {
  const scale = Math.min(rect.width / world.w, rect.height / world.h)
  return v(
    camera.x + (p.x - rect.left - rect.width / 2) / scale,
    camera.y + (p.y - rect.top - rect.height / 2) / scale,
  )
}
export class Pen {
  id?: number
  preview?: V
  constructor(
    public surface: HTMLElement,
    game: () => Game | undefined,
    clock: (stamp: number) => number,
  ) {
    const send = (e: PointerEvent, kind: 'down' | 'move' | 'up') => {
      const g = game()
      if (!g || this.id !== e.pointerId) return
      const rect = surface.getBoundingClientRect()
      const samples = kind === 'move' ? e.getCoalescedEvents?.() : undefined
      for (const q of samples?.length ? samples : [e]) {
        const p = mapPointer(v(q.clientX, q.clientY), rect, g.view)
        g.enqueue({ kind, p, time: Math.max(g.time, clock(q.timeStamp)) })
        this.preview = p
      }
    }
    surface.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || this.id !== undefined || !game() || !e.isPrimary) return
      surface.setPointerCapture((this.id = e.pointerId))
      send(e, 'down')
    })
    surface.addEventListener('pointermove', (e) => send(e, 'move'))
    surface.addEventListener('pointerup', (e) => {
      if (e.pointerId !== this.id) return
      send(e, 'up')
      this.clear()
    })
    for (const name of ['pointercancel', 'lostpointercapture'] as const)
      surface.addEventListener(name, (e) => {
        if (this.id === e.pointerId) {
          game()?.cancel()
          this.clear()
        }
      })
    surface.oncontextmenu = (e) => e.preventDefault()
  }
  clear() {
    const id = this.id
    this.id = undefined
    this.preview = undefined
    if (id !== undefined && this.surface.hasPointerCapture(id)) this.surface.releasePointerCapture(id)
  }
}
