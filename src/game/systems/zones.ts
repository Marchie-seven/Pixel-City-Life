import {getTile,buildingAt,type World} from '../world'
const terrain=new WeakMap<GameState,World>()
export function registerZoneWorld(s:GameState,w:World){terrain.set(s,w)}
function fishable(s:GameState,pieces:Bounds[]){
  const w=terrain.get(s)
  if(!w)return false
  for(const r of pieces)for(let y=r.y;y<r.y+r.height;y++)for(let x=r.x;x<r.x+r.width;x++)
    if(getTile(w,x,y)==='water'&&!buildingAt(s,x,y))return true
  return false
}
import type { Building, GameState, Point } from '../../types/game'
import { footprint } from '../footprint'

export const zoneKinds = ['agriculture', 'industry', 'forestry', 'mining', 'commerce', 'housing','publicHousing','livestock','fishing'] as const
export type ZoneKind = typeof zoneKinds[number]
export interface Bounds { x: number; y: number; width: number; height: number }
export type HomeGrade = 1|2|3
export const gradeNames = ['','一级 · 木屋 / 石屋','二级 · 红瓦联排屋','三级 · 公寓 / 水塔公寓']
export const homeGrade = (kind:string):HomeGrade => kind.endsWith('town-terrace') ? 2 : kind.endsWith('town-flats') || kind==='apartment' ? 3 : 1
export const gradeColor = (z:Zone) => z.kind==='housing' ? ['','#ffb9ad','#ed80a5','#b293f9'][z.grade??1] : zoneColors[z.kind]
export interface Zone { grade?:HomeGrade; id: number; kind: ZoneKind; name: string; bounds: Bounds[] }
export interface NaturalDistrict { id: number; kind: 'forestry' | 'mining'; bounds: Bounds; shape: Bounds[]; anchor: Point; mineral?: string; mineralTypes?: string[] }
export const zoneColors: Record<ZoneKind, string> = {
  agriculture: '#f3d46e', industry: '#f39650', forestry: '#a5de7b', mining: '#d2a8f6', commerce: '#73dbe4', housing: '#ffa9ba', publicHousing:'#70adff', livestock:'#ed87da', fishing:'#46edff',
}
const SIZE = 384
export const MAX_ZONES = 128
const MAX_PARTS = 512
const inside = (r: Bounds, x: number, y: number) => x >= r.x && y >= r.y && x < r.x + r.width && y < r.y + r.height
export const serviceArea = (site: Building, size = { width: 3, height: 2 }): Bounds => ({ x: site.x - 2, y: site.y - 1, width: Math.max(7, size.width + 4), height: Math.max(6, size.height + 4) })
export function migrateGrades(s:GameState){
  for(const z of s.zones)if(z.kind==='housing' && !z.grade){
    const urban=s.realm?.places.find(p=>p.id===s.realm?.office && p.town)
    const homes=s.buildings.filter(b=>b.owner&&z.bounds.some(r=>inside(r,b.x,b.y)))
    z.grade=homes.some(b=>homeGrade(b.kind)===3)?3:
      homes.some(b=>homeGrade(b.kind)===2) || urban && z.bounds.some(r=>r.x===urban.x-15&&r.y===urban.y+16)?2:1
  }
}
export function zoneAt(zones: Zone[], point: Point) {
  for (let index = zones.length - 1; index >= 0; index--) {
    const zone = zones[index]
    if (zone.bounds.some(bounds => inside(bounds, point.x, point.y))) return zone
  }
}
export function boundsBetween(a: Point, b: Point): Bounds {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x) + 1, height: Math.abs(a.y - b.y) + 1 }
}
function clipped(r: Bounds): Bounds {
  const x = Math.max(0, r.x), y = Math.max(0, r.y)
  return { x, y, width: Math.min(SIZE, r.x + r.width) - x, height: Math.min(SIZE, r.y + r.height) - y }
}
function subtract(r: Bounds, cut: Bounds): Bounds[] {
  const x = Math.max(r.x, cut.x), y = Math.max(r.y, cut.y)
  const right = Math.min(r.x + r.width, cut.x + cut.width), bottom = Math.min(r.y + r.height, cut.y + cut.height)
  if (right <= x || bottom <= y) return [r]
  return [
    { x: r.x, y: r.y, width: r.width, height: y - r.y },
    { x: r.x, y: bottom, width: r.width, height: r.y + r.height - bottom },
    { x: r.x, y, width: x - r.x, height: bottom - y },
    { x: right, y, width: r.x + r.width - right, height: bottom - y },
  ].filter(piece => piece.width > 0 && piece.height > 0)
}
function union(current: Bounds[], incoming: Bounds[]) {
  let result = current.slice()
  for (const rect of incoming) {
    result = result.flatMap(piece => subtract(piece, rect))
    result.push(rect)
    if (result.length > MAX_PARTS) return undefined
  }
  return result
}
const overlaps = (a: Bounds, b: Bounds) => a.x < b.x + b.width && b.x < a.x + a.width
  && a.y < b.y + b.height && b.y < a.y + a.height

