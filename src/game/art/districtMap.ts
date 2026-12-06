import type { GameState } from '../../types/game'
import { t } from '../../i18n'
import { MAP_SIZE, type World } from '../world'
import { zoneColors, type Bounds, type NaturalDistrict, type Zone } from '../systems/zones'
import { SCALE } from './cartography'

export const zoneName = (zone: Zone) => zone.name || t('district.zoneNumber', { kind: t('district.kind.' + zone.kind), id: zone.id })
export const naturalName = (district: NaturalDistrict) => district.mineral
  ? t('district.natural.deposit', { mineral: t('district.mineral.' + district.mineral), id: district.id })
  : t('district.natural.' + district.kind, { id: district.id })

export function drawDistricts(g: CanvasRenderingContext2D, state: GameState, world: World, view: Bounds, natural = true, selected?: number) {
  const visible = (r: Bounds) => r.x + r.width > view.x && r.y + r.height > view.y && r.x < view.x + view.width && r.y < view.y + view.height
  const labels: { text: string; r: Bounds; color: string }[] = []
  g.save()
  g.translate(-view.x * SCALE, -view.y * SCALE)
  if (natural) for (const d of world.districts ?? []) {
    const r = d.bounds
    if (!visible(r)) continue
    g.strokeStyle = zoneColors[d.kind]
    g.setLineDash([3, 2])
    g.strokeRect(r.x * SCALE + .5, r.y * SCALE + .5, r.width * SCALE - 1, r.height * SCALE - 1)
    labels.push({ text: naturalName(d), r, color: zoneColors[d.kind] })
  }
  g.setLineDash([])
  if (state.zoneOverlay) for (const z of state.zones) {
    if (!z.bounds.some(visible)) continue
    g.fillStyle = zoneColors[z.kind]
    for (const { x, y, edge } of zoneEdges(z)) if (x >= view.x && y >= view.y && x < view.x + view.width && y < view.y + view.height) {
      g.fillRect(x * SCALE + (edge === 1 ? SCALE - 1 : 0), y * SCALE + (edge === 2 ? SCALE - 1 : 0), edge % 2 ? 1 : SCALE, edge % 2 ? SCALE : 1)
    }
    const r = z.bounds.filter(visible).sort((a, b) => b.width * b.height - a.width * a.height)[0]
    labels.push({ text: zoneName(z), r, color: zoneColors[z.kind] })
    if (selected === z.id) for (const area of z.bounds) {
      g.fillStyle = zoneColors[z.kind] + '55'
      g.fillRect(area.x * SCALE, area.y * SCALE, area.width * SCALE, area.height * SCALE)
    }
  }
  g.font = view.width < 64 ? 'bold 7px sans-serif' : 'bold 9px sans-serif'
  g.textAlign = 'left'
  g.lineWidth = 2
  g.strokeStyle = '#283b32'
  for (const { text, r, color } of labels) {
    const x = Math.max(view.x, r.x) * SCALE + 2, y = Math.max(view.y, r.y) * SCALE + 8
    const width = (Math.min(view.x + view.width, r.x + r.width) - Math.max(view.x, r.x)) * SCALE - 4
    if (width < 24) continue
    g.strokeText(text, x, y, width)
    g.fillStyle = color; g.fillText(text, x, y, width)
  }
  g.restore()
}
interface Outline { x: number; y: number; edge: number }
const perimeterCache = new WeakMap<Zone, Outline[]>()
export function zoneEdges(zone: Zone) {
  const cached = perimeterCache.get(zone)
  if (cached) return cached
  const grid = new Uint8Array(MAP_SIZE * MAP_SIZE)
  for (const r of zone.bounds) for (let y = r.y; y < r.y + r.height; y++) {
    grid.fill(1, y * MAP_SIZE + r.x, y * MAP_SIZE + r.x + r.width)
  }
  const edges: Outline[] = []
  for (const r of zone.bounds) for (let y = r.y; y < r.y + r.height; y++) for (let x = r.x; x < r.x + r.width; x++) {
    const i = y * MAP_SIZE + x
    if (grid[i] !== 1) continue
    grid[i] = 2
    if (y === 0 || !grid[i - MAP_SIZE]) edges.push({ x, y, edge: 0 })
    if (x === MAP_SIZE - 1 || !grid[i + 1]) edges.push({ x, y, edge: 1 })
    if (y === MAP_SIZE - 1 || !grid[i + MAP_SIZE]) edges.push({ x, y, edge: 2 })
    if (x === 0 || !grid[i - 1]) edges.push({ x, y, edge: 3 })
  }
  perimeterCache.set(zone, edges)
  return edges
}
