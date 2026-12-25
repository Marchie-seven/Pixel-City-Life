import type { Mineral } from '../data/minerals'
import type { NaturalDistrict } from './systems/zones'
import { zoned } from './systems/zones'
import { footprint } from './footprint'
import { Navigation } from './pathfinding'
import type { Building, GameState, Point, Tile } from '../types/game'

export const MAP_SIZE = 128
export const WORLD_SIZE = 384
export const TILE_SIZE = 16
export const START = { x: 63.5, y: 63.75 }
export const REGIONS = WORLD_SIZE / 8
export const key = (x: number, y: number) => x + ',' + y
export const region = (x: number, y: number) => key(Math.floor(x / 8), Math.floor(y / 8))
export const inBounds = (x: number, y: number) => x >= 0 && y >= 0 && x < WORLD_SIZE && y < WORLD_SIZE

export type PropKind = 'pine' | 'oak' | 'rock' | 'berry' | 'flowers' | 'grass' | 'reeds' | 'fence' | 'sign' | 'lilies' | 'stump' | 'crates'
export interface Prop extends Point { kind: PropKind; variant: number; mineral?: Mineral }
export interface World { size?:number; surfaces?: import("./hydrology").Surface[]; tiles: Tile[]; props: Map<string, Prop>; seed: number; districts?: NaturalDistrict[] }
export const getTile = (world: World, x: number, y: number) => inBounds(x, y) && x<(world.size??MAP_SIZE)&&y<(world.size??MAP_SIZE) ? world.tiles[y * (world.size??MAP_SIZE) + x] : 'water'
export const treeProp = (kind: PropKind) => kind === 'pine' || kind === 'oak'
export const constructionObstacle = (kind: PropKind) => kind === 'rock' || kind === 'fence' || kind === 'crates'

export function hash(text: string) {
  let value = 2166136261
  for (const character of text) value = Math.imul(value ^ character.charCodeAt(0), 16777619)
  return value >>> 0
}
export function noise(x: number, y: number, seed: number) {
  let value = Math.imul(x + 143, 374761393) + Math.imul(y + 241, 668265263) + seed
  value = Math.imul(value ^ (value >>> 13), 1274126177)
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296
}
export function riverX(y: number, seed: number) {
  const phase = noise(0, 0, seed) * 2
  const distance = y - 62
  return 74.3 + Math.sin(distance * .175) * 3.4 + Math.sin(distance * .067) * 1.7
    + Math.sin(distance * .082 + phase) * Math.min(2.8, Math.abs(distance) / 14)
}
function pond(x: number, y: number, cx: number, cy: number, rx: number, ry: number) {
  return ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2
}
function localRoad(x: number, y: number) {
  return (y === 62 && x >= 50 && x <= 86)
    || (x === 63 && y >= 52 && y <= 73)
    || (y === 61 && x >= 56 && x <= 70)
    || (y === 69 && x >= 55 && x <= 69)
    || (x === 57 && y >= 62 && y <= 70)
    || (x === 69 && y >= 63 && y <= 68)
}
const garden = (x: number, y: number) => x >= 58 && x <= 62 && y >= 65 && y <= 68
const protectedArea = (x: number, y: number) => [
  [58, 58, 4, 4], [65, 58, 4, 4], [53, 64, 4, 4], [66, 65, 3, 3], [63, 62, 4, 3],
].some(([a, b, w, h]) => x >= a && y >= b && x < a + w && y < b + h)

