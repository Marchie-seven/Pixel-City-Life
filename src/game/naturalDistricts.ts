import type { Point } from '../types/game'
import { getTile, MAP_SIZE, type World } from './world'
import type { Bounds, NaturalDistrict } from './systems/zones'

const directions = [[0, -1], [-1, 0], [1, 0], [0, 1]]
const adjacent = (side:number,index: number, visit: (cell: number) => void) => {
  const x = index % side, y = Math.floor(index / side)
  for (const [dx, dy] of directions) if (x+dx>=0&&y+dy>=0&&x+dx<side&&y+dy<side) visit(index + dx + dy * side)
}

function districtsOf(mask: Uint8Array, kind: NaturalDistrict['kind'], mineral?: string, deposits?: Set<number>) {
  const side=Math.sqrt(mask.length)
  const result: Omit<NaturalDistrict, 'id'>[] = []
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start]) continue
    const cells = [start]
    mask[start] = 0
    for (const cell of cells) adjacent(side,cell, next => {
      if (!mask[next]) return
      mask[next] = 0
      cells.push(next)
    })
    const nodes = deposits ? cells.filter(cell => deposits.has(cell)) : cells
    if (nodes.length < (kind === 'forestry' ? 28 : mineral ? 1 : 4)) continue
    cells.sort((a, b) => a - b)
    const shape: Bounds[] = []
    let left = side, top = side, right = 0, bottom = 0
    for (const cell of cells) {
      const x = cell % side, y = Math.floor(cell / side)
      const run = shape.at(-1)
      if (run?.y === y && run.x + run.width === x) run.width++
      else shape.push({ x, y, width: 1, height: 1 })
      left = Math.min(left, x); top = Math.min(top, y)
      right = Math.max(right, x); bottom = Math.max(bottom, y)
    }
    const mid = { x: (left + right) / 2, y: (top + bottom) / 2 }
    let anchor: Point = { ...mid }
    let distance = Infinity
    for (const cell of nodes) {
      const x = cell % side, y = Math.floor(cell / side)
      const score = (x - mid.x) ** 2 + (y - mid.y) ** 2
      if (score < distance) { anchor = { x: x + .5, y: y + .5 }; distance = score }
    }
    result.push({ kind, mineral, shape, anchor, bounds: { x: left, y: top, width: right - left + 1, height: bottom - top + 1 } })
  }
  return result
}

export function surveyDistricts(world: World, grouped = false): NaturalDistrict[] {
  const side=world.size??MAP_SIZE
  const forest = Uint8Array.from(world.tiles, tile => Number(tile === 'forest'))
  for (let y = 1; y < side - 1; y++) for (let x = 1; x < side - 1; x++) {
    const cell = y * side + x
    if (world.tiles[cell] === 'road' && (world.tiles[cell - 1] === 'forest' && world.tiles[cell + 1] === 'forest'
      || world.tiles[cell - side] === 'forest' && world.tiles[cell + side] === 'forest')) forest[cell] = 1
  }
  const forests = districtsOf(forest, 'forestry')
  const deposits = new Map<string, Set<number>>()
  for (const prop of world.props.values()) if (prop.kind === 'rock') {
    if (!prop.mineral && directions.some(([dx, dy]) => world.props.get((prop.x + dx) + ',' + (prop.y + dy))?.mineral)) continue
    if (grouped && !prop.mineral) continue
    const type = grouped ? 'mixed' : prop.mineral ?? ''
    const cells = deposits.get(type) ?? new Set<number>()
    cells.add(prop.y * side + prop.x); deposits.set(type, cells)
  }
  const minerals = [...deposits].sort(([a], [b]) => a.localeCompare(b)).flatMap(([type, cells]) => {
    // Expand locally along land, then trace the connected ore-bearing ground.
    const mask = new Uint8Array(side * side)
    const queue = [...cells].map(cell => ({ cell, distance: 0 }))
    for (const { cell } of queue) mask[cell] = 1
    for (const { cell, distance } of queue) {
      if (distance >= (type ? 2 : 1)) continue
      adjacent(side,cell, next => {
        if (mask[next]) return
        const tile = getTile(world, next % side, Math.floor(next / side))
        if (tile === 'water' || tile === 'bridge') return
        mask[next] = 1
        queue.push({ cell: next, distance: distance + 1 })
      })
    }
    const districts = districtsOf(mask, 'mining', grouped ? undefined : type || undefined, cells)
    return grouped ? districts.map(d => ({ ...d, mineralTypes: [...new Set([...cells].flatMap(cell => {
      const x = cell % side, y = Math.floor(cell / side)
      const mineral = world.props.get(x + ',' + y)?.mineral
      return mineral && d.shape.some(r => y === r.y && x >= r.x && x < r.x + r.width) ? [mineral] : []
    }))].sort() })) : districts
  })
  return [...forests.map((district, i) => ({ ...district, id: i + 1 })), ...minerals.map((district, i) => ({ ...district, id: i + 1 }))]
}
