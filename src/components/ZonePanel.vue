<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import type { Valley } from '../game/engine'
import type { Point } from '../types/game'
import { msg } from '../types/localization'
import { locale, t } from '../i18n'
import { chartTerrain, drawStructures, glyph, SCALE } from '../game/art/cartography'
import { drawDistricts, zoneName } from '../game/art/districtMap'
import { boundsBetween, editZone, mergeZones, zoneColors, zoneKinds, type ZoneKind } from '../game/systems/zones'
import { MAP_SIZE } from '../game/world'

const props = defineProps<{ valley: Valley }>()
const emit = defineEmits<{ change: [coverageChanged: boolean]; failure: [value: { ok: boolean; text: ReturnType<typeof msg> }] }>()
const size = MAP_SIZE * SCALE
const viewport = { x: 0, y: 0, width: MAP_SIZE, height: MAP_SIZE }
const canvas = ref<HTMLCanvasElement>()
const revision = ref(0)
const kind = ref<ZoneKind>('agriculture')
const selectedId = ref<number>()
const mergeId = ref<number>()
const name = ref('')
const dragStart = ref<Point>(), dragEnd = ref<Point>()
const overlay = ref(props.valley.state.zoneOverlay)
const natural = ref(true)
const zones = computed(() => { void revision.value; return props.valley.state.zones })
const selected = computed(() => zones.value.find(zone => zone.id === selectedId.value))
const matches = computed(() => zones.value.filter(zone => zone.id !== selectedId.value && zone.kind === selected.value?.kind))
const draft = computed(() => dragStart.value && dragEnd.value ? boundsBetween(dragStart.value, dragEnd.value) : undefined)
let pointer: number | undefined
function draw() {
  const g = canvas.value?.getContext('2d')
  if (!g) return
  const { state, world } = props.valley
  g.drawImage(chartTerrain(world), 0, 0)
  drawStructures(g, state)
  drawDistricts(g, state, world, viewport, natural.value, selectedId.value)
  const area = draft.value
  if (area) {
    const color = zoneColors[selected.value?.kind ?? kind.value]
    g.fillStyle = color + '55'; g.strokeStyle = color
    g.fillRect(area.x * SCALE, area.y * SCALE, area.width * SCALE, area.height * SCALE)
    g.strokeRect(area.x * SCALE + .5, area.y * SCALE + .5, area.width * SCALE - 1, area.height * SCALE - 1)
  }
  glyph(g, Math.floor(state.player.x * SCALE), Math.floor(state.player.y * SCALE), '#fff0b4', 4)
}
function at(event: PointerEvent): Point {
  const box = canvas.value!.getBoundingClientRect()
  const cell = (value: number, origin: number, span: number) => Math.min(MAP_SIZE - 1, Math.max(0, Math.floor((value - origin) * MAP_SIZE / span)))
  return { x: cell(event.clientX, box.left, box.width), y: cell(event.clientY, box.top, box.height) }
}
function down(event: PointerEvent) {
  if (event.button !== 0 || pointer !== undefined) return
  pointer = event.pointerId; canvas.value?.setPointerCapture(pointer)
  dragStart.value = dragEnd.value = at(event)
}
function move(event: PointerEvent) { if (pointer === event.pointerId) dragEnd.value = at(event) }
function up(event: PointerEvent) { if (pointer === event.pointerId) { dragEnd.value = at(event); pointer = undefined } }
function cancel() { pointer = undefined; dragStart.value = dragEnd.value = undefined }
function change(coverageChanged = true) { revision.value++; emit('change', coverageChanged) }
function select(id?: number) {
  selectedId.value = id
  name.value = props.valley.state.zones.find(zone => zone.id === id)?.name ?? ''
  mergeId.value = undefined
}
function apply(action: 'new' | 'add' | 'erase') {
  if (!draft.value) return
  const zone = editZone(props.valley.state, kind.value, draft.value, action === 'new' ? undefined : selectedId.value, action === 'erase')
  if (!zone) { emit('failure', { ok: false, text: msg('district.editInvalid') }); return }
  select(zone.bounds.length ? zone.id : undefined)
  cancel()
  change()
}
function merge() {
  if (selectedId.value && mergeId.value && mergeZones(props.valley.state, selectedId.value, mergeId.value)) {
    mergeId.value = undefined; change()
  } else emit('failure', { ok: false, text: msg('district.editInvalid') })
}
function rename() {
  if (!selected.value) return
  const value = name.value.trim()
  const state = props.valley.state
  state.zones = state.zones.map(zone => zone.id === selectedId.value ? { ...zone, name: value } : zone)
  change(false)
}
function remove() {
  props.valley.state.zones = zones.value.filter(zone => zone.id !== selectedId.value)
  select(); change()
}
function toggle(event: Event) {
  overlay.value = (event.target as HTMLInputElement).checked
  props.valley.state.zoneOverlay = overlay.value
  change(false)
}
onMounted(draw)
watch([revision, kind, selectedId, draft, overlay, natural, locale], draw, { flush: 'post' })
</script>

