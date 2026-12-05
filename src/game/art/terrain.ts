import type { Tile } from '../../types/game'
import { getTile, MAP_SIZE, noise, TILE_SIZE, type World } from '../world'
import { canvas, rect, type Brush } from './pixels'

export const CHUNK = 16
const grass = ['#8aa85c', '#91ac5f', '#97b165', '#9db668', '#a6ba70']
const forest = ['#5e814f', '#698953', '#709052', '#789951', '#809e55']
const grassSpeck = ['#b0bd72', '#8aab60', '#82a158', '#adc079', '#769950']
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
  const palettes = tile === 'forest' ? forest : grass
  rect(g, palettes[patch], 0, 0, 16, 16)
  if (tile === 'water') {
    const depth = around.filter(side => side === 'water' || side === 'bridge').length
    rect(g, depth < 4 ? '#579b96' : '#4e8f91', 0, 0, 16, 16)
    around.forEach((side, i) => {
      if (side !== 'water' && side !== 'bridge') {
        feather(g, '#6aa9a0', i, 5, x, y, seed)
        feather(g, '#88bba7', i, 3, x, y, seed)
        feather(g, '#c4d5ab', i, 1, x, y, seed)
      }
    })
    for (let i = 0; i < 3; i++) {
      const px = Math.floor(random(4 + i) * 10), py = 2 + Math.floor(random(8 + i) * 12)
      rect(g, i % 2 ? '#468489' : '#6aa8a2', px, py, 2 + Math.floor(random(31 + i) * 6), 1)
      if (random(17 + i) > .7) rect(g, '#82b4a7', px + 1, py - 1, 3, 1)
    }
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
    for (const row of [5, 8, 11]) {
      rect(g, '#85664d', 2, row, 1, 1)
      rect(g, '#917755', 13, row + 1, 1, 1)
      rect(g, '#ddbc83', 5 + row % 4, row, 7, 1)
    }
    return
  }
  if (tile === 'road') {
    rect(g, '#d5b886', 0, 0, 16, 16)
    const vertical = around[0] === 'road' && around[2] === 'road'
    const horizontal = around[1] === 'road' && around[3] === 'road'
    if (vertical) {
      rect(g, '#c4a375', 4, 0, 1, 16)
      rect(g, '#e1c591', 6, 0, 2, 16)
    }
    if (horizontal) {
      rect(g, '#c6aa7d', 0, 4, 16, 1)
      rect(g, '#e1c591', 0, 6, 16, 2)
    }
    around.forEach((side, i) => {
      if (side !== 'road' && side !== 'bridge') {
        feather(g, '#b6ad72', i, 3, x, y, seed)
        feather(g, side === 'forest' ? forest[patch] : grass[patch], i, 2, x, y, seed)
        const offset = 1 + Math.floor(random(i + 11) * 11)
        rect(g, grass[patch], i === 1 ? 12 : i === 3 ? 2 : offset, i === 0 ? 2 : i === 2 ? 12 : offset, i % 2 ? 2 : 5, i % 2 ? 5 : 2)
      }
    })
    for (let i = 0; i < 7; i++) rect(g, i % 2 ? '#e0c38a' : '#c2a575', 3 + Math.floor(random(17 + i) * 9), 3 + Math.floor(random(23 + i) * 9), i % 3 === 0 ? 2 : 1, 1)
    if (random(61) > .71) {
      const px = 3 + Math.floor(random(63) * 10), py = 3 + Math.floor(random(64) * 9)
      rect(g, '#ac9870', px, py, 3, 2)
      rect(g, '#e6d29e', px, py, 2, 1)
    }
    return
  }
  if (tile === 'sand') {
    rect(g, '#b2b77a', 0, 0, 16, 16)
    around.forEach((side, i) => {
      if (side === 'water') { feather(g, '#cdc598', i, 5, x, y, seed); feather(g, '#9cbca1', i, 2, x, y, seed) }
      if (side === 'grass' || side === 'forest') feather(g, side === 'forest' ? forest[patch] : grass[patch], i, 3, x, y, seed)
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
        feather(g, peer, i, tile === 'forest' ? 2 : 1, x, y, seed)
      }
    })
  }
  for (let i = 0; i < 9; i++) {
    const px = 1 + Math.floor(random(i + 20) * 14), py = 1 + Math.floor(random(i + 40) * 14)
    rect(g, tile === 'forest' ? forest[(patch + 2 + i) % 5] : grassSpeck[i % 5], px, py, i % 4 === 0 ? 2 : 1, 1)
    if (i % 4 === 0 && random(i + 52) > .45) rect(g, tile === 'forest' ? '#64894e' : '#86a45f', px + 1, py - 1, 1, 1)
  }
  if (tile === 'forest' || tile === 'grass') {
    const clump = Math.sin(x * .48 + y * .24) + Math.cos(y * .42 - x * .11)
    for (let i = 0; i < (clump > .28 ? 6 : 2); i++) {
      const px = 2 + Math.floor(random(70 + i) * 12), py = 3 + Math.floor(random(85 + i) * 11)
      rect(g, tile === 'forest' ? '#54794d' : '#779d55', px, py, 3, 1)
      rect(g, tile === 'forest' ? '#809b54' : '#b6c777', px + 1, py - 2, 1, 2)
      rect(g, palettes[Math.min(patch + 1, 4)], px + 2, py - 1, 1, 1)
    }
    if (tile === 'forest' && random(64) > .89) for (const [i, j] of [[3, 11], [8, 14]]) {
      rect(g, '#ab9f73', i, j - 1, 1, 3)
      rect(g, '#aa7059', i - 1, j - 2, 4, 2)
      rect(g, '#d6aa7b', i, j - 2, 2, 1)
    }
    if (tile === 'grass' && clump > 1.1 && random(91) > .54) {
      for (const [i, j] of [[4, 6], [9, 12], [12, 5]]) {
        rect(g, '#6c985b', i, j, 1, 3)
        rect(g, random(84) > .47 ? '#f4dd8d' : '#e7bcca', i - 1, j - 2, 3, 2)
        rect(g, '#fff3c5', i, j - 3, 1, 1)
      }
    }
  }
}
function feather(g: Brush, color: string, side: number, depth: number, x: number, y: number, seed: number) {
  for (let i = 0; i < 16; i += 2) {
    const horizontal = side % 2 === 0
    const along = (horizontal ? x : y) * 16 + i
    const phase = noise(Math.floor(along / 4), horizontal ? y * 7 : x * 7, seed)
    const width = depth + (phase > .7 ? 1 : phase < .22 && depth > 1 ? -1 : 0)
    if (side === 0) rect(g, color, i, 0, 2, width)
    if (side === 1) rect(g, color, 16 - width, i, width, 2)
    if (side === 2) rect(g, color, i, 16 - width, 2, width)
    if (side === 3) rect(g, color, 0, i, width, 2)
  }
}
function edge(g: Brush, color: string, direction: number, thickness: number, offset = 0) {
  const x = direction === 1 ? 16 - thickness - offset : direction === 3 ? offset : 0
  const y = direction === 2 ? 16 - thickness - offset : direction === 0 ? offset : 0
  rect(g, color, x, y, direction % 2 ? thickness : 16, direction % 2 ? 16 : thickness)
}