export function generateWorld(seedText: string): World {
  const seed = hash(seedText)
  const tiles: Tile[] = []
  const props = new Map<string, Prop>()
  for (let y = 0; y < MAP_SIZE; y++) for (let x = 0; x < MAP_SIZE; x++) {
    const local = x >= 49 && x <= 87 && y >= 50 && y <= 75
    const variation = noise(x, y, seed)
    const grove = Math.sin(x * .21 + y * .11) + Math.cos(y * .26 - x * .12) + Math.sin(y * .31 + x * .28) * .42
    const river = Math.abs(x - riverX(y, seed))
    const lake = Math.min(pond(x, y, 54, 55, 4.2, 3.3), pond(x, y, 31 + seed % 7, 29, 8, 10), pond(x, y, 98, 94 + seed % 6, 11, 9))
    const shore = 2.05 + Math.sin(y * .32) * .68
    let tile: Tile = 'grass'
    if (river < shore || lake < .94 + variation * .12) tile = 'water'
    else if (river < shore + .92 || lake < 1.45) tile = 'sand'
    else if (grove > (local ? .7 : .44)) tile = 'forest'
    const clearing = local && x >= 54 && x <= 70 && y >= 58 && y <= 70
    if (clearing && tile === 'forest') tile = 'grass'
    if (localRoad(x, y) || ((y === 35 || y === 94) && x >= 15 && x <= 112) || (x === 86 && y >= 62 && y <= 94) || (x === 48 && y >= 35 && y <= 62) || (y === 62 && x >= 48 && x <= 50)) {
      tile = tile === 'water' || (river < shore + 1 && y === 62) ? 'bridge' : 'road'
    }
    if (garden(x, y)) tile = 'soil'
    if (protectedArea(x, y) && ['forest', 'sand'].includes(tile)) tile = 'grass'
    tiles.push(tile)
    if (protectedArea(x, y) || garden(x, y)) continue
    let kind: PropKind | undefined
    if (tile === 'forest' && variation < .32) kind = variation < .18 ? 'pine' : 'oak'
    else if (tile === 'grass' && variation < (clearing ? .008 : .055)) kind = variation < .027 ? 'oak' : 'pine'
    else if ((tile === 'grass' || tile === 'forest') && variation > .986) kind = 'rock'
    else if (tile === 'grass' && variation > .96) kind = 'berry'
    else if (tile === 'grass' && variation > .83) kind = variation > .90 ? 'flowers' : 'grass'
    else if (tile === 'sand' && variation < .34) kind = 'reeds'
    else if (tile === 'water' && (river < shore && river > shore - .65 || lake < 1 && lake > .52) && variation > .85) kind = 'lilies'
    if (kind) props.set(key(x, y), { x, y, kind, variant: Math.floor(noise(x + 103, y - 61, seed) * 6) })
  }
  const landmarks: [number, number, PropKind, number][] = [
    [56, 59, 'oak', 2], [57, 60, 'flowers', 3], [60, 58, 'oak', 0], [64, 58, 'pine', 1],
    [68, 57, 'oak', 3], [70, 60, 'pine', 0], [70, 64, 'oak', 1], [68, 68, 'pine', 2],
    [56, 65, 'oak', 2], [55, 64, 'flowers', 0], [56, 64, 'crates', 0],
    [58, 64, 'fence', 0], [59, 64, 'fence', 0], [60, 64, 'fence', 0], [61, 64, 'fence', 0],
    [58, 70, 'flowers', 1], [61, 70, 'oak', 2], [65, 70, 'oak', 2], [66, 70, 'pine', 2],
    [64, 66, 'sign', 0], [65, 64, 'flowers', 3], [68, 63, 'flowers', 0], [53, 63, 'rock', 1],
    [54, 63, 'rock', 2], [55, 61, 'berry', 3], [70, 62, 'sign', 0], [64, 60, 'flowers', 4],
    [52, 59, 'pine', 1], [53, 58, 'pine', 3], [51, 63, 'oak', 2], [54, 70, 'oak', 0],
    [70, 71, 'rock', 1], [50, 67, 'pine', 2], [53, 69, 'pine', 4], [66, 67, 'flowers', 3],
  ]
  for (const [x, y, kind, variant] of landmarks) {
    if (getTile({ tiles, props, seed }, x, y) !== 'water') props.set(key(x, y), { x, y, kind, variant })
  }
  return { tiles, props, seed }
}

export function bridgeSize(span: NonNullable<Building['bridge']>) {
  return { width: span.axis === 'x' ? span.length : 1, height: span.axis === 'y' ? span.length : 1 }
}