export function zoneConflict(state: GameState, kind: ZoneKind, bounds: Bounds[], except?: number, grade?:HomeGrade) {
  return state.zones.some(zone => zone.id !== except && (zone.kind !== kind || kind==='housing' && grade!==undefined && (zone.grade??1)!==grade)
    && zone.bounds.some(other => bounds.some(rect => overlaps(rect, other))))
}

export function updateZone(state: GameState, id: number, kind: ZoneKind, name: string, grade?:HomeGrade) {
  const zone = state.zones.find(entry => entry.id === id)
  if(zone&&kind==='fishing'&&zone.kind!==kind&&!fishable(state,zone.bounds))return false
  if (!zone || (zone.kind !== kind && zoneConflict(state, kind, zone.bounds, id))) return false
  const nextGrade=kind==='housing' ? grade??zone.grade??1 : undefined
  if (nextGrade && zoneConflict(state,kind,zone.bounds,id,nextGrade)) return false
  state.zones = state.zones.map(entry => entry === zone ? { ...zone, kind, grade:nextGrade, name: name.trim().slice(0, 42) } : entry)
  return true
}

export function removeZone(state: GameState, id: number) {
  state.zones = state.zones.filter(zone => zone.id !== id)
}

export function editZone(state: GameState, kind: ZoneKind, rect: Bounds, id?: number, erase = false, grade:HomeGrade=1) {
  const area = clipped(rect)
  if (area.width < 1 || area.height < 1) return undefined
  const selected = state.zones.find(zone => zone.id === id)
  if (!selected && (erase || state.zones.length >= MAX_ZONES)) return undefined
  const bounds = erase && selected ? selected.bounds.flatMap(piece => subtract(piece, area)) : union(selected?.bounds ?? [], [area])
  if (!bounds || bounds.length > MAX_PARTS) return undefined
  const added = selected?.bounds.reduce((parts, current) => parts.flatMap(piece => subtract(piece, current)), [area]) ?? [area]
  if(bounds.length&&(selected?.kind??kind)==='fishing'&&!fishable(state,bounds))return undefined
  const level=(selected?.kind??kind)==='housing' ? (selected ? selected.grade??1 : grade) : undefined
  if (!erase && zoneConflict(state, selected?.kind ?? kind, added, id,level)) return undefined
  const zone = { grade:level, id: selected?.id ?? state.zoneSerial++, kind: selected?.kind ?? kind, name: selected?.name ?? '', bounds }
  state.zones = bounds.length ? [...state.zones.filter(item => item.id !== zone.id), zone] : state.zones.filter(item => item.id !== zone.id)
  return zone
}
export function mergeZones(state: GameState, a: number, b: number) {
  const first = state.zones.find(zone => zone.id === a)
  const second = state.zones.find(zone => zone.id === b)
  if (!first || !second || a === b || first.kind !== second.kind || (first.grade??1)!==(second.grade??1)) return false
  const bounds = union(first.bounds, second.bounds)
  if (!bounds) return false
  state.zones = [...state.zones.filter(zone => zone.id !== a && zone.id !== b), { ...first, bounds }]
  for (const building of state.buildings) if (building.workZone === second.id) building.workZone = first.id
  return true
}
const coverage = new WeakMap<Zone[], Uint16Array>()
function coverageFor(zones: Zone[]) {
  let grid = coverage.get(zones)
  if (grid) return grid
  grid = new Uint16Array(SIZE * SIZE)
  for (const zone of zones) {
    const mask = 1 << zoneKinds.indexOf(zone.kind)
    for (const r of zone.bounds) for (let y = r.y; y < r.y + r.height; y++)
      for (let x = r.x; x < r.x + r.width; x++) grid[y * SIZE + x] |= mask
  }
  coverage.set(zones, grid)
  return grid
}
export function zoned(state: GameState, x: number, y: number, kind?: ZoneKind) {
  x = Math.floor(x); y = Math.floor(y)
  if (!inside({ x: 0, y: 0, width: SIZE, height: SIZE }, x, y)) return false
  const mask = kind ? 1 << zoneKinds.indexOf(kind) : 65535
  return Boolean(coverageFor(state.zones)[y * SIZE + x] & mask)
}
export function zoneNearby(state: GameState, kind: ZoneKind, around: Bounds) {
  return state.zones.some(zone => zone.kind === kind && zone.bounds.some(r => r.x < around.x + around.width && r.x + r.width > around.x && r.y < around.y + around.height && r.y + r.height > around.y))
}
export function legacyZones(state: GameState) {
  const rectangles = new Map<ZoneKind, Bounds[]>()
  function add(kind: ZoneKind, area: Bounds) {
    const r = clipped(area)
    if (r.width < 1 || r.height < 1) return
    const parts = rectangles.get(kind) ?? []
    parts.push(r)
    rectangles.set(kind, parts)
  }
  for (const plot of Object.values(state.plots)) add('agriculture', boundsBetween(plot, plot))
  for (const site of state.buildings) {
    const def = state.content.buildings.find(definition => definition.id === site.kind)
    if (!def) continue
    const size = footprint(def, site.orientation)
    if (def.art === 'farm') add('agriculture', serviceArea(site, size))
    if (def.housing) add(site.owner?'housing':'publicHousing', { ...site, ...size })
    if (def.art === 'market') add('commerce', { ...site, ...size })
    if (def.art === 'workshop' || def.art === 'school') add('industry', { ...site, ...size })
    if (site.kind === 'builders-guild' || site.kind === 'roadworks') continue
    if (def.art === 'warehouse' || def.art === 'workshop') {
      const reach = { x: site.x - 23, y: site.y - 23, width: 47, height: 47 }
      if (site.kind !== 'ore-quarry') add('forestry', reach)
      if (site.kind !== 'timber-yard') add('mining', reach)
    }
  }
  return [...rectangles].flatMap(([kind, parts]) => Array.from({ length: Math.ceil(parts.length / MAX_PARTS) }, (_, i) => ({ kind, bounds: parts.slice(i * MAX_PARTS, (i + 1) * MAX_PARTS) })))
    .slice(0, MAX_ZONES).map(({ kind, bounds }, i) => ({ id: i + 1, kind, name: '', bounds: union([], bounds) ?? bounds }))
}
export function validZones(value: unknown): value is Zone[] {
  const integer = (n: unknown, min: number, max: number) => Number.isInteger(n) && Number(n) >= min && Number(n) <= max
  const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
  if (!Array.isArray(value) || value.length > MAX_ZONES) return false
  const used = new Set<number>()
  return value.every(z => {
    if (!object(z) || !integer(z.id, 1, 1e9) || used.has(Number(z.id)) || !zoneKinds.some(kind => kind === z.kind)
      || z.grade!==undefined && (z.kind!=='housing'||!integer(z.grade,1,3)) || typeof z.name !== 'string' || z.name.length > 42 || !Array.isArray(z.bounds) || !z.bounds.length || z.bounds.length > MAX_PARTS) return false
    used.add(Number(z.id))
    return z.bounds.every(r => object(r) && integer(r.x, 0, SIZE - 1) && integer(r.y, 0, SIZE - 1)
      && integer(r.width, 1, SIZE - Number(r.x)) && integer(r.height, 1, SIZE - Number(r.y)))
  })
}
