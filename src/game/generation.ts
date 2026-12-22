import { shapeWaters } from './hydrology'
import { thinCanopy } from './canopy'
import { placeDeposits } from './geology'
import { surveyDistricts } from './naturalDistricts'
import type { Point, Tile } from '../types/game'
import { MAP_SIZE, generateWorld, getTile, hash, key, noise, type PropKind, type World } from './world'

export const worldTypes = ['valley', 'forest', 'highland', 'archipelago', 'plains', 'random'] as const
export type WorldType = typeof worldTypes[number]
export type WorldVersion = 1 | 2 | 3 | 4 | 5 | 6 | 7
export const GENERATOR_VERSION = 7
export const DEFAULT_SEED = 'foxglove-1978'
const profiles = {
  valley: { lakes: 3, size: 10, woods: .51, rocks: .013, river: 3 },
  forest: { lakes: 4, size: 8, woods: .35, rocks: .009, river: 2 },
  highland: { lakes: 3, size: 7, woods: .57, rocks: .033, river: 2 },
  archipelago: { lakes: 11, size: 18, woods: .50, rocks: .011, river: 5 },
  plains: { lakes: 2, size: 6, woods: .70, rocks: .007, river: 1.5 },
}
function field(x: number, y: number, scale: number, seed: number) {
  const a = Math.floor(x / scale), b = Math.floor(y / scale)
  const fx = x / scale - a, fy = y / scale - b
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy)
  const top = noise(a, b, seed) * (1 - u) + noise(a + 1, b, seed) * u
  const bottom = noise(a, b + 1, seed) * (1 - u) + noise(a + 1, b + 1, seed) * u
  return top * (1 - v) + bottom * v
}
function offset(seed: number) {
  return { x: Math.floor(noise(12, 13, seed) * 65) - 32, y: Math.floor(noise(14, 15, seed) * 65) - 32 }
}
export function villagePoint(seed: string, version: WorldVersion, point: Point): Point {
  if (version === 1 || version >= 3 && seed === DEFAULT_SEED) return point
  const shift = offset(hash(seed))
  return { x: point.x + shift.x, y: point.y + shift.y }
}