const footprints = new WeakMap<GameState, { count: number; source: Building[]; cells: Map<string, Building> }>()
export function buildingAt(state: GameState, x: number, y: number): Building | undefined {
  let index = footprints.get(state)
  if (!index || index.count !== state.buildings.length || index.source !== state.buildings) {
    const definitions = new Map(state.content.buildings.map(definition => [definition.id, definition]))
    const cells = new Map<string, Building>()
    for (const building of state.realm?[...state.realm.lots,...state.buildings]:state.buildings) {
      const definition = definitions.get(building.kind)
      if (!definition) continue
      const { width, height } = building.bridge ? bridgeSize(building.bridge) : footprint(definition, building.orientation)
      for (let dy = 0; dy < height; dy++) for (let dx = 0; dx < width; dx++) {
        cells.set(key(building.x + dx, building.y + dy), building)
      }
    }
    index = { count: state.buildings.length, source: state.buildings, cells }
    footprints.set(state, index)
  }
  return index.cells.get(key(x, y))
}
export function roadType(world: World, state: GameState, x: number, y: number) {
  const base = getTile(world, x, y)
  if (base === 'bridge') return 'bridge'
  const built = buildingAt(state, x, y)
  if(built?.kind==='rail'){
    if(built.bridge)return built.construction||built.condition<=0?undefined:'bridge'
    if(built.under)return built.under.kind==='stone-road'?'paved':built.under.kind==='brick-road'?'brick':built.under.kind==='town-lamps'?'lit':'dirt'
    return base==='road'?'dirt':undefined
  }
  if (built?.bridge) return !built.construction && built.condition > 0 ? 'bridge' : undefined
  if (built?.construction) return base === 'road' || built.construction.overRoad ? 'dirt' : undefined
  if (built?.kind === 'brick-road') return 'brick'
  if (built?.kind === 'town-lamps') return 'lit'
  if (built?.kind === 'stone-road') return 'paved'
  if (base === 'road' || built && state.content.buildings.some(def => def.id === built.kind && def.art === 'road')) return 'dirt'
}
export const roadNeighbors = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const
export function roadMask(world: World, state: GameState, x: number, y: number) {
  return roadNeighbors.reduce((mask, [dx, dy], index) => mask | (roadType(world, state, x + dx, y + dy) ? 1 << index : 0), 0)
}
export function roadCorners(world: World, state: GameState, x: number, y: number, mask: number) {
  const diagonals = [[-1, -1, 9], [1, -1, 3], [1, 1, 6], [-1, 1, 12]] as const
  return diagonals.reduce((corners, [dx, dy, edges], index) =>
    corners | ((mask & edges) === edges && roadType(world, state, x + dx, y + dy) ? 1 << index : 0), 0)
}
export function propAt(world: World, state: GameState, x: number, y: number) {
  const pos = key(x, y)
  const prop = world.props.get(pos)
  const depleted = state.depleted[pos]
  if (!prop || state.clearedVegetation?.[pos] || state.plots[pos] || buildingAt(state, x, y)) return undefined
  if (depleted !== undefined && (depleted > state.day || zoned(state, x, y) || ['road', 'bridge'].includes(getTile(world, x, y)))) return undefined
  return prop
}
export function isBlocked(world: World, state: GameState, x: number, y: number) {
  if (!inBounds(x, y)) return true
  if (getTile(world, x, y) === 'water') return roadType(world, state, x, y) !== 'bridge'
  const building = buildingAt(state, x, y)
  if (building?.construction && !state.content.buildings.find(b => b.id === building.kind)?.walkable) return true
  if (building) return !state.content.buildings.find(b => b.id === building.kind)?.walkable
  const prop = propAt(world, state, x, y)
  return !!prop && constructionObstacle(prop.kind)
}
export function canStand(world: World, state: GameState, x: number, y: number) {
  const left = Math.floor(x - .22), right = Math.floor(x + .22)
  const top = Math.floor(y - .22), bottom = Math.floor(y + .22)
  return !isBlocked(world, state, left, top)
    && (right === left || !isBlocked(world, state, right, top))
    && (bottom === top || !isBlocked(world, state, left, bottom) && (right === left || !isBlocked(world, state, right, bottom)))
}
export function safePosition(world: World, state: GameState, point: Point): Point {
  if (canStand(world, state, point.x, point.y)) return point
  for (let radius = 1; radius < MAP_SIZE; radius++) {
    for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) {
      if (Math.abs(dx) !== radius && Math.abs(dy) !== radius) continue
      const x = Math.floor(point.x) + dx + .5
      const y = Math.floor(point.y) + dy + .5
      if (canStand(world, state, x, y)) return { x, y }
    }
  }
  return { ...START }
}
export function nearbyPath(world: World, state: GameState, start: Point, end: Point): Point[] {
  return new Navigation(world, state).route(start, end, 3)
}