<template>
  <p class="district-help">{{ t('district.zoneHelp') }}</p>
  <div class="district-layout">
    <div class="district-chart">
      <canvas ref="canvas" :aria-label="t('district.map')" :width="size" :height="size" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="cancel" />
      <div class="button-row">
        <label><input v-model="natural" type="checkbox" /> {{ t('district.naturalLayer') }}</label>
        <label><input :checked="overlay" type="checkbox" @change="toggle" /> {{ t('district.plannedLayer') }}</label>
      </div>
    </div>
    <div class="district-controls">
      <div class="district-swatches">
        <button v-for="entry in zoneKinds" :key="entry" type="button" :aria-pressed="kind === entry" class="button" :class="{ primary: kind === entry }" @click="kind = entry">
          <i :style="{ background: zoneColors[entry] }"></i>{{ t('district.kind.' + entry) }}
        </button>
      </div>
      <button class="button primary" :disabled="!draft" @click="apply('new')">{{ t('district.create') }}<small v-if="draft"> · {{ t('district.size', { count: draft.width * draft.height }) }}</small></button>
      <label class="district-field">{{ t('district.select') }}
        <select :value="selectedId ?? ''" @change="select(Number(($event.target as HTMLSelectElement).value) || undefined)">
          <option value="">—</option><option v-for="zone in zones" :key="zone.id" :value="zone.id">{{ zoneName(zone) }}</option>
        </select>
      </label>
      <template v-if="selected">
        <label class="district-field">{{ t('district.name') }}<input v-model="name" maxlength="42" :placeholder="zoneName(selected)" @keydown.enter.prevent="rename" /></label>
        <div class="button-row">
          <button class="button" @click="rename">{{ t('district.rename') }}</button>
          <button class="button" :disabled="!draft" @click="apply('add')">{{ t('district.expand') }}</button>
          <button class="button" :disabled="!draft" @click="apply('erase')">{{ t('district.shrink') }}</button>
        </div>
        <label v-if="matches.length" class="district-field">{{ t('district.chooseMerge') }}
          <select v-model="mergeId"><option :value="undefined">—</option><option v-for="zone in matches" :key="zone.id" :value="zone.id">{{ zoneName(zone) }}</option></select>
        </label>
        <div class="button-row">
          <button class="button" :disabled="!mergeId" @click="merge">{{ t('district.merge') }}</button>
          <button class="button" @click="remove">{{ t('district.remove') }}</button>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.district-help { margin-top: 0; }
.district-layout { display: grid; grid-template-columns: minmax(0, 1.16fr) minmax(14rem, .84fr); gap: 1rem; }
.district-chart canvas { display: block; width: 100%; aspect-ratio: 1; background: #263d38; border: 2px solid #807757; image-rendering: pixelated; touch-action: none; cursor: crosshair; }
.district-chart label { display: flex; align-items: center; gap: .35rem; font-size: .85em; }
.district-chart .button-row { margin-top: .5rem; }
.modal-scroll .district-chart input[type=checkbox] { width: 14px; height: 14px; min-height: 0; margin: 0; padding: 0; accent-color: #6b8252; }
.district-controls, .district-field { display: grid; align-content: start; gap: .53rem; }
.district-swatches { display: grid; grid-template-columns: 1fr 1fr; gap: .32rem; }
.district-swatches .button { justify-content: flex-start; white-space: normal; }
.district-swatches i { flex: 0 0 .65rem; height: .65rem; border: 1px solid currentColor; }
.district-field input, .district-field select { width: 100%; min-width: 0; }
@media(max-width: 650px) { .district-layout { grid-template-columns: 1fr; } }
</style>
