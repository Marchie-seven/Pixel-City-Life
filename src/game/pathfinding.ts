import type { GameState, Point } from '../types/game'
import { buildingAt, getTile, inBounds, isBlocked, MAP_SIZE, type World } from './world'

const neighbors = [[0, -1], [-1, 0], [1, 0], [0, 1]]
const center = (index: number): Point => ({ x: index % MAP_SIZE + .5, y: Math.floor(index / MAP_SIZE) + .5 })
type Node = { cell: number; cost: number; estimate: number }

class Frontier {
  private nodes: Node[] = []
  push(node: Node) {
    const nodes = this.nodes
    let index = nodes.length
    while (index > 0) {
      const parent = (index - 1) >> 1
      if (nodes[parent].estimate <= node.estimate) break
      nodes[index] = nodes[parent]
      index = parent
    }
    nodes[index] = node
  }
  pop() {
    const nodes = this.nodes, first = nodes[0], last = nodes.pop()
    if (!last || nodes.length === 0) return first
    let index = 0
    while (index * 2 + 1 < nodes.length) {
      let child = index * 2 + 1
      if (child + 1 < nodes.length && nodes[child + 1].estimate < nodes[child].estimate) child++
      if (last.estimate <= nodes[child].estimate) break
      nodes[index] = nodes[child]
      index = child
    }
    nodes[index] = last
    return first
  }
}

export class Navigation {
  private cache = new Map<string, Point[]>()
  private costs = new Uint16Array(MAP_SIZE ** 2)
  private parents = new Int16Array(MAP_SIZE ** 2)
  private visited = new Uint32Array(MAP_SIZE ** 2)
  private search = 0
  constructor(private world: World, private state: GameState) {}
  get searches() { return this.search }
  invalidate() { this.cache.clear() }
  route(start: Point, end: Point, approach = 0): Point[] {
    const sx = Math.floor(start.x), sy = Math.floor(start.y), ex = Math.floor(end.x), ey = Math.floor(end.y)
    if (!inBounds(sx, sy) || !inBounds(ex, ey)) return []
    const source = sy * MAP_SIZE + sx, target = ey * MAP_SIZE + ex
    const id = [source, target, approach].join('/')
    const cached = this.cache.get(id)
    if (cached !== undefined) return cached
    const { costs, parents, visited, world, state } = this
    const run = ++this.search
    const frontier = new Frontier()
    const distance = (x: number, y: number) => Math.abs(x - ex) + Math.abs(y - ey)
    const blockedTarget = isBlocked(world, state, ex, ey)
    const radius = blockedTarget ? approach : 0
    if (blockedTarget && !radius) return []
    frontier.push({ cell: source, cost: 0, estimate: Math.max(0, distance(sx, sy) - radius) })
    visited[source] = run
    costs[source] = 0
    parents[source] = -1
    const path: Point[] = []
    for (let node = frontier.pop(); node; node = frontier.pop()) {
      const { cell, cost } = node
      if (cost !== costs[cell]) continue
      const x = cell % MAP_SIZE, y = Math.floor(cell / MAP_SIZE)
      if (distance(x, y) <= radius) {
        for (let at = cell; at >= 0; at = parents[at]) path.push(center(at))
        path.reverse()
        break
      }
      for (const [dx, dy] of neighbors) {
        const nx = x + dx, ny = y + dy
        if (isBlocked(world, state, nx, ny)) continue
        const next = ny * MAP_SIZE + nx, tile = getTile(world, nx, ny)
        const built = buildingAt(state, nx, ny)
        const onRoad = tile === 'road' || tile === 'bridge' || built && state.content.buildings.some(def => def.id === built.kind && def.art === 'road')
        const score = cost + (onRoad ? 1 : 2)
        if (visited[next] === run && costs[next] <= score) continue
        visited[next] = run
        costs[next] = score
        parents[next] = cell
        frontier.push({ cell: next, cost: score, estimate: score + Math.max(0, distance(nx, ny) - radius) })
      }
    }
    if (this.cache.size >= 80) this.cache.delete(this.cache.keys().next().value!)
    this.cache.set(id, path)
    return path
  }
}

