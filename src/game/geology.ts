import { minerals } from '../data/minerals'
import type { Bounds } from './systems/zones'
import { getTile, key, MAP_SIZE, noise, type World } from './world'

const land = (world: World, x: number, y: number) => !world.surfaces?.[y*MAP_SIZE+x] && ['grass', 'forest', 'sand'].includes(getTile(world, x, y))

export function placeDeposits(world: World, village: Bounds, highland: boolean, layout: 'classic' | 'compact' | 'clustered' = 'classic') {
  const { seed, props } = world
  const compact = layout !== 'classic', clustered = layout === 'clustered'
  const protectedCell = (x: number, y: number) => x >= village.x && y >= village.y && x < village.x + village.width && y < village.y + village.height
  for (const [id, p] of props) if (p.kind === 'rock' && !protectedCell(p.x, p.y) && noise(p.x, p.y, seed + 119) > .065) props.delete(id)
  if (compact) for (const [id, p] of props) if (p.kind === 'rock' && !protectedCell(p.x, p.y) && noise(p.x, p.y, seed + 410) > (clustered ? .08 : .28)) props.delete(id)
  const districts: Bounds[] = []
  const limit = clustered ? (highland ? 5 : 4) : compact ? (highland ? 7 : 5) : highland ? 15 : 10
  let i = 0
  for (let attempt = 0; i < limit && attempt < 360; attempt++) {
    const radius = clustered ? 4 : compact ? (highland ? 5 : 4) : (highland ? 7 : 6)
    const cx = 9 + Math.floor(noise(attempt, 311, seed) * (MAP_SIZE - 18))
    const cy = 9 + Math.floor(noise(attempt, 971, seed) * (MAP_SIZE - 18))
    if (protectedCell(cx, cy) || districts.some(d => Math.abs(d.x + radius - cx) < 17 && Math.abs(d.y + radius - cy) < 17)) continue
    const sites = []
    for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) {
      const x = cx + dx, y = cy + dy
      if (protectedCell(x, y) || !land(world, x, y) || Math.hypot(dx, dy) > radius + .25) continue
      if (noise(x, y, seed + 927) > (clustered ? .62 : compact ? .56 : .70)) sites.push({ x, y })
    }
    if (sites.length < 13) continue
    const mineral = minerals[i % minerals.length]
    for (const [index, { x, y }] of sites.entries()) {
      const vein = clustered && i === 0 && index < 4 ? minerals.at(-1) : mineral
      props.set(key(x, y), { x, y, kind: 'rock',
        mineral: clustered && index < 4 || noise(x, y, seed - 17) >= .24 ? vein : undefined, variant: (x + y) % 6 })
    }
    const minX = Math.min(...sites.map(p => p.x)), minY = Math.min(...sites.map(p => p.y))
    districts.push({ x: minX, y: minY, width: Math.max(...sites.map(p => p.x)) - minX + 1, height: Math.max(...sites.map(p => p.y)) - minY + 1 })
    i++
  }
}
