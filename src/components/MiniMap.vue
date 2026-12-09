<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { drawDistricts } from '../game/art/districtMap'
import { mineralColors } from '../data/minerals'
import { MAP_SIZE, propAt } from '../game/world'
import type { Valley } from '../game/engine'
import { chartTerrain, drawStructures, glyph, mapInk, SCALE } from '../game/art/cartography'
import { locale, t } from '../i18n'
import type { QuestMarker } from '../game/systems/questGuide'
const props = defineProps<{ valley: Valley; tick: number; markers?: QuestMarker[] }>()
const map = ref<HTMLCanvasElement>()
const cols = 57, rows = 32
function draw() {
  const g = map.value?.getContext('2d')
  if (!g) return
  const { world, state, actors, route } = props.valley
  const sx = Math.max(0, Math.min(MAP_SIZE - cols, Math.floor(state.player.x) - Math.floor(cols / 2)))
  const sy = Math.max(0, Math.min(MAP_SIZE - rows, Math.floor(state.player.y) - Math.floor(rows / 2)))
  const px = (x: number) => Math.floor((x - sx) * SCALE), py = (y: number) => Math.floor((y - sy) * SCALE)
  g.drawImage(chartTerrain(world), sx * SCALE, sy * SCALE, cols * SCALE, rows * SCALE, 0, 0, cols * SCALE, rows * SCALE)
  const bound = (x: number, y: number) => x >= sx && x < sx + cols && y >= sy && y < sy + rows
  for (const prop of world.props.values()) {
    if ((prop.kind !== 'rock' && prop.kind !== 'berry') || !bound(prop.x, prop.y) || !propAt(world, state, prop.x, prop.y)) continue
    g.fillStyle = prop.mineral ? mineralColors[prop.mineral] : prop.kind === 'rock' ? '#aab4b1' : '#ddb2c0'; g.fillRect(px(prop.x) + 1, py(prop.y) + 1, 2, 2)
  }
  drawStructures(g, state, sx, sy)
  drawDistricts(g, state, world, { x: sx, y: sy, width: cols, height: rows })
  g.fillStyle = mapInk.route
  for (const point of route) g.fillRect(px(point.x), py(point.y), 2, 2)
  const occupied = new Set<number>()
  for (const { id } of state.content.npcs) {
    const actor = actors[id]
    if (!bound(actor.x, actor.y)) continue
    const x = px(actor.x), y = py(actor.y), pixel = (x >> 1) + cols * SCALE * (y >> 1)
    if (!occupied.has(pixel)) { occupied.add(pixel); glyph(g, x, y, mapInk.npcs, 2) }
  }
  for (const pin of state.pins) glyph(g, px(pin.x + .5), py(pin.y + .5), mapInk.pins, 2)
  for (const mark of props.markers ?? []) {
    const x = px(mark.x), y = py(mark.y)
    glyph(g, x, y, mapInk.quests, 4)
    g.fillStyle = '#fff4d1'; g.fillRect(x, y, 1, 1)
  }
  const { player } = state, x = px(player.x), y = py(player.y)
  glyph(g, x, y, '#fff0b4', 3)
  const dx = Number(player.direction === 'right') - Number(player.direction === 'left')
  const dy = Number(player.direction === 'down') - Number(player.direction === 'up')
  g.fillStyle = '#fff0b4'; g.fillRect(x + dx * 5 - 1, y + dy * 5 - 1, 3, 3)
}
onMounted(draw)
watch(() => [props.valley, props.tick, props.markers, locale.value], draw)
</script>
<template><canvas ref="map" class="minimap-canvas" :width="cols * SCALE" :height="rows * SCALE" role="img" :aria-label="t('hud.minimap')"></canvas></template>
