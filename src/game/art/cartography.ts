import { recolor } from './seasons'
import { landscapePhase } from '../systems/calendar'
import { bridgeSize } from '../world'
import { footprint } from '../footprint'
import type { GameState } from '../../types/game'
import { getTile, MAP_SIZE as baseSize, noise, type World } from '../world'
import { minimapColors } from './terrain'

export type Layer = 'npcs' | 'buildings' | 'resources' | 'quests' | 'pins'
export const layers: Layer[] = ['npcs', 'buildings', 'resources', 'quests', 'pins']
export const mapInk = { npcs: '#a9daf0', buildings: '#ebba91', resources: '#bcd58b', quests: '#edb86e', pins: '#edabc5', route: '#fff0b4' }
export const SCALE = 4
const terrainCache = new WeakMap<World, HTMLCanvasElement>()
export function chartTerrain(world: World, state?: Pick<GameState, 'day' | 'minute'>) {
  const MAP_SIZE = world.size ?? baseSize
  const phase = state ? landscapePhase(state.day, state.minute) : 0
  const cached = terrainCache.get(world)
  if (cached) {
    recolor(cached, phase, false)
    return cached
  }
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = MAP_SIZE * SCALE
  const g = canvas.getContext('2d')!
  for (let y = 0; y < MAP_SIZE; y++) for (let x = 0; x < MAP_SIZE; x++) {
    const tile = getTile(world, x, y), px = x * SCALE, py = y * SCALE
    const v = noise(x, y, world.seed)
    g.fillStyle = world.surfaces?.[y*(world.size??128)+x] === 'sea' ? '#356889' : minimapColors[tile]; g.fillRect(px, py, SCALE, SCALE)
    if (tile === 'forest') {
      g.fillStyle = v < .5 ? '#31543c' : '#426447'; g.fillRect(px, py, 3, 3)
      g.fillStyle = '#789365'; g.fillRect(px + 1, py, 1, 2)
    } else if (tile === 'road' || tile === 'bridge') {
      g.fillStyle = tile === 'bridge' ? '#8e694d' : '#baa270'; g.fillRect(px, py + 3, 4, 1)
    } else if (tile === 'water') {
      g.fillStyle = v > .63 ? '#618e9a' : '#4b7586'; g.fillRect(px + 1, py + (v > .5 ? 1 : 2), 2, 1)
    } else if (v > .58) {
      g.fillStyle = tile === 'grass' ? '#8b9d66' : '#ad8b67'; g.fillRect(px + 1, py + 1, 1, 1)
    }
  }
  recolor(canvas, phase, false)
  terrainCache.set(world, canvas)
  return canvas
}
export function drawStructures(g: CanvasRenderingContext2D, state: GameState, sx = 0, sy = 0) {
  for (const building of state.realm?[...state.realm.lots,...state.buildings]:state.buildings) {
    if(building.x<sx-16||building.y<sy-16||building.x>sx+g.canvas.width/SCALE||building.y>sy+g.canvas.height/SCALE)continue
    const definition = state.content.buildings.find(def => def.id === building.kind)
    if (!definition) continue
    const x = (building.x - sx) * SCALE, y = (building.y - sy) * SCALE
    const { width, height } = building.bridge ? bridgeSize(building.bridge) : footprint(definition, building.orientation)
    const w = width * SCALE, h = height * SCALE
    if(['rail','town-rail-track','town-rail-end'].includes(building.kind)){g.fillStyle=building.construction?'#ffb84e':'#493637';g.fillRect(x,y,w,h);continue}
    if (definition.art === 'road') {
      const paved = building.kind === 'stone-road'
      g.fillStyle = building.construction ? '#e2c079' : building.bridge ? '#8e694d' : paved ? '#aaa796' : minimapColors.road; g.fillRect(x, y, w, h)
      g.fillStyle = paved ? '#7d8278' : '#baa270'; g.fillRect(x, y + h - 1, w, 1)
      continue
    }
    g.fillStyle = '#3b4638'; g.fillRect(x, y, w, h)
    g.fillStyle = building.construction ? '#e2c079' : mapInk.buildings; g.fillRect(x + 1, y, w - 1, Math.max(2, h - 2))
    g.fillStyle = '#8e574c'; g.fillRect(x + 1, y, w - 1, 2)
  }
}
export function glyph(g: CanvasRenderingContext2D, x: number, y: number, color: string, radius = 2) {
  g.fillStyle = '#324036'; g.fillRect(x - radius - 1, y - radius, radius * 2 + 3, radius * 2 + 1)
  g.fillStyle = color; g.fillRect(x - radius, y - radius + 1, radius * 2 + 1, radius * 2 - 1)
  g.fillRect(x - radius + 1, y - radius, radius * 2 - 1, radius * 2 + 1)
}

