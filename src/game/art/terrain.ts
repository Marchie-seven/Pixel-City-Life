import type { Tile } from '../../types/game'
import { getTile, MAP_SIZE, noise, TILE_SIZE, type World } from '../world'
import { canvas, rect, type Brush } from './pixels'

export const CHUNK = 16
const grass = ['#91b369', '#93b56a', '#96b66c', '#98b76d', '#9ab970']
const forest = ['#719454', '#759854', '#789a56', '#7b9e59', '#7e9e5b']
const grassSpeck = ['#a4bd72', '#8cab62', '#86a65d', '#aec37a', '#789e56']
export const minimapColors: Record<Tile, string> = { grass: '#8ca65e', forest: '#507047', water: '#5d9b96', sand: '#a7a579', road: '#d1b17d', soil: '#987459', bridge: '#c9af79' }

export function terrainChunk(world: World, cx: number, cy: number) {
  const bmp = canvas(CHUNK * TILE_SIZE, CHUNK * TILE_SIZE)
  const g = bmp.getContext('2d')!
  for (let vy = 0; vy < CHUNK; vy++) for (let vx = 0; vx < CHUNK; vx++) {
    const x = cx * CHUNK + vx, y = cy * CHUNK + vy
    if (x >= MAP_SIZE || y >= MAP_SIZE) continue
    g.save()
    g.translate(vx * TILE_SIZE, vy * TILE_SIZE)
    paintTile(g, world, x, y)
    g.restore()
  }
  return bmp
}
function paintTile(g: Brush, world: World, x: number, y: number) {
  const tile = getTile(world, x, y)
  const seed = world.seed
  const random = (offset: number) => noise(x + offset * 31, y - offset * 19, seed)
  const around = [getTile(world, x, y - 1), getTile(world, x + 1, y), getTile(world, x, y + 1), getTile(world, x - 1, y)]
  const patch = Math.min(4, Math.floor((Math.sin(x * .34 + y * .22) + Math.cos(y * .4 - x * .13) + 2.7 + random(1) * .8) / 1.16))
  rect(g, (tile === 'forest' ? forest : grass)[patch], 0, 0, 16, 16)
  if (tile === 'water') {
    rect(g, ['#5e9e98', '#5b9a96', '#60a09a'][Math.floor(random(17) * 3)], 0, 0, 16, 16)
    around.forEach((side, i) => {
      if (side !== 'water' && side !== 'bridge') {
        edge(g, '#a2c4a3', i, 2)
        edge(g, '#7db3a5', i, 3, 2)
      }
    })
    if (random(3) > .61) {
      const pos = Math.floor(random(4) * 10), h = 2 + Math.floor(random(5) * 10)
      rect(g, '#83b9ab', pos, h, 4, 1)
      rect(g, '#70ada3', pos + 1, h + 1, 6, 1)
    } else if (random(6) < .23) rect(g, '#54928f', 3, 11, 8, 1)
    return
  }
  if (tile === 'bridge') {
    rect(g, '#5b9996', 0, 0, 16, 16)
    for (let j = 1; j < 16; j += 4) {
      rect(g, '#8c694d', 0, j, 16, 4)
      rect(g, j % 3 ? '#bd9864' : '#c8a271', 0, j, 16, 3)
      rect(g, '#d1b284', 2 + (j % 4), j, 6, 1)
    }
    rect(g, '#655043', 0, 0, 16, 2)
    rect(g, '#d8b67b', 0, 0, 16, 1)
    rect(g, '#73543f', 0, 14, 16, 2)
    rect(g, '#d2ac74', 0, 14, 16, 1)
    rect(g, '#6d513e', 1, 0, 2, 4)
    rect(g, '#6d513e', 1, 12, 2, 4)
    return
  }
  if (tile === 'road') {
    rect(g, '#d2b780', 0, 0, 16, 16)
    around.forEach((side, i) => {
      if (side !== 'road' && side !== 'bridge') {
        edge(g, grass[patch], i, 2)
        edge(g, '#bcab75', i, 1, 2)
        const offset = 1 + Math.floor(random(i + 11) * 11)
        rect(g, grass[patch], i === 1 ? 12 : i === 3 ? 2 : offset, i === 0 ? 2 : i === 2 ? 12 : offset, i % 2 ? 2 : 5, i % 2 ? 5 : 2)
      }
    })
    for (let i = 0; i < 7; i++) rect(g, i % 2 ? '#e0c38a' : '#c2a575', 3 + Math.floor(random(17 + i) * 9), 3 + Math.floor(random(23 + i) * 9), i % 3 === 0 ? 2 : 1, 1)
    return
  }
  if (tile === 'sand') {
    rect(g, '#b2b77a', 0, 0, 16, 16)
    around.forEach((side, i) => {
      if (side === 'water') { edge(g, '#c8c795', i, 4); edge(g, '#91b7a3', i, 1) }
      if (side === 'grass' || side === 'forest') edge(g, side === 'forest' ? forest[patch] : grass[patch], i, 2)
    })
  }
  if (tile === 'soil') {
    rect(g, '#a68259', 0, 0, 16, 16)
    around.forEach((side, i) => { if (side !== 'soil') { edge(g, '#8d754e', i, 1); edge(g, grass[patch], i, 1, 1) } })
    for (let i = 0; i < 6; i++) rect(g, i % 2 ? '#b88e64' : '#997650', 2 + Math.floor(random(i + 7) * 10), 1 + Math.floor(random(i + 19) * 13), 2, 1)
    return
  }
  if (tile === 'forest' || tile === 'grass') {
    const peer = tile === 'forest' ? grass[patch] : forest[patch]
    around.forEach((side, i) => {
      if ((tile === 'forest' && side === 'grass') || (tile === 'grass' && side === 'forest' && random(i + 8) > .7)) {
        const offset = 3 + Math.floor(random(i + 33) * 5)
        rect(g, peer, i === 1 ? 14 : i === 3 ? 0 : offset, i === 0 ? 0 : i === 2 ? 14 : offset, i % 2 ? 2 : 5, i % 2 ? 5 : 2)
      }
    })
  }
  for (let i = 0; i < 9; i++) {
    const px = 1 + Math.floor(random(i + 20) * 14), py = 1 + Math.floor(random(i + 40) * 14)
    rect(g, tile === 'forest' ? forest[(patch + 2 + i) % 5] : grassSpeck[i % 5], px, py, i % 4 === 0 ? 2 : 1, 1)
    if (i % 4 === 0 && random(i + 52) > .45) rect(g, tile === 'forest' ? '#64894e' : '#86a45f', px + 1, py - 1, 1, 1)
  }
}
function edge(g: Brush, color: string, direction: number, thickness: number, offset = 0) {
  const x = direction === 1 ? 16 - thickness - offset : direction === 3 ? offset : 0
  const y = direction === 2 ? 16 - thickness - offset : direction === 0 ? offset : 0
  rect(g, color, x, y, direction % 2 ? thickness : 16, direction % 2 ? 16 : thickness)
}

