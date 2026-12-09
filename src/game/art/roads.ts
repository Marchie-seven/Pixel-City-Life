import { canvas, rect } from './pixels'
import type { roadType } from '../world'

export function roadSprite(kind: NonNullable<ReturnType<typeof roadType>>, mask: number, corners: number) {
  const tile = canvas(16, 16)
  const g = tile.getContext('2d')!
  const palette = kind === 'paved' ? ['#6d695d', '#a49e8f', '#c5bbaa'] : kind === 'bridge' ? ['#6d5140', '#b4905f', '#d5b582'] : ['#ad9164', '#d3b681', '#e2c58f']
  const inRoad = (x: number, y: number) => (x >= 3 && x <= 12 && y >= 3 && y <= 12)
    || !!(mask & 1) && x >= 3 && x <= 12 && y < 3 || !!(mask & 2) && x > 12 && y >= 3 && y <= 12
    || !!(mask & 4) && x >= 3 && x <= 12 && y > 12 || !!(mask & 8) && x < 3 && y >= 3 && y <= 12
    || !!(corners & 1) && x < 3 && y < 3 || !!(corners & 2) && x > 12 && y < 3
    || !!(corners & 4) && x > 12 && y > 12 || !!(corners & 8) && x < 3 && y > 12
  const alongY = !!(mask & 5) && !(mask & 10)
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    if (!inRoad(x, y)) continue
    const shoulder = x > 0 && !inRoad(x - 1, y) || x < 15 && !inRoad(x + 1, y)
      || y > 0 && !inRoad(x, y - 1) || y < 15 && !inRoad(x, y + 1)
    const seam = kind === 'paved' ? (y % 4 === 0 || (x + (y >= 8 ? 2 : 0)) % 5 === 0)
      : kind === 'bridge' ? (alongY ? y : x) % 4 === 0 : (x * 11 + y * 7) % 23 === 0
    rect(g, palette[shoulder ? 0 : seam ? 2 : 1], x, y, 1, 1)
  }
  return tile
}
