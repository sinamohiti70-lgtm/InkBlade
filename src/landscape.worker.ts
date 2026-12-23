import { landscape } from './scenery'
import type { C } from './brush'
import type { View } from './rig'
type Request = { w: number; h: number; view: View; scene: string }
self.onmessage = ({ data: { w, h, view, scene } }: MessageEvent<Request>) => {
  const canvas = new OffscreenCanvas(w, h)
  const ctx = canvas.getContext('2d')!
  const scale = Math.min(w / view.w, h / view.h)
  ctx.setTransform(scale, 0, 0, scale, w / 2 - scale * 500, h / 2 - scale * 500)
  landscape(ctx as unknown as C, view, scene, false)
  const image = canvas.transferToImageBitmap()
  self.postMessage({ image, scene }, { transfer: [image] })
}
