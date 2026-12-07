import { key, MAP_SIZE, noise, treeProp, type World } from './world'
import type { Bounds } from './systems/zones'

export function thinCanopy(world: World, village: Bounds) {
  const withinVillage = (x: number, y: number) => x >= village.x && x < village.x + village.width && y >= village.y && y < village.y + village.height
  const offset = Math.floor(noise(2, 4, world.seed + 314) * 3)
  for (let y = -offset; y < MAP_SIZE; y += 3) for (let x = -offset; x < MAP_SIZE; x += 3) {
    const trees = []
    for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) {
      const tree = world.props.get(key(x + dx, y + dy))
      if (tree && treeProp(tree.kind) && !withinVillage(tree.x, tree.y)) trees.push(tree)
    }
    if (trees.length <= 5) continue
    trees.sort((a, b) => noise(a.x, a.y, world.seed + 183) - noise(b.x, b.y, world.seed + 183))
    for (const { x: tx, y: ty } of trees.slice(5)) world.props.delete(key(tx, ty))
  }
}
