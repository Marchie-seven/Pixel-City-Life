<script setup lang="ts">
import {fishZone} from '../game/systems/fishing'
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { Expand, Hand, MousePointer2, Minus, Pencil, Plus, RotateCcw, Shrink } from 'lucide-vue-next'
import { initialViewport, mapCell, panMap, zoomMap, type MapViewport } from '../game/mapViewport'
import type { Valley } from '../game/engine'
import type { Point } from '../types/game'
import { msg } from '../types/localization'
import { locale, t } from '../i18n'
import { chartTerrain, drawStructures, glyph, SCALE } from '../game/art/cartography'
import { drawDistricts, zoneName } from '../game/art/districtMap'
import { boundsBetween, editZone, mergeZones, removeZone, updateZone, zoneAt, zoneColors, zoneKinds, type ZoneKind } from '../game/systems/zones'
import { MAP_SIZE } from '../game/world'

const props = defineProps<{ valley: Valley }>()
const emit = defineEmits<{ change: [coverageChanged: boolean]; failure: [value: { ok: boolean; text: ReturnType<typeof msg> }] }>()
const size = MAP_SIZE * SCALE
const view = ref(initialViewport())
const mode = ref<'draw' | 'pan' | 'select'>('draw')
const root = ref<HTMLElement>()
const expandButton = ref<HTMLButtonElement>()
const expanded = ref(false)
const canvas = ref<HTMLCanvasElement>()
const revision = ref(0)
const kind = ref<ZoneKind>('agriculture')
const selectedId = ref<number>()
const mergeId = ref<number>()
const name = ref('')
const editKind = ref<ZoneKind>('agriculture')
const dragStart = ref<Point>(), dragEnd = ref<Point>()
const overlay = ref(props.valley.state.zoneOverlay)
const natural = ref(true)
const zones = computed(() => { void revision.value; return props.valley.state.zones })
const selected = computed(() => zones.value.find(zone => zone.id === selectedId.value))
const matches = computed(() => zones.value.filter(zone => zone.id !== selectedId.value && zone.kind === selected.value?.kind))
const draft = computed(() => dragStart.value && dragEnd.value ? boundsBetween(dragStart.value, dragEnd.value) : undefined)
let nativeFullscreen = false
let gesture: { pointer: number; mode: 'draw' | 'pan' | 'select'; start: Point; view: MapViewport } | undefined
function draw() {
  const g = canvas.value?.getContext('2d')
  if (!g) return
  const { state, world } = props.valley
  const { origin, zoom } = view.value
  const visible = { ...origin, width: MAP_SIZE / zoom, height: MAP_SIZE / zoom }
  g.clearRect(0, 0, size, size)
  g.imageSmoothingEnabled = false
  g.save()
  g.scale(zoom, zoom)
  g.save()
  g.translate(-origin.x * SCALE, -origin.y * SCALE)
  g.drawImage(chartTerrain(world, state), 0, 0)
  drawStructures(g, state)
  g.restore()
  drawDistricts(g, state, world, visible, natural.value, selectedId.value, zoom)
  g.translate(-origin.x * SCALE, -origin.y * SCALE)
  const area = draft.value
  if (area) {
    const color = zoneColors[selected.value?.kind ?? kind.value]
    g.fillStyle = color + '55'; g.strokeStyle = color; g.lineWidth = 2 / zoom
    g.fillRect(area.x * SCALE, area.y * SCALE, area.width * SCALE, area.height * SCALE)
    g.strokeRect(area.x * SCALE + .5, area.y * SCALE + .5, area.width * SCALE - 1, area.height * SCALE - 1)
  }
  glyph(g, Math.floor(state.player.x * SCALE), Math.floor(state.player.y * SCALE), '#fff0b4', 4 / zoom)
  g.restore()
}
function relative(event: MouseEvent): Point {
  const box = canvas.value!.getBoundingClientRect()
  return { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height }
}
function down(event: PointerEvent) {
  if (gesture || (event.button !== 0 && event.button !== 1)) return
  event.preventDefault()
  const start = relative(event)
  gesture = { pointer: event.pointerId, mode: event.button === 1 ? 'pan' : mode.value, start, view: view.value }
  canvas.value?.setPointerCapture(event.pointerId)
  if (gesture.mode === 'draw') dragStart.value = dragEnd.value = mapCell(view.value, start)
}
function move(event: PointerEvent) {
  if (!gesture || gesture.pointer !== event.pointerId) return
  const next = relative(event)
  if (gesture.mode === 'pan') view.value = panMap(gesture.view, gesture.start, next)
  else if (gesture.mode === 'draw') dragEnd.value = mapCell(gesture.view, next)
}
function up(event: PointerEvent) {
  if (gesture?.pointer !== event.pointerId) return
  move(event)
  const point = mapCell(gesture.view, relative(event))
  const clicked = gesture.mode === 'select' || gesture.mode === 'draw' && dragStart.value?.x === point.x && dragStart.value.y === point.y
  if (clicked) {
    const zone = zoneAt(zones.value, point)
    if (gesture.mode === 'select' || zone && zone.id !== selectedId.value) { select(zone?.id); cancel() }
  }
  gesture = undefined
}
function cancel() { gesture = undefined; dragStart.value = dragEnd.value = undefined }
function cancelPointer(event: PointerEvent) {
  if (gesture?.pointer !== event.pointerId) return
  if (gesture.mode === 'draw') cancel()
  else gesture = undefined
}
function zoom(direction: number, pin = { x: .5, y: .5 }) {
  if (!gesture) view.value = zoomMap(view.value, direction, pin)
}
function wheel(event: WheelEvent) { if (event.deltaY) zoom(event.deltaY < 0 ? 1 : -1, relative(event)) }
function reset() { if (!gesture) view.value = initialViewport() }
async function toggleFullscreen() {
  if (!root.value) return
  if (expanded.value) {
    if (document.fullscreenElement === root.value) {
      await document.exitFullscreen().catch(() => {})
      expanded.value = document.fullscreenElement === root.value
    } else expanded.value = false
  } else {
    expanded.value = true
    if (root.value.requestFullscreen) await root.value.requestFullscreen().catch(() => {})
  }
  await nextTick()
  expandButton.value?.focus({ preventScroll: true })
}
function fullscreenChanged() {
  if (document.fullscreenElement === root.value) nativeFullscreen = true
  else if (nativeFullscreen) { nativeFullscreen = false; expanded.value = false }
}
function escapeFullscreen(event: KeyboardEvent) {
  if (!expanded.value || event.key !== 'Escape') return
  event.preventDefault()
  event.stopPropagation()
  if (!event.repeat) void toggleFullscreen()
}
function change(coverageChanged = true) { revision.value++; emit('change', coverageChanged) }
function select(id?: number) {
  selectedId.value = id
  const zone = props.valley.state.zones.find(zone => zone.id === id)
  name.value = zone?.name ?? ''
  editKind.value = zone?.kind ?? kind.value
  mergeId.value = undefined
}
function apply(action: 'new' | 'add' | 'erase') {
  if (!draft.value) return
  const zone = editZone(props.valley.state, kind.value, draft.value, action === 'new' ? undefined : selectedId.value, action === 'erase')
  if (!zone) {
    const fishing=(action==='new'?kind.value:selected.value?.kind)==='fishing'
    emit('failure',{ok:false,text:msg(fishing?'fish.invalid':'v041.zoneInvalid')})
    return
  }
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
  const changedKind = editKind.value !== selected.value.kind
  if (!updateZone(props.valley.state, selected.value.id, editKind.value, name.value)) {
    emit('failure', { ok: false, text: msg('v041.zoneInvalid') }); return
  }
  mergeId.value = undefined
  change(changedKind)
}
function remove() {
  if (selectedId.value !== undefined) removeZone(props.valley.state, selectedId.value)
  select(); change()
}
function toggle(event: Event) {
  overlay.value = (event.target as HTMLInputElement).checked
  props.valley.state.zoneOverlay = overlay.value
  change(false)
}
onMounted(() => {
  draw()
  document.addEventListener('fullscreenchange', fullscreenChanged)
  document.addEventListener('keydown', escapeFullscreen, true)
})
onUnmounted(() => {
  document.removeEventListener('fullscreenchange', fullscreenChanged)
  document.removeEventListener('keydown', escapeFullscreen, true)
})
watch([revision, kind, selectedId, draft, overlay, natural, locale, view], draw, { flush: 'post' })
</script>

