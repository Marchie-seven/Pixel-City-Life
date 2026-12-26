import type { GameState, Point } from '../../types/game'
import { t } from '../../i18n'
import { WORLD_SIZE as MAP_SIZE, type World } from '../world'
import { gradeColor, zoneColors, type Bounds, type NaturalDistrict, type Zone } from '../systems/zones'
import { SCALE } from './cartography'

export const zoneName = (zone: Zone) => (zone.kind==='housing'?['','Ⅰ · ','Ⅱ · ','Ⅲ · '][zone.grade??1]:'') + (zone.name || t('district.zoneNumber', { kind: t('district.kind.' + zone.kind), id: zone.id }))
export const naturalName = (district: NaturalDistrict) => district.mineralTypes?.length ? t('v042.mineralZone', {
  id: district.id, types: district.mineralTypes.map(type => t('district.mineral.' + type)).join(' / '),
}) : district.mineral
  ? t('district.natural.deposit', { mineral: t('district.mineral.' + district.mineral), id: district.id })
  : t('district.natural.' + district.kind, { id: district.id })

export function drawDistricts(g: CanvasRenderingContext2D, state: GameState, world: World, view: Bounds, natural = true, selected?: number, zoom = 1, reserved: Bounds[] = [], ownLabels=true) {
  const visible = (r: Bounds) => r.x + r.width > view.x && r.y + r.height > view.y && r.x < view.x + view.width && r.y < view.y + view.height
  const labels: { text: string; r: Bounds; color: string; anchor?: Point; forestSize?: number }[] = []
  const units = 1 / zoom
  g.save()
  g.translate(-view.x * SCALE, -view.y * SCALE)
  if (natural) for (const d of world.districts ?? []) {
    const r = d.bounds
    if (!visible(r)) continue
    const color = zoneColors[d.kind]
    g.fillStyle = color + '12'
    for (const part of d.shape) if (visible(part)) g.fillRect(part.x * SCALE, part.y * SCALE, part.width * SCALE, part.height * SCALE)
    traceEdges(g, districtEdges(d, d.shape), view)
    g.lineWidth = units; g.strokeStyle = color + '99'; g.stroke()
    if (d.anchor.x >= view.x && d.anchor.x < view.x + view.width && d.anchor.y >= view.y && d.anchor.y < view.y + view.height) {
      labels.push({ text: naturalName(d), r, color, anchor: d.anchor,
        forestSize: d.kind === 'forestry' ? d.shape.reduce((sum, part) => sum + part.width * part.height, 0) : undefined })
    }
  }
  g.setLineDash([])
  if (state.zoneOverlay || selected !== undefined) for (const z of state.zones) {
    if (!state.zoneOverlay && selected !== z.id || !z.bounds.some(visible)) continue
    g.fillStyle = gradeColor(z) + (selected === z.id ? '55' : '22')
    for (const area of z.bounds) if (visible(area)) g.fillRect(area.x * SCALE, area.y * SCALE, area.width * SCALE, area.height * SCALE)
    traceEdges(g, zoneEdges(z), view)
    g.strokeStyle = '#283a32'; g.lineWidth = 3.5 * units; g.stroke()
    g.strokeStyle = gradeColor(z); g.lineWidth = (selected === z.id ? 2.5 : 1.5) * units; g.stroke()
    const r = z.bounds.filter(visible).sort((a, b) => b.width * b.height - a.width * a.height)[0]
    if(ownLabels)labels.push({ text: zoneName(z), r, color: gradeColor(z) })
  }
  g.font = 'bold ' + (zoom > 1 ? 14 * units : view.width < 64 ? 9 : 12) + 'px sans-serif'
  g.textAlign = 'left'
  g.lineWidth = 2.75 * units
  g.strokeStyle = '#283b32'
  const occupied = [...reserved]
  let forestLabels = 0
  const forestLimit = zoom > 1 ? 18 : view.width < 64 ? 4 : 12
  labels.sort((a, b) => Number(!!a.anchor) - Number(!!b.anchor) || (b.forestSize ?? MAP_SIZE ** 2) - (a.forestSize ?? MAP_SIZE ** 2))
  for (const { text, r, color, anchor, forestSize } of labels) {
    if (forestSize && forestLabels >= forestLimit) continue
    const maxWidth = (Math.min(view.x + view.width, r.x + r.width) - Math.max(view.x, r.x)) * SCALE - 4 * units
    const width = Math.min(maxWidth, g.measureText(text).width)
    if (maxWidth < 24 * units) continue
    const x = anchor
      ? Math.max(view.x * SCALE + 2 * units, Math.min((view.x + view.width) * SCALE - width - 2 * units, anchor.x * SCALE - width / 2))
      : Math.max(view.x, r.x) * SCALE + 2 * units
    const y = anchor ? Math.max(view.y * SCALE + 9 * units, anchor.y * SCALE) : Math.max(view.y, r.y) * SCALE + 9 * units
    const height = 15 * units
    if (occupied.some(b => b.x < x + width + 2 * units && b.x + b.width > x - 2 * units && b.y < y && b.y + b.height > y - height)) continue
    occupied.push({ x, y: y - height, width, height })
    if (forestSize) forestLabels++
    g.strokeText(text, x, y, maxWidth)
    g.fillStyle = color; g.fillText(text, x, y, maxWidth)
  }
  g.restore()
}
interface Outline { x: number; y: number; edge: number }
function traceEdges(g: CanvasRenderingContext2D, edges: Outline[], view: Bounds) {
  g.beginPath()
  for (const { x, y, edge } of edges) if (x + 1 >= view.x && y + 1 >= view.y && x <= view.x + view.width && y <= view.y + view.height) {
    const px = x * SCALE + (edge === 1 ? SCALE : 0), py = y * SCALE + (edge === 2 ? SCALE : 0)
    g.moveTo(px, py); g.lineTo(px + (edge % 2 ? 0 : SCALE), py + (edge % 2 ? SCALE : 0))
  }
}
const perimeterCache = new WeakMap<object, Outline[]>()
export const zoneEdges = (zone: Zone) => districtEdges(zone, zone.bounds)
function districtEdges(region: object, bounds: Bounds[]) {
  const cached = perimeterCache.get(region)
  if (cached) return cached
  const grid = new Uint8Array(MAP_SIZE * MAP_SIZE)
  for (const r of bounds) for (let y = r.y; y < r.y + r.height; y++) {
    grid.fill(1, y * MAP_SIZE + r.x, y * MAP_SIZE + r.x + r.width)
  }
  const edges: Outline[] = []
  for (const r of bounds) for (let y = r.y; y < r.y + r.height; y++) for (let x = r.x; x < r.x + r.width; x++) {
    const i = y * MAP_SIZE + x
    if (grid[i] !== 1) continue
    grid[i] = 2
    if (y === 0 || !grid[i - MAP_SIZE]) edges.push({ x, y, edge: 0 })
    if (x === MAP_SIZE - 1 || !grid[i + 1]) edges.push({ x, y, edge: 1 })
    if (y === MAP_SIZE - 1 || !grid[i + MAP_SIZE]) edges.push({ x, y, edge: 2 })
    if (x === 0 || !grid[i - 1]) edges.push({ x, y, edge: 3 })
  }
  perimeterCache.set(region, edges)
  return edges
}