export function worldFor(seedText: string, version: WorldVersion, type: WorldType, town=false): World {
  if (version === 1 || version >= 3 && seedText === DEFAULT_SEED && type === 'valley') {
    const world = generateWorld(seedText)
    const village = { x: 49, y: 50, width: 39, height: 26 }
    if (version >= 7) shapeWaters(world, {x:61,y:64}, true, 0, 0, 0)
    if (version >= 4) thinCanopy(world, village)
    if (version >= 3) placeDeposits(world, village, false, version >= 6 ? 'clustered' : version >= 5 ? 'compact' : 'classic')
    world.districts = surveyDistricts(world, version >= 6)
    return world
  }
  const seed = hash(seedText), shift = villagePoint(seedText, version, { x: 0, y: 0 })
  const actual = type === 'random' ? worldTypes[Math.floor(noise(51, 61, seed) * 5)] as keyof typeof profiles : type
  const profile = profiles[actual]
  const template = generateWorld(seedText)
  const transpose = noise(7, 9, seed) < .46
  const river = Array.from({ length: MAP_SIZE }, (_, y) => 13 + field(17, y, 24, seed + 61) * 101)
  const lakes = Array.from({ length: profile.lakes }, (_, i) => ({
    x: 6 + noise(i, 73, seed) * 116, y: 6 + noise(i, 79, seed) * 116,
    rx: profile.size * (.53 + noise(i, 5, seed)), ry: profile.size * (.51 + noise(i, 8, seed)),
  }))
  const world: World = { tiles: [], props: new Map(), seed }
  for (let y = 0; y < MAP_SIZE; y++) for (let x = 0; x < MAP_SIZE; x++) {
    const localX = x - shift.x, localY = y - shift.y
    const local = localX >= 50 && localX <= 71 && localY >= 57 && localY <= 71
    const a = transpose ? y : x, b = transpose ? x : y
    const variation = noise(x, y, seed)
    const riverDist = version >= 7 ? Infinity : Math.abs(a - river[b]) / profile.river
    const lakeDist = version >= 7 ? Infinity : Math.min(...lakes.map(lake => ((x - lake.x) / lake.rx) ** 2 + ((y - lake.y) / lake.ry) ** 2))
      + (field(x, y, 6, seed + 21) - .5) * .48
    const high = field(x, y, 22, seed + 82)
    const grove = field(x, y, 17, seed + 72) * .78 + field(x, y, 5, seed - 825) * .22
    let tile: Tile = riverDist < 1 || lakeDist < 1 ? 'water' : riverDist < 1.45 || lakeDist < 1.25 ? 'sand' : grove > profile.woods ? 'forest' : 'grass'
    let kind: PropKind | undefined
    if (local) {
      tile = getTile(template, localX, localY)
      if (tile === 'water') tile = 'grass'
      if (tile === 'bridge') tile = 'road'
      kind = template.props.get(key(localX, localY))?.kind
    } else if (tile === 'forest' && variation < .36) kind = variation < .21 ? 'pine' : 'oak'
    else if ((tile === 'forest' || tile === 'grass') && variation > 1 - profile.rocks * (1 + high * high * (actual === 'highland' ? 9 : 2))) kind = 'rock'
    else if (tile === 'grass' && variation > .96) kind = 'berry'
    else if (tile === 'grass' && variation > .85) kind = variation > .91 ? 'flowers' : 'grass'
    else if (tile === 'sand' && variation > .67) kind = 'reeds'
    else if (tile === 'water' && variation > .95 && (riverDist > .69 || lakeDist > .81 && lakeDist < 1)) kind = 'lilies'
    world.tiles.push(tile)
    if (kind) world.props.set(key(x, y), { x, y, kind, variant: Math.floor(noise(x + 103, y - 61, seed) * 6) })
  }
  const south = version >= 7 && shapeWaters(world, {x:61+shift.x,y:64+shift.y}, false, profile.lakes, profile.size, profile.river)
  function road(x: number, y: number) {
    const index = y * MAP_SIZE + x
    const tile = world.tiles[index]
    if (tile === 'soil' || world.surfaces?.[index] === 'sea') return
    world.tiles[index] = tile === 'water' || tile === 'bridge' ? 'bridge' : 'road'
    world.props.delete(key(x, y))
  }
  // The two village exits connect to a continuous four-way trail network.
  for (const side of [-1, 1]) {
    const start = { x: (side === -1 ? 50 : 71) + shift.x, y: 62 + shift.y }
    const bend = 64 + Math.round((noise(side * 13, 44, seed) - .5) * 92)
    const far = version < 7 ? bend : south ? Math.min(103, bend) : Math.max(24, bend)
    const edge = side === -1 ? 3 : MAP_SIZE - 4
    const turn = side === -1 ? start.x - 8 : start.x + 8
    for (let x = start.x; x !== turn; x += side) road(x, start.y)
    for (let y = Math.min(start.y, far); y <= Math.max(start.y, far); y++) road(turn, y)
    for (let x = turn; x !== edge; x += side) road(x, far)
    const branch = side === -1 ? 9 : MAP_SIZE - 10
    for (let y = Math.min(far, branch); y <= Math.max(far, branch); y++) road(edge, y)
  }
  const village = { x: 50 + shift.x, y: 57 + shift.y, width: 22, height: 15 }
  if (version >= 4) thinCanopy(world, village)
  if (version >= 3) placeDeposits(world, village, actual === 'highland', version >= 6 ? 'clustered' : version >= 5 ? 'compact' : 'classic')
  // The two appointment seeds have a dry terrace here. Keep the outer
  // trails and river network. Streets in the centre are editable buildings.
  if(town)for(let y=47;y<=77;y++)for(let x=39;x<=82;x++){
    const i=(y+shift.y)*MAP_SIZE+x+shift.x
    if(world.tiles[i]==='water'||world.tiles[i]==='bridge')continue
    world.tiles[i]='grass'
    world.props.delete(key(x+shift.x,y+shift.y))
  }
  world.districts = surveyDistricts(world, version >= 6)
  return world
}

