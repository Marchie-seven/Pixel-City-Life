import type Phaser from 'phaser'
import type { Point } from '../../types/game'
import type { QuestBadges, QuestMarker } from '../systems/questGuide'
import { TILE_SIZE } from '../world'

export function drawQuestMarks(graphics: Phaser.GameObjects.Graphics, markers: QuestMarker[], badges: QuestBadges, actors: Record<string, Point>, view: Phaser.Geom.Rectangle, time: number) {
  graphics.clear()
  const visible = (x: number, y: number) => x >= view.x - 12 && x <= view.right + 12 && y >= view.y - 24 && y <= view.bottom + 12
  for (const [id, badge] of Object.entries(badges)) {
    const actor = actors[id]
    if (!actor) continue
    const x = Math.round(actor.x * TILE_SIZE), y = Math.round(actor.y * TILE_SIZE - 35)
    if (!visible(x, y)) continue
    graphics.fillStyle(0x324337).fillRect(x - 5, y - 1, 10, 9).fillRect(x - 4, y - 2, 8, 11).fillRect(x - 1, y + 9, 2, 2)
    graphics.fillStyle(badge === 'submit' ? 0xbbdfab : 0xf5d679).fillRect(x - 4, y, 8, 7).fillRect(x - 3, y - 1, 6, 9)
    graphics.fillStyle(0x423b31)
    if (badge === 'offer') graphics.fillRect(x - 1, y, 2, 4).fillRect(x - 1, y + 5, 2, 2)
    else graphics.fillRect(x - 2, y, 4, 1).fillRect(x + 1, y + 1, 2, 2).fillRect(x, y + 3, 2, 1).fillRect(x - 1, y + 4, 2, 1).fillRect(x - 1, y + 6, 2, 1)
  }
  for (const marker of markers) {
    const point = marker.kind === 'npc' && marker.id ? actors[marker.id] ?? marker : marker
    const x = Math.round(point.x * TILE_SIZE)
    const elevation = marker.kind === 'npc' ? 50 : marker.kind === 'building' ? 46 : 13
    const y = Math.round(point.y * TILE_SIZE - elevation + Math.sin(time / 260) * 1.5)
    if (!visible(x, y)) continue
    graphics.fillStyle(0x3d523a, .32).fillRect(x - 5, Math.round(point.y * TILE_SIZE + 2), 10, 3)
    graphics.fillStyle(0x243c36).fillRect(x - 5, y - 3, 11, 7).fillRect(x - 3, y - 5, 7, 11).fillRect(x - 1, y - 6, 3, 13)
    graphics.fillStyle(0xf9da91).fillRect(x - 4, y - 2, 9, 5).fillRect(x - 2, y - 4, 5, 9).fillRect(x, y - 5, 1, 11)
    graphics.fillStyle(0xfff5cc).fillRect(x - 2, y - 2, 3, 2)
  }
}
