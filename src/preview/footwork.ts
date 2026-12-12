import { oval, rect, type Brush } from '../game/art/pixels'
import { ink, line } from './streets'

export const sole = 26 / 29
export function squareHeight(depth: number) {
  return Math.round(39 + (depth - 219) / 12)
}

export function walkFrame(distance: number, height: number) {
  return Math.floor(distance / (height * .11)) % 4
}

const deck = 199
const ground = 219
const rise = 5
const tread = 9

export function stairs(g: Brush) {
  for (const edge of [218, 424]) {
    const direction = edge === 218 ? -1 : 1
    for (let i = 1; i < 4; i++) {
      const x = edge + (direction < 0 ? -i : i - 1) * tread
      const y = deck + rise * i
      rect(g, '#673d33', x, y, tread, ground - y + 3)
      rect(g, '#915234', x + 1, y + 2, tread - 1, ground - y)
      rect(g, '#e6ac62', x, y, tread, 3)
      rect(g, '#ffda89', x, y, tread, 1)
    }
  }
}

// Land each boot at the center of a tread. Approach and exit use the
// same stride length, with the final two feet together at the stop.
function footholds(start: number, edge: number, end: number, direction: number) {
  const points: { x: number; y: number }[] = []
  const bottom = edge - direction * (3.5 * tread)
  const top = edge + direction * tread / 2
  const approach = Math.round(Math.abs(bottom - start) / tread)
  const finish = Math.round(Math.abs(end - top) / tread)
  for (let i = 0; i < approach; i++) points.push({ x: start + (bottom - start) * i / approach, y: ground })
  for (let i = 0; i < 4; i++) points.push({ x: bottom + i * direction * tread, y: ground - rise * i })
  for (let i = 0; i <= finish; i++) points.push({ x: top + (end - top) * i / finish, y: deck })
  points.push({ x: end, y: deck })
  return points
}

const paths = [footholds(108, 218, 288, 1), footholds(516, 424, 351, -1)]

export function walkOnstage(g: Brush, frames: HTMLCanvasElement[], rightEntrance: boolean, progress: number) {
  const path = paths[Number(rightEntrance)]
  const height = squareHeight(ground)
  const width = Math.round(height * 22 / 29)
  const phase = progress * (path.length - 1)
  const index = Math.floor(phase)
  const u = phase - index
  const support = path[index]
  const before = path[Math.max(0, index - 1)]
  const after = path[Math.min(path.length - 1, index + 1)]
  const x = Math.round((support.x + before.x + (after.x - before.x) * u) / 2)
  const y = Math.round((support.y + before.y + (after.y - before.y) * u) / 2)
  const swing = u * u * (3 - 2 * u)
  const footX = before.x + (after.x - before.x) * swing
  const footY = before.y + (after.y - before.y) * swing - Math.sin(u * Math.PI) * 6
  const offset = index % 2 ? 1 : -1
  const stride = phase * 2
  const frame = Math.floor(stride) % 4
  // Transfer the weight between planted feet without sliding the shadow up a riser.
  g.save()
  const weight = Math.sin(u * Math.PI)
  g.globalAlpha = .5 + .5 * weight
  oval(g, '#38263555', Math.round(support.x) - 6, support.y - 1, 12, 3)
  const contact = u < .5 ? before : after
  g.globalAlpha = .5 - .5 * weight
  oval(g, '#38263555', Math.round(contact.x) - 6, contact.y - 1, 12, 3)
  g.restore()
  for (const [px, py, side] of [[support.x, support.y, offset], [footX, footY, -offset]]) {
    const ankle = Math.round(px + side * 2)
    const soleY = Math.round(py)
    line(g, ink, x + side * 3 - 2, y - 10, ankle - 2, soleY - 5, 5)
    rect(g, '#594137', ankle - 3, soleY - 4, 7, 4)
    rect(g, '#ab7752', ankle - 2 + (rightEntrance ? -1 : 1), soleY - 4, 4, 1)
  }
  // Crop before the original legs and baked ground shadow.
  g.drawImage(frames[frame], 0, 0, 22, 21, x - Math.round(width / 2), y - Math.round(height * sole), width, Math.round(height * 21 / 29))
}
