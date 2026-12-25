import type Phaser from 'phaser'
import type { Valley } from '../engine'
import { debugRules } from '../systems/debugRules'
import { isBlocked, WORLD_SIZE as MAP_SIZE, TILE_SIZE } from '../world'

export function drawDebugOverlay(g: Phaser.GameObjects.Graphics, valley: Valley, view: Phaser.Geom.Rectangle) {
  g.clear()
  const rules = debugRules(valley.state)
  if (!rules) return
  const left = Math.max(0, Math.floor(view.left / TILE_SIZE))
  const right = Math.min(MAP_SIZE - 1, Math.ceil(view.right / TILE_SIZE))
  const top = Math.max(0, Math.floor(view.top / TILE_SIZE))
  const bottom = Math.min(MAP_SIZE - 1, Math.ceil(view.bottom / TILE_SIZE))
  if (rules.collision) {
    g.fillStyle(0xe66968, .32).lineStyle(1, 0xffb47c, .52)
    for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) {
      if (!isBlocked(valley.world, valley.state, x, y)) continue
      g.fillRect(x * TILE_SIZE, y * TILE_SIZE, TILE_SIZE, TILE_SIZE)
      g.strokeRect(x * TILE_SIZE, y * TILE_SIZE, TILE_SIZE, TILE_SIZE)
    }
  }
  if (!rules.paths) return
  for (const actor of Object.values(valley.actors)) {
    if (actor.step >= actor.path.length || actor.x < left - 2 || actor.x > right + 2 || actor.y < top - 2 || actor.y > bottom + 2) continue
    g.lineStyle(1, actor.tool ? 0xffc56d : 0x8ee9e2, .87)
    g.beginPath().moveTo(actor.x * TILE_SIZE, actor.y * TILE_SIZE)
    for (const p of actor.path.slice(actor.step, actor.step + 50)) g.lineTo(p.x * TILE_SIZE, p.y * TILE_SIZE)
    g.strokePath()
  }
}