<template>
  <div ref="root" class="district-workspace" :class="{ 'district-expanded': expanded }">
  <p class="district-help">{{ t('district.zoneHelp') }}</p>
  <div class="district-layout">
    <div class="district-chart">
      <div class="district-nav button-row">
        <button class="button" :class="{ primary: mode === 'draw' }" :aria-pressed="mode === 'draw'" type="button" @click="mode = 'draw'"><Pencil :size="15" />{{ t('district.drawMode') }}</button>
        <button class="button" :class="{ primary: mode === 'select' }" :aria-pressed="mode === 'select'" type="button" @click="mode = 'select'; cancel()"><MousePointer2 :size="15" />{{ t('v042.selectRegion') }}</button>
        <button class="button" :class="{ primary: mode === 'pan' }" :aria-pressed="mode === 'pan'" type="button" @click="mode = 'pan'"><Hand :size="15" />{{ t('district.panMode') }}</button>
        <button class="button" type="button" :aria-label="t('hud.zoomOut')" :disabled="view.zoom <= 1" @click="zoom(-1)"><Minus :size="15" /></button>
        <output class="district-zoom">{{ t('district.zoomReadout', { ratio: Math.round(view.zoom * 100) }) }}</output>
        <button class="button" type="button" :aria-label="t('hud.zoomIn')" :disabled="view.zoom >= 6" @click="zoom(1)"><Plus :size="15" /></button>
        <button class="button" type="button" :title="t('district.resetView')" :aria-label="t('district.resetView')" @click="reset"><RotateCcw :size="15" /></button>
        <button ref="expandButton" class="button" type="button" :title="t(expanded ? 'district.exitFullscreen' : 'district.fullscreen')" :aria-label="t(expanded ? 'district.exitFullscreen' : 'district.fullscreen')" @click="toggleFullscreen">
          <component :is="expanded ? Shrink : Expand" :size="15" />
        </button>
      </div>
      <canvas ref="canvas" role="img" :class="{ panning: mode === 'pan', selecting: mode === 'select' }" :aria-label="t('district.map')" :width="size" :height="size"
        @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="cancelPointer" @lostpointercapture="cancelPointer" @wheel.prevent="wheel" />
      <small class="district-nav-hint">{{ t('district.mapControls') }}</small>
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
      <p v-if="kind==='fishing'">{{t('fish.zoneHint')}}</p>
      <template v-if="selected">
        <p v-if="selected.kind==='fishing'">{{t('fish.zone',fishZone(valley.state,valley.world,selected))}}</p>
        <label class="district-field">{{ t('v041.zoneUse') }}<select v-model="editKind"><option v-for="entry in zoneKinds" :key="entry" :value="entry">{{ t('district.kind.' + entry) }}</option></select></label>
        <label class="district-field">{{ t('district.name') }}<input v-model="name" maxlength="42" :placeholder="zoneName(selected)" @keydown.enter.prevent="rename" /></label>
        <div class="button-row">
          <button class="button" @click="rename">{{ t('v041.zoneSave') }}</button>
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
  </div>
