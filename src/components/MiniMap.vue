<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { getTile, MAP_SIZE, noise, region } from '../game/world'
import type { Valley } from '../game/engine'
import { minimapColors } from '../game/art/terrain'
import { t } from '../i18n'
const props = defineProps<{ valley: Valley; tick: number; full?: boolean }>()
const map = ref<HTMLCanvasElement>()
let cached = ''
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
  const id = [sx, sy, markX, markY, revision, full, state.day].join(',')
  if (cached === id) return
  cached = id
  map.value.width = width
  map.value.height = height
  const discovered = new Set(state.discovered)
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const wx = x + sx, wy = y + sy
    const tile = getTile(world, wx, wy)
    const salt = noise(wx, wy, world.seed)
    g.fillStyle = minimapColors[tile]
    g.fillRect(x * marker, y * marker, marker, marker)
    if (!full && tile === 'forest' && salt > .43) {
      g.fillStyle = '#3e6144'
      g.fillRect(x * marker, y * marker, marker - 1, marker - 1)
    }
    if (full && !discovered.has(region(wx, wy))) {
      g.fillStyle = '#223c35ad'
      g.fillRect(x * marker, y * marker, marker, marker)
    }
  }
  for (const building of state.buildings) {
    const definition = state.content.buildings.find(def => def.id === building.kind)
    if (!definition || (full && !discovered.has(region(building.x, building.y)))) continue
    g.fillStyle = definition.art === 'road' ? '#d6bb85' : '#e1b286'
    g.fillRect((building.x - sx) * marker, (building.y - sy) * marker, definition.width * marker, definition.height * marker)
  }
  g.fillStyle = '#283c34'
  g.fillRect(markX - 4, markY - 4, 9, 9)
  g.fillStyle = '#ffe2a0'
  g.fillRect(markX - 3, markY - 3, 7, 7)
  g.fillStyle = '#f9f4d4'
  g.fillRect(markX - 1, markY - 1, 3, 3)
}
onMounted(draw)
watch(() => [props.valley, props.tick, props.full], draw)
</script>
<template><canvas ref="map" class="minimap-canvas" role="img" :aria-label="t('hud.minimap')"></canvas></template>

