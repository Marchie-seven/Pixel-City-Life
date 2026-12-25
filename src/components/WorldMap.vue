<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import type { Valley } from '../game/engine'
import type { Outcome, Point } from '../types/game'
import type { QuestMarker } from '../game/systems/questGuide'
import { drawDistricts, naturalName, zoneName } from '../game/art/districtMap'
import { footprint, entrance } from '../game/footprint'
import { districtType, workRadius } from '../game/systems/worksites'
import { findBuilding } from '../game/systems/economy'
import { chartTerrain, drawStructures, glyph, layers, mapInk, SCALE, type Layer } from '../game/art/cartography'
import { contentT, t, text } from '../i18n'
import { key, WORLD_SIZE as MAP_SIZE, REGIONS, region, START, propAt } from '../game/world'
import { developerBuild } from '../game/systems/debugRules'
import { villagePoint } from '../game/generation'
const props = defineProps<{ valley: Valley; tick: number; markers: QuestMarker[]; focusQuest?: boolean; teleport?: boolean; worksite?: string }>()
const emit = defineEmits<{ change: []; testOutcome: [value: Outcome] }>()
const canvas = ref<HTMLCanvasElement>()
const zoom = ref(1), pan = ref<Point>({ x: 192, y: 192 })
const query = ref(''), fog = ref(false), placing = ref(false), natural = ref(true)
const enabled = ref<Layer[]>([...layers])
const destination = ref<Point>()
const unreachable = ref(false)
let drag: { start: Point; origin: Point; moved: boolean } | undefined
const size = MAP_SIZE * SCALE
type Place = { id: string; layer: Layer; name: string; point: Point; approach?: number }
const resources = { rock: 'stone', oak: 'wood', pine: 'wood', berry: 'berry' } as const
const resourcePlaces = computed(() => {
  const found = new Map<string, Place>()
  for (const prop of props.valley.world.props.values()) {
    const item = prop.mineral ?? resources[prop.kind as keyof typeof resources]
    if (!item) continue
    const id = item + ':' + key(Math.floor(prop.x / 16), Math.floor(prop.y / 16))
    if (!found.has(id)) found.set(id, { id, layer: 'resources', point: { x: prop.x + .5, y: prop.y + .5 }, name: contentT(props.valley.state.content, 'items', item, 'name'), approach: 1 })
  }
  return [...found.values()]
})
const npcRoster = computed(() => { void props.tick; return props.valley.state.content.npcs })
const npcLabels = computed(() => npcRoster.value.map(npc => ({ id: npc.id, name: contentT(props.valley.state.content, 'npcs', npc.id, 'name') })))
const visiblePlaces = computed(() => {
  void props.tick
  const { state, actors } = props.valley
  const places: Place[] = [
    ...props.markers.map((marker, i): Place => ({ id: 'quest-' + i, layer: 'quests', point: marker, name: text(marker.name, state.content), approach: marker.kind === 'building' ? 2 : 1 })),
    ...(enabled.value.includes('npcs') ? npcLabels.value.filter(npc => actors[npc.id]).map((npc): Place => ({ ...npc, layer: 'npcs', point: actors[npc.id] })) : []),
    ...state.buildings.map((b): Place => {
      const def = findBuilding(state, b.kind)
      return { id: b.uid, layer: 'buildings', point: def ? entrance(b, def) : b, name: b.name || contentT(state.content, 'buildings', b.kind, 'name'), approach: 4 }
    }),
    ...state.pins.map((pin, i): Place => ({ id: 'pin-' + i, layer: 'pins', point: { x: pin.x + .5, y: pin.y + .5 }, name: t('living.pinNumber', { number: i + 1 }) })),
    ...resourcePlaces.value.filter(p => propAt(props.valley.world, state, Math.floor(p.point.x), Math.floor(p.point.y))),
    ...(natural.value ? (props.valley.world.districts ?? []).map((district): Place => ({ id: 'district-' + district.kind + '-' + district.id,
      layer: 'resources', name: naturalName(district), point: district.anchor, approach: district.kind === 'mining' ? 2 : 0 })) : []),
    ...(state.zoneOverlay ? state.zones.map((zone): Place => ({ id: 'plan-' + zone.id, layer: 'pins', name: zoneName(zone), point: { x: zone.bounds[0].x + .5, y: zone.bounds[0].y + .5 }, approach: 4 })) : []),
  ]
  return places.filter(p => enabled.value.includes(p.layer) && (!fog.value || state.discovered.includes(region(p.point.x, p.point.y))))
})
const results = computed(() => {
  const term = query.value.trim().toLowerCase()
  return visiblePlaces.value.filter(p => p.name.toLowerCase().includes(term)).slice(0, term ? 64 : 22)
})
function draw() {
  const g = canvas.value?.getContext('2d')
  if (!g) return
  const { state, world, route } = props.valley
  g.resetTransform()
  g.fillStyle = '#263d38'; g.fillRect(0, 0, size, size)
  g.imageSmoothingEnabled = false
  g.translate(size / 2, size / 2); g.scale(zoom.value, zoom.value); g.translate(-pan.value.x * SCALE, -pan.value.y * SCALE)
  g.drawImage(chartTerrain(world, state), 0, 0)
  if (enabled.value.includes('buildings')) drawStructures(g, state)
  const village = villagePoint(state.seed, state.worldVersion, START)
  const regions = [
    { x: village.x, y: village.y - 7, text: t('living.village') },
    { x: 25, y: 19, text: t('living.northwest') }, { x: 102, y: 106, text: t('living.southeast') },
  ].filter(label => !fog.value || state.discovered.includes(region(label.x, label.y)))
  g.font = 'bold 10px sans-serif'
  const reserved = regions.map(label => {
    const width = g.measureText(label.text).width + 6
    return { x: label.x * SCALE - width / 2, y: label.y * SCALE - 13, width, height: 16 }
  })
  drawDistricts(g, state, world, { x: 0, y: 0, width: MAP_SIZE, height: MAP_SIZE }, natural.value && enabled.value.includes('resources'), undefined, 1, reserved)
  if (fog.value) {
    const visited = new Set(state.discovered)
    g.fillStyle = '#1d3034ec'
    for (let y = 0; y < REGIONS; y++) for (let x = 0; x < REGIONS; x++) if (!visited.has(key(x, y))) g.fillRect(x * 32, y * 32, 32, 32)
  }
  for(const place of state.realm?.places??[]){
    const x=place.x*SCALE,y=place.y*SCALE
    g.fillStyle='#ffe7a3';g.fillRect(x-5,y-5,10,10)
    g.font='bold 24px sans-serif';g.textAlign='center';g.strokeStyle='#283436';g.lineWidth=5
    g.strokeText(place.name,x,y-12);g.fillText(place.name,x,y-12)
    const station=place.station&&state.buildings.find(b=>b.uid===place.station)
    if(station){
      const sx=(station.x+2)*SCALE,sy=(station.y-3)*SCALE
      g.fillStyle='#9f3b30';g.fillRect(sx-9,sy-9,18,18)
      g.fillStyle='#fff7da';g.font='bold 14px sans-serif';g.fillText('站',sx,sy+5)
    }
  }
  g.fillStyle = mapInk.route
  for (const p of route) if (!fog.value || state.discovered.includes(region(p.x, p.y))) g.fillRect(Math.floor(p.x * SCALE) - 1, Math.floor(p.y * SCALE) - 1, 3, 3)
  const marked = new Set<number>()
  for (const p of visiblePlaces.value) if (p.layer !== 'buildings') {
    const x = Math.floor(p.point.x * SCALE), y = Math.floor(p.point.y * SCALE)
    if (p.layer === 'npcs') {
      const pixel = (x >> 1) + MAP_SIZE * SCALE * (y >> 1)
      if (marked.has(pixel)) continue
      marked.add(pixel)
    }
    glyph(g, x, y, mapInk[p.layer], p.layer === 'quests' ? 4 : 2)
  }
  g.font = 'bold 10px sans-serif'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = '#304539'; g.fillStyle = '#f5e8b7'
  for (const label of regions) {
    g.strokeText(label.text, label.x * SCALE, label.y * SCALE)
    g.fillText(label.text, label.x * SCALE, label.y * SCALE)
  }
  const site = state.buildings.find(b => b.uid === props.worksite)
  const def = site && findBuilding(state, site.kind)
  if (site && def) {
    const size = footprint(def, site.orientation), kind = districtType(state, site)
    const areas = state.zones.filter(zone => site.workZone !== undefined ? zone.id === site.workZone : kind && zone.kind === kind)
    g.lineWidth = 1.5 / zoom.value
    g.fillStyle = '#f3d26b38'; g.strokeStyle = '#f9d46e'
    for (const zone of areas) for (const r of zone.bounds) {
      g.fillRect(r.x * SCALE, r.y * SCALE, r.width * SCALE, r.height * SCALE)
      g.strokeRect(r.x * SCALE, r.y * SCALE, r.width * SCALE, r.height * SCALE)
    }
    if (kind === 'mining' || kind === 'forestry') {
      const point = entrance(site, def), r = workRadius(site)
      g.setLineDash([3, 3]); g.beginPath()
      g.moveTo((point.x - r) * SCALE, point.y * SCALE)
      g.lineTo(point.x * SCALE, (point.y - r) * SCALE)
      g.lineTo((point.x + r) * SCALE, point.y * SCALE)
      g.lineTo(point.x * SCALE, (point.y + r) * SCALE)
      g.closePath(); g.stroke(); g.setLineDash([])
    }
    g.lineWidth = 3 / zoom.value; g.strokeStyle = '#fff7ce'
    g.strokeRect(site.x * SCALE, site.y * SCALE, size.width * SCALE, size.height * SCALE)
  }
  glyph(g, Math.floor(state.player.x * SCALE), Math.floor(state.player.y * SCALE), '#fff0b4', 4)
}
function center(point: Point) { pan.value = { x: point.x, y: point.y } }
function zoomBy(amount: number) { zoom.value = Math.max(1, Math.min(5, zoom.value + amount)); if (zoom.value === 1) center({ x: 192, y: 192 }) }
function screenPoint(e: PointerEvent): Point {
  const box = canvas.value!.getBoundingClientRect()
  return { x: (e.clientX - box.x) * MAP_SIZE / box.width, y: (e.clientY - box.y) * MAP_SIZE / box.height }
}
function down(e: PointerEvent) {
  if (e.button !== 0) return
  canvas.value?.setPointerCapture(e.pointerId)
  drag = { start: screenPoint(e), origin: pan.value, moved: false }
}
function move(e: PointerEvent) {
  if (!drag) return
  const screen = screenPoint(e), dx = screen.x - drag.start.x, dy = screen.y - drag.start.y
  if (Math.hypot(dx, dy) > 1.2) drag.moved = true
  if (drag.moved) center({ x: Math.max(0, Math.min(MAP_SIZE, drag.origin.x - dx / zoom.value)), y: Math.max(0, Math.min(MAP_SIZE, drag.origin.y - dy / zoom.value)) })
}
function navigate(point: Point, approach = 0) {
  destination.value = point
  unreachable.value = !props.valley.guide(point, approach)
  draw()
}
function locate(place: Place) { zoom.value = Math.max(zoom.value, 2); center(place.point); navigate(place.point, place.approach) }
function up(e: PointerEvent) {
  if (!drag) return
  const moved = drag.moved
  drag = undefined
  if (moved) return
  const screen = screenPoint(e)
  const point = { x: Math.floor(pan.value.x + (screen.x - 192) / zoom.value), y: Math.floor(pan.value.y + (screen.y - 192) / zoom.value) }
  if (point.x < 0 || point.y < 0 || point.x >= MAP_SIZE || point.y >= MAP_SIZE) return
  const { state } = props.valley
  if (developerBuild && props.teleport) {
    void import('../game/systems/developer').then(({ DeveloperTools }) => {
      emit('testOutcome', new DeveloperTools(props.valley).teleport(point))
      draw()
    })
    return
  }
  if (fog.value && !state.discovered.includes(region(point.x, point.y))) return
  if (placing.value) {
    const i = state.pins.findIndex(p => p.x === point.x && p.y === point.y)
    if (i >= 0) state.pins.splice(i, 1)
    else if (state.pins.length < 24) state.pins.push(point)
    emit('change'); draw()
  } else navigate(point)
}
onMounted(() => {
  const target = props.focusQuest ? visiblePlaces.value.find(p => p.layer === 'quests') : undefined
  const site = props.valley.state.buildings.find(b => b.uid === props.worksite)
  if (site) { zoom.value = 2; center(site); draw() }
  else if (target) locate(target)
  else if (props.valley.destination) { zoom.value = 2; center(props.valley.destination.point); draw() }
  else draw()
})
watch(() => [visiblePlaces.value, zoom.value, pan.value, fog.value, natural.value], draw, { flush: 'post' })
</script>
<template>
  <div class="world-chart">
    <div class="chart-drawing">
      <canvas ref="canvas" :width="size" :height="size" :aria-label="t('panel.map')" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="drag = undefined" @wheel.prevent="zoomBy($event.deltaY < 0 ? .5 : -.5)" />
      <div class="button-row">
        <button class="button" :aria-label="t('living.zoomOut')" @click="zoomBy(-.5)">−</button>
        <button class="button" :aria-label="t('living.zoomIn')" @click="zoomBy(.5)">+</button>
        <button class="button" @click="zoom = Math.max(zoom, 2); center(valley.state.player)">{{ t('living.center') }}</button>
        <button class="button" :aria-pressed="placing" @click="placing = !placing">{{ t('living.pinMode') }}</button>
        <button v-if="destination || valley.destination" class="button" @click="destination = undefined; unreachable = false; valley.guide(); draw()">{{ t('living.clearRoute') }}</button>
      </div>
      <small role="status">{{ t(teleport ? 'dev.mapTeleportHint' : unreachable ? 'living.unreachable' : placing ? 'living.pinHint' : 'living.mapHint') }}</small>
    </div>
    <aside class="chart-tools">
      <button v-for="p in valley.state.realm?.places" :key="p.id" class="button" @click="zoom=3;center(p);navigate({x:p.x-(p.town&&p.id!=='home'?3:0),y:p.y},2)">
        {{p.name}}  · {{p.x}}, {{p.y}} · {{(p.id==='home'?valley.state.population-Object.keys(valley.state.residents).filter(id=>id.startsWith('elm-')).length:Object.keys(valley.state.residents).filter(id=>id.startsWith(p.id+'-')).length)+(valley.state.realm?.locals.filter(l=>l.place===p.id&&!l.ride).length??0)}} 人 {{p.station?'🚂':''}}
      </button>
      <button class="button" v-for="b in valley.state.buildings.filter(b=>b.kind==='town-rail-station')" :key="b.uid" @click="zoom=4;center(b);navigate({x:b.x+2,y:b.y+3},1)">🚂 {{valley.state.realm?.places.find(p=>p.station===b.uid)?.name}}站 · {{b.x+2}}, {{b.y+3}}</button>
      <input v-model="query" type="search" :placeholder="t('living.search')" :aria-label="t('living.search')" />
      <div class="chart-legend">
        <label v-for="layer of layers" :key="layer"><input v-model="enabled" type="checkbox" :value="layer" /><i :style="{ background: mapInk[layer] }" />{{ t('living.layer.' + layer) }}</label>
        <label><input v-model="natural" type="checkbox" />{{ t('district.naturalLayer') }}</label>
        <label><input v-model="fog" type="checkbox" />{{ t('living.fog') }}</label>
      </div>
      <div class="chart-results">
        <button v-for="place of results" :key="place.id" class="button" @click="locate(place)"><i :style="{ background: mapInk[place.layer] }" /> {{ place.name }} <small>{{ Math.floor(place.point.x) }}, {{ Math.floor(place.point.y) }}</small></button>
      </div>
      <small>{{ t('map.seed', { seed: valley.state.seed }) }} · G{{ valley.state.worldVersion }}</small>
    </aside>
  </div>
</template>

