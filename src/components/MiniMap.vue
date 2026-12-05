<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { getTile, MAP_SIZE, noise, region } from '../game/world'
import type { Valley } from '../game/engine'
import { minimapColors } from '../game/art/terrain'
import { t } from '../i18n'
import type { QuestMarker } from '../game/systems/questGuide'
const props = defineProps<{ valley: Valley; tick: number; full?: boolean; markers?: QuestMarker[] }>()
const map = ref<HTMLCanvasElement>()
let cached = ''
let terrainKey = ''
let terrainMap: HTMLCanvasElement | undefined
let lastValley: Valley | undefined
function draw() {
  if (!map.value) return
  const g = map.value.getContext('2d')!
  const { world, state, revision } = props.valley
  const full = props.full ?? false
  const cols = full ? MAP_SIZE : 57
  const rows = full ? MAP_SIZE : 32
  const sx = full ? 0 : Math.max(0, Math.min(MAP_SIZE - cols, Math.round(state.player.x) - Math.floor(cols / 2)))
  const sy = full ? 0 : Math.max(0, Math.min(MAP_SIZE - rows, Math.round(state.player.y) - Math.floor(rows / 2)))
  const width = cols * (full ? 2 : 3), height = rows * (full ? 2 : 3)
  const marker = (full ? 2 : 3)
  const markX = Math.floor((state.player.x - sx) * marker), markY = Math.floor((state.player.y - sy) * marker)
  const quests = (props.markers ?? []).map(mark => ({ x: Math.round((mark.x - sx) * marker), y: Math.round((mark.y - sy) * marker) }))
  if (lastValley !== props.valley) { cached = ''; terrainKey = ''; lastValley = props.valley }
  const ground = [sx, sy, revision, full].join(',')
  const id = [ground, markX, markY, ...quests.flatMap(mark => [mark.x, mark.y])].join(',')
  if (cached === id) return
  cached = id
  if (map.value.width !== width) map.value.width = width
  if (map.value.height !== height) map.value.height = height
  terrainMap ??= document.createElement('canvas')
  if (terrainKey !== ground) {
    terrainKey = ground
    terrainMap.width = width
    terrainMap.height = height
    const bg = terrainMap.getContext('2d')!
    const discovered = new Set(state.discovered)
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const wx = x + sx, wy = y + sy
      const tile = getTile(world, wx, wy)
      bg.fillStyle = minimapColors[tile]
      bg.fillRect(x * marker, y * marker, marker, marker)
      if (!full && tile === 'forest' && noise(wx, wy, world.seed) > .43) {
        bg.fillStyle = '#3e6144'
        bg.fillRect(x * marker, y * marker, marker - 1, marker - 1)
      }
      if (full && !discovered.has(region(wx, wy))) {
        bg.fillStyle = '#223c35ad'
        bg.fillRect(x * marker, y * marker, marker, marker)
      }
    }
    for (const building of state.buildings) {
      const definition = state.content.buildings.find(def => def.id === building.kind)
      if (!definition || (full && !discovered.has(region(building.x, building.y)))) continue
      bg.fillStyle = definition.art === 'road' ? '#d6bb85' : '#e1b286'
      bg.fillRect((building.x - sx) * marker, (building.y - sy) * marker, definition.width * marker, definition.height * marker)
    }
  }
  g.drawImage(terrainMap, 0, 0)
  g.fillStyle = '#283c34'
  g.fillRect(markX - 4, markY - 4, 9, 9)
  g.fillStyle = '#ffe2a0'
  g.fillRect(markX - 3, markY - 3, 7, 7)
  g.fillStyle = '#f9f4d4'
  g.fillRect(markX - 1, markY - 1, 3, 3)
  for (const { x, y } of quests) {
    if (x < 0 || x >= width || y < 0 || y >= height) continue
    g.fillStyle = '#503c31'
    g.fillRect(x - 4, y - 2, 9, 5)
    g.fillRect(x - 2, y - 4, 5, 9)
    g.fillStyle = '#edb86e'
    g.fillRect(x - 3, y - 1, 7, 3)
    g.fillRect(x - 1, y - 3, 3, 7)
    g.fillStyle = '#fff4d1'
    g.fillRect(x, y, 1, 1)
  }
}
onMounted(draw)
watch(() => [props.valley, props.tick, props.full, props.markers], draw)
</script>
<template><canvas ref="map" class="minimap-canvas" role="img" :aria-label="t('hud.minimap')"></canvas></template>
