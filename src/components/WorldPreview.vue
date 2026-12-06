<script setup lang="ts">
import { computed, ref, watchEffect } from 'vue'
import { t } from '../i18n'
import { GENERATOR_VERSION, villagePoint, worldFor, type WorldType } from '../game/generation'
import { drawDistricts } from '../game/art/districtMap'
import { chartTerrain, drawStructures, glyph } from '../game/art/cartography'
import { START } from '../game/world'
import { createState } from '../game/engine'
const props = defineProps<{ seed: string; type: WorldType }>()
const canvas = ref<HTMLCanvasElement>()
const world = computed(() => worldFor(props.seed, GENERATOR_VERSION, props.type))
watchEffect(() => {
  const g = canvas.value?.getContext('2d')
  if (!g) return
  g.drawImage(chartTerrain(world.value), 0, 0)
  const state = createState(undefined, props.seed, undefined, GENERATOR_VERSION, props.type)
  drawStructures(g, state)
  drawDistricts(g, state, world.value, { x: 0, y: 0, width: 128, height: 128 })
  const point = villagePoint(props.seed, GENERATOR_VERSION, START)
  glyph(g, Math.floor(point.x * 4), Math.floor(point.y * 4), '#fff0b4', 5)
})
</script>
<template><canvas ref="canvas" class="world-preview" width="512" height="512" role="img" :aria-label="t('living.preview')"></canvas></template>