</template>

<style scoped>
.district-help { margin-top: 0; }
.district-nav { margin: 0 0 .55rem; flex-wrap: wrap; gap: .3rem; }
.district-nav .button { min-width: 2rem; }
.district-zoom { min-width: 3em; text-align: center; font-variant-numeric: tabular-nums; font-weight: 700; }
.district-nav-hint { display: block; margin-top: .45rem; color: #576952; }
.district-expanded { overflow: auto; background: #fcf6e6; color: #2d4435; }
.district-expanded:fullscreen { padding: clamp(.65rem, 2vw, 1.5rem); }
:global(.modal-panel:has(.district-expanded:not(:fullscreen))) { width: 100%; max-height: calc(100dvh - 1rem); }
:global(.modal-panel:has(.district-expanded:not(:fullscreen)) .modal-scroll) { min-height: min(80dvh, 720px); }
.district-expanded .district-layout { grid-template-columns: minmax(0, 1fr) minmax(14rem, 20rem); max-width: 1280px; margin-inline: auto; }
.district-expanded .district-chart { min-width: 0; }
.district-layout { display: grid; grid-template-columns: minmax(0, 1.16fr) minmax(14rem, .84fr); gap: 1rem; }
.district-chart canvas { display: block; width: 100%; aspect-ratio: 1; background: #263d38; outline: 2px solid #807757; outline-offset: -2px; image-rendering: pixelated; touch-action: none; cursor: crosshair; }
.district-chart canvas.selecting { cursor: pointer; }
.district-chart canvas.panning { cursor: grab; }
.district-chart canvas.panning:active { cursor: grabbing; }
.district-expanded .district-chart canvas { width: min(100%, 72dvh); margin-inline: auto; }
.district-chart label { display: flex; align-items: center; gap: .35rem; font-size: .85em; }
.district-chart .button-row { margin-top: .5rem; }
.modal-scroll .district-chart input[type=checkbox] { width: 14px; height: 14px; min-height: 0; margin: 0; padding: 0; accent-color: #6b8252; }
.district-controls, .district-field { display: grid; align-content: start; gap: .53rem; }
.district-swatches { display: grid; grid-template-columns: 1fr 1fr; gap: .32rem; }
.district-swatches .button { justify-content: flex-start; white-space: normal; }
.district-swatches i { flex: 0 0 .65rem; height: .65rem; border: 1px solid currentColor; }
.district-field input, .district-field select { width: 100%; min-width: 0; }
@media(max-width: 650px) { .district-layout, .district-expanded .district-layout { grid-template-columns: 1fr; } }
</style>
