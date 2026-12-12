import { canvas, rect, type Brush } from '../game/art/pixels'
import { ink, line } from './streets'

type Arm = [upper: number, lower: number]
export type Pose = { left?: Arm; right?: Arm }
const bodies = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>()

// Posed frames use the idle sprite's 22 × 29 grid. Remove both baked-in
// sleeves and hands once, keeping the original walking frames intact.
function torso(sprite: HTMLCanvasElement, color: string) {
  let image = bodies.get(sprite)
  if (!image) {
    image = canvas(22, 29)
    const g = image.getContext('2d')!
    g.drawImage(sprite, 0, 0)
    for (const x of [4, 14]) {
      g.clearRect(x, 15, 4, 6)
      rect(g, color, x === 4 ? 6 : 14, 15, 2, 5)
      rect(g, ink, x === 4 ? 5 : 16, 15, 1, 6)
    }
    bodies.set(sprite, image)
  }
  return image
}

export function gesture(g: Brush, sprite: HTMLCanvasElement, color: string, x: number, y: number, w: number, h: number, pose?: Pose) {
  g.drawImage(pose ? torso(sprite, color) : sprite, x, y, w, h)
  if (!pose) return
  const unit = h / 29
  const width = Math.max(2, Math.round(unit * 2))
  function arm(side: number, [upper, lower]: Arm = [.19, -.07]) {
    // Angles are measured outwards from the downward vertical.
    const sx = x + w / 2 + side * 5 * unit, sy = y + 15 * unit
    const ex = sx + side * 3 * unit * Math.sin(upper), ey = sy + 3 * unit * Math.cos(upper)
    const hx = ex + side * 3.3 * unit * Math.sin(lower), hy = ey + 3.3 * unit * Math.cos(lower)
    for (const size of [width + 2, width]) {
      const shift = size / 2
      const fill = size === width ? color : ink
      line(g, fill, sx - shift, sy - shift, ex - shift, ey - shift, size)
      line(g, fill, ex - shift, ey - shift, hx - shift, hy - shift, size)
    }
    rect(g, '#efb482', Math.round(hx - width / 2), Math.round(hy - width / 2), width, width)
  }
  arm(-1, pose.left)
  arm(1, pose.right)
}

export function wave(phase: number): Pose {
  return { right: [1.84 + .15 * Math.sin(phase * .7), 3.06 + .64 * Math.sin(phase)] }
}
export function applause(phase: number): Pose {
  const close = (1 + Math.sin(phase)) / 2
  const arm: Arm = [-.12 - .64 * close, -1.94 - .3 * close]
  return { left: arm, right: arm }
}

