import type Phaser from 'phaser'
import type { Valley } from '../engine'
import { shipmentLocation } from '../systems/transport'
import { TILE_SIZE } from '../world'

export function drawCarts(g: Phaser.GameObjects.Graphics, valley: Valley, view: Phaser.Geom.Rectangle) {
  g.clear()
  for (const shipment of valley.state.logistics.shipments) {
    const point = shipmentLocation(shipment, valley.state)
    if (!point) continue
    const x = Math.round(point.x * TILE_SIZE), y = Math.round(point.y * TILE_SIZE)
    if (x < view.left - 12 || x > view.right + 12 || y < view.top - 12 || y > view.bottom + 12) continue
    const front = point.direction < 0 ? -1 : 1
    g.fillStyle(0x344832, .42).fillRect(x - 8, y + 1, 16, 4)
    g.fillStyle(0x352d29).fillRect(x - 7, y - 5, 13, 7).fillRect(x - 6, y + 1, 3, 3).fillRect(x + 3, y + 1, 3, 3)
    g.fillStyle(shipment.phase === 'supply' ? 0x92aa84 : 0xd7ad6b).fillRect(x - 6, y - 7, 11, 6)
    g.fillStyle(0x926241).fillRect(x - 6, y - 1, 11, 2)
    g.fillStyle(0xf4edbd).fillRect(x + front * 5 - 1, y - 3, 3, 2)
    g.fillStyle(0x4a6055).fillRect(x + front * 6 - 1, y - 8, 4, 5)
  }
}
