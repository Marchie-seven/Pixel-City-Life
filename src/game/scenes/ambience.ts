import type Phaser from 'phaser'
import type { GameState, Point, Quality, Tool } from '../../types/game'
import { noise, TILE_SIZE } from '../world'
import { canvas, oval } from '../art/pixels'

export function lanternTexture() {
  const node = canvas(36, 28)
  const g = node.getContext('2d')!
  oval(g, '#f3b96413', 0, 0, 36, 28)
  oval(g, '#f3b56d18', 4, 3, 28, 22)
  oval(g, '#f9cb7c23', 8, 6, 20, 16)
  oval(g, '#ffda9629', 11, 8, 14, 12)
  oval(g, '#ffe19a38', 14, 10, 8, 8)
  return node
}

export function dusk(minute: number) {
  if (minute < 310) return .52
  if (minute < 420) return (420 - minute) / 110 * .52
  if (minute > 1180) return Math.min(.52, (minute - 1180) / 210 * .52)
  return 0
}

export function paintAmbience(g: Phaser.GameObjects.Graphics, view: Phaser.Geom.Rectangle, state: GameState, time: number, seed: number, quality: Quality, water: Point[]) {
  const { x, y, width, height } = view
  if (width <= 0 || height <= 0) return
  const detail = quality === 'detailed'
  g.clear()
  for (const point of water) {
    if (point.x * TILE_SIZE < x - 16 || point.x * TILE_SIZE > x + width || point.y * TILE_SIZE < y - 16 || point.y * TILE_SIZE > y + height) continue
    const phase = noise(point.x + 72, point.y, seed)
    const frame = Math.floor(time / 185 + phase * 16) % 10
    if (frame > 6) continue
    const drift = (frame + Math.floor(phase * 5)) % 9
    const px = point.x * TILE_SIZE + drift
    const py = point.y * TILE_SIZE + 3 + Math.floor(phase * 9)
    g.fillStyle(0xb4d8bd, .13 + (frame === 3 ? .32 : .07)).fillRect(px, py, 4 + frame % 4, 1)
    if (detail) g.fillStyle(0x8bc4b8, .18).fillRect(px + 2, py + 2, 4, 1)
  }

  const night = dusk(state.minute)
  const sunrise = Math.max(0, 1 - Math.abs(state.minute - 390) / 110)
  const sunset = Math.max(0, 1 - Math.abs(state.minute - 1120) / 125)
  if (night > 0) g.fillStyle(0x283354, night).fillRect(x - 8, y - 8, width + 16, height + 16)
  if (sunrise > 0 || sunset > 0) g.fillStyle(sunset > sunrise ? 0xe99c62 : 0xf4ca8b, Math.max(sunrise, sunset) * .20).fillRect(x - 8, y - 8, width + 16, height + 16)

  const rain = state.weather === 'Rain', snow = state.weather === 'Snow'
  if (state.weather !== 'Clear') g.fillStyle(snow ? 0xc9dceb : 0x455e72, snow ? .19 : rain ? .16 : .1).fillRect(x - 8, y - 8, width + 16, height + 16)
  if (rain || snow) {
    const drops = rain ? (detail ? 110 : 32) : detail ? 76 : 24
    const speed = rain ? .18 : .012
    for (let i = 0; i < drops; i++) {
      const depth = i % 3
      const drift = rain ? Math.sin(i + time / 900) * 5
        : Math.sin(i * 2.3 + time / (1050 + depth * 330)) * (4 + depth * 3) + Math.sin(time / 2900) * 9
      const px = x + ((i * 97 + time * speed * (rain ? -.31 : .38) + drift + width * 2000) % width)
      const py = y + ((i * 89 + time * speed * (1 + i % 5 * .12 + (rain ? 0 : depth * .35))) % height)
      if (rain) {
        g.fillStyle(i % 3 ? 0xb4d5c8 : 0xd6e7e0, i % 3 ? .34 : .56)
        g.fillRect(px | 0, py | 0, 1, 4).fillRect((px | 0) + 1, (py | 0) - 2, 1, 3)
        if (detail && i % 9 === 0) g.fillStyle(0xd3e3cb, .22).fillRect((px | 0) - 2, (py | 0) + 7, 5, 1)
      } else {
        const fx = Math.floor(px), fy = Math.floor(py)
        g.fillStyle(0xfffdf5, .52 + depth * .18)
        if (detail && i % 9 === 2) g.fillRect(fx - 1, fy, 3, 1).fillRect(fx, fy - 1, 1, 3)
        else g.fillRect(fx, fy, depth === 2 ? 2 : 1, depth === 2 ? 2 : 1)
      }
    }
  } else if (detail) {
    for (let i = 0; i < 27; i++) {
      const px = x + ((i * 191 + time * .012) % width)
      const py = y + ((i * 83 + time * .0035 + Math.sin(time / 610 + i) * 11 + height * 3) % height)
      const lamp = night > .15
      g.fillStyle(lamp ? 0xf4dc85 : i % 3 ? 0xd1bf78 : 0xdd9367, .19 + Math.sin(i + time / 700) ** 2 * .36)
      g.fillRect(px | 0, py | 0, lamp ? 2 : 3, 1).fillRect((px | 0) + 1, (py | 0) + 1, 1, 1)
    }
  }
}

const colors: Record<Tool, [number, number]> = {
  axe: [0xd6a06a, 0xffdc97], pick: [0x929f9c, 0xd7c9a1], seeds: [0x8d9b5d, 0xf0d37f],
  water: [0x85c4c1, 0xd2f0d6], sickle: [0xdba281, 0xe7d88f], hoe: [0xa87953, 0xd6a878],
  hand: [0xbe7d83, 0xd5ac87],
}
export function drawToolEffect(g: Phaser.GameObjects.Graphics, actor: Point, action: { tool: Tool; target: Point }, phase: number, quality: Quality) {
  const [shade, bright] = colors[action.tool]
  const x = actor.x * 16, y = actor.y * 16 - 10
  const tx = (action.target.x + .5) * 16, ty = (action.target.y + .5) * 16
  const angle = Math.atan2(ty - y, tx - x)
  if (phase < .59) {
    const arc = angle + (phase / .59 - .43) * 2.15
    const length = action.tool === 'axe' || action.tool === 'pick' || action.tool === 'hoe' ? 13 : 9
    const a = Math.round(x + Math.cos(arc) * length), b = Math.round(y + Math.sin(arc) * length)
    g.lineStyle(2, 0x6d5340, .95).lineBetween(Math.round(x), Math.round(y), a, b)
    g.fillStyle(shade).fillRect(a - 3, b - 3, 7, 5).fillStyle(bright).fillRect(a - 2, b - 3, 5, 1)
  }
  const impact = Math.max(0, phase - .15)
  const particles = quality === 'detailed' ? 12 : 5
  for (let i = 0; i < particles; i++) {
    const heading = i * 2.39
    const distance = impact * (12 + i % 5 * 7)
    const px = tx + Math.cos(heading) * distance
    const py = ty + Math.sin(heading) * distance * .65 + impact ** 2 * 15 - 4
    g.fillStyle(i % 3 ? shade : bright, (1 - phase) * .92).fillRect(px | 0, py | 0, i % 3 ? 2 : 3, 2)
  }
}
