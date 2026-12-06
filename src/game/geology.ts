import { minerals } from '../data/minerals'
import type { Bounds, NaturalDistrict } from './systems/zones'
import { getTile, key, MAP_SIZE, noise, type World } from './world'

const land = (world: World, x: number, y: number) => ['grass', 'forest', 'sand'].includes(getTile(world, x, y))

export function placeDeposits(world: World, village: Bounds, highland: boolean) {
  const { seed, props } = world
  const protectedCell = (x: number, y: number) => x >= village.x && y >= village.y && x < village.x + village.width && y < village.y + village.height
  for (const [id, p] of props) if (p.kind === 'rock' && !protectedCell(p.x, p.y) && noise(p.x, p.y, seed + 119) > .065) props.delete(id)
  const districts: NaturalDistrict[] = []
  let i = 0
  for (let attempt = 0; i < (highland ? 15 : 10) && attempt < 360; attempt++) {
    const radius = highland ? 7 : 6
    const cx = 9 + Math.floor(noise(attempt, 311, seed) * (MAP_SIZE - 18))
    const cy = 9 + Math.floor(noise(attempt, 971, seed) * (MAP_SIZE - 18))
    if (protectedCell(cx, cy) || districts.some(d => Math.abs(d.bounds.x + radius - cx) < 17 && Math.abs(d.bounds.y + radius - cy) < 17)) continue
    const sites = []
    for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) {
      const x = cx + dx, y = cy + dy
      if (protectedCell(x, y) || !land(world, x, y) || Math.hypot(dx, dy) > radius + .25) continue
      if (noise(x, y, seed + 927) > .70) sites.push({ x, y })
    }
    if (sites.length < 13) continue
    const mineral = minerals[i % minerals.length]
    for (const { x, y } of sites) props.set(key(x, y), {
      x, y, kind: 'rock', mineral: noise(x, y, seed - 17) < .24 ? undefined : mineral, variant: (x + y) % 6,
    })
    const minX = Math.min(...sites.map(p => p.x)), minY = Math.min(...sites.map(p => p.y))
    districts.push({ id: ++i, kind: 'mining', mineral, bounds: { x: minX, y: minY, width: Math.max(...sites.map(p => p.x)) - minX + 1, height: Math.max(...sites.map(p => p.y)) - minY + 1 } })
  }
  world.districts = [...districts, ...surveyDistricts(world, true)]
}

export function surveyDistricts(world: World, forestOnly = false): NaturalDistrict[] {
  const districts: NaturalDistrict[] = []
  const step = 16
  const grid = new Map<string, { trees: number; rock: number }>()
  for (const p of world.props.values()) {
    if (p.kind !== 'rock' && p.kind !== 'pine' && p.kind !== 'oak') continue
    const id = key(Math.floor(p.x / step), Math.floor(p.y / step))
    const counts = grid.get(id) ?? { trees: 0, rock: 0 }
    if (p.kind === 'rock') counts.rock++
    else counts.trees++
    grid.set(id, counts)
  }
  for (const [id, counts] of grid) {
    const [x, y] = id.split(',').map(Number)
    const kind = counts.trees >= 39 ? 'forestry' : !forestOnly && counts.rock >= 12 ? 'mining' : undefined
    if (kind) districts.push({ id: y * 8 + x + 1, kind, bounds: { x: x * step, y: y * step, width: step, height: step } })
  }
  return districts.sort((a, b) => a.id - b.id)
}
