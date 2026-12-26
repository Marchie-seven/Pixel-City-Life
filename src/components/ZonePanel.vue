<script setup lang="ts">
import {fishZone} from '../game/systems/fishing'
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { Expand, Hand, MousePointer2, Minus, Pencil, Plus, RotateCcw, Shrink } from 'lucide-vue-next'
import { initialViewport, mapCell, panMap, zoomMap, type MapViewport } from '../game/mapViewport'
import type { Valley } from '../game/engine'
import type { Point } from '../types/game'
import { msg } from '../types/localization'
import {officeAccess,localArea,jurisdiction,remoteQuote,commissionRemote} from '../game/systems/municipal'
import {drawRoad,type Stroke,materialLabels} from '../game/systems/planning'
import {rotate,type Orientation} from '../game/footprint'
import {mapViewport} from '../game/mapViewport'
import { locale, t, text, contentT } from '../i18n'
import { chartTerrain, drawStructures, glyph, SCALE } from '../game/art/cartography'
import { drawDistricts, zoneName } from '../game/art/districtMap'
import { gradeNames, type HomeGrade, boundsBetween, editZone, mergeZones, removeZone, updateZone, zoneAt, zoneColors, zoneKinds, type ZoneKind } from '../game/systems/zones'
import { WORLD_SIZE as MAP_SIZE } from '../game/world'

const props = defineProps<{ valley: Valley; office?:string }>()
const emit = defineEmits<{ change: [coverageChanged: boolean]; failure: [value: { ok: boolean; text: ReturnType<typeof msg> }] }>()
const size = MAP_SIZE * SCALE
const view = ref(initialViewport(MAP_SIZE))
const mode = ref<'draw' | 'pan' | 'select'>('draw')
const root = ref<HTMLElement>()
const expandButton = ref<HTMLButtonElement>()
const expanded = ref(false)
const canvas = ref<HTMLCanvasElement>()
const revision = ref(0)
const grade=ref<HomeGrade>(1), editGrade=ref<HomeGrade>(1)
const kind = ref<ZoneKind>('agriculture')
const selectedId = ref<number>()
const mergeId = ref<number>()
const name = ref('')
const editKind = ref<ZoneKind>('agriculture')
const dragStart = ref<Point>(), dragEnd = ref<Point>()
const overlay = ref(props.valley.state.zoneOverlay)
const natural = ref(!props.office)
const zones = computed(() => { void revision.value; return props.valley.state.zones })
const selected = computed(() => zones.value.find(zone => zone.id === selectedId.value))
const matches = computed(() => zones.value.filter(zone => zone.id !== selectedId.value && zone.kind === selected.value?.kind && (zone.grade??1)===(selected.value?.grade??1)))
const draft = computed(() => dragStart.value && dragEnd.value ? boundsBetween(dragStart.value, dragEnd.value) : undefined)
let nativeFullscreen = false
const page=ref<'zone'|'building'|'road'>('zone')
const blueprint=ref('cottage'),road=ref('road'),width=ref(1),orientation=ref<Orientation>(0)
const path=ref<Point[]>([]),message=ref('')
const s=props.valley.state
const seat=s.realm?.places.find(p=>p.id===s.realm?.office)
const remote=computed(()=>!!props.office && page.value!=='zone')
const order=computed(()=>({kind:page.value==='road'?road.value:blueprint.value,points:path.value,orientation:orientation.value,width:width.value}))
const quote=computed(()=>{void revision.value;return remote.value&&path.value.length?remoteQuote(props.valley,props.office!,order.value):undefined})
const designs=s.content.buildings.filter(d=>d.art!=='road'&&!d.id.startsWith('compact-town-')&&(!d.id.startsWith('town-rail-')||d.id==='town-rail-station'))
function submit(){
 if(!props.office||!remote.value||!path.value.length)return
 const result=commissionRemote(props.valley,props.office,order.value)
 if(result.ok){cancel();change()}
 message.value=text(result.text,s.content)
}
function allowed(areas:ReturnType<typeof boundsBetween>[]){
 if(!props.office||officeAccess(s,props.office)&&areas.every(r=>localArea(s,r)))return true
 message.value='仅可管理当前任职辖区内的区域'
 return false
}
function focusSeat(){
 if(seat)view.value=mapViewport(6,{x:seat.x-32,y:seat.y-32},MAP_SIZE)
}
let shade:HTMLCanvasElement|undefined
function drawBoundary(g:CanvasRenderingContext2D,zoom:number){
 if(!shade){
   shade=document.createElement('canvas')
   shade.width=shade.height=MAP_SIZE
   const brush=shade.getContext('2d')!
   brush.fillStyle='#1b253984'
   for(let y=0;y<MAP_SIZE;y++)for(let x=0;x<MAP_SIZE;x++)
     if(jurisdiction(s,{x,y})!==seat?.id)brush.fillRect(x,y,1,1)
 }
 g.drawImage(shade,0,0,size,size)
 g.save()
 const boxes:{x:number;y:number;w:number;h:number}[]=[]
 function label(text:string,x:number,y:number,font:number,color:string){
   const h=font/zoom
   g.font='bold '+h+'px sans-serif';g.textAlign='center'
   const w=g.measureText(text).width+8/zoom
   if(boxes.some(b=>Math.abs(b.x-x)<(b.w+w)/2&&Math.abs(b.y-y)<Math.max(b.h,h)*1.2))return
   boxes.push({x,y,w,h})
   g.strokeStyle='#24332f';g.lineWidth=6/zoom;g.fillStyle=color
   g.strokeText(text,x,y);g.fillText(text,x,y)
 }
 const unit=size/Math.max(320,canvas.value!.clientWidth)
 for(const p of s.realm?.places??[])label(p.name,p.x*SCALE,p.y*SCALE-24/zoom,unit*(zoom>=3?21:17),p===seat?'#fff59d':'#fff1cf')
 if(zoom>=2){
   const titles:Record<string,string>={'town-rail-station':'火车站','town-council':'镇公所','builders-guild':'建筑行会',roadworks:'道路工站','town-infirmary':'医馆','town-academy':'学堂'}
   for(const b of s.buildings)if(titles[b.kind])label(titles[b.kind],(b.x+2)*SCALE,b.y*SCALE,unit*14,'#ffecae')
   for(const z of s.zones)if((s.zoneOverlay||z.id===selectedId.value)&&z.bounds.length)label(zoneName(z),(z.bounds[0].x+z.bounds[0].width/2)*SCALE,(z.bounds[0].y+z.bounds[0].height/2)*SCALE,unit*14,'#d5ffec')
 }
 if(zoom>=4){
   g.fillStyle='#19282735'
   for(let i=0;i<size;i+=SCALE){g.fillRect(i,0,.12,size);g.fillRect(0,i,size,.12)}
 }
 g.restore()
}
watch(page,()=>{cancel();select();message.value='';mode.value='draw';draw()})
watch(quote,draw,{flush:'post'})
let gesture: Stroke & { pointer: number; mode: 'draw' | 'pan' | 'select'; start: Point; view: MapViewport } | undefined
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
  drawDistricts(g, state, world, visible, natural.value, selectedId.value, zoom,[],!props.office)
  g.translate(-origin.x * SCALE, -origin.y * SCALE)
  if(props.office)drawBoundary(g,zoom)
  if(quote.value){
    g.fillStyle=quote.value.outcome.ok?'#00edd0cd':'#ff473bd9'
    for(const p of quote.value.cells)g.fillRect(p.x*SCALE,p.y*SCALE,SCALE,SCALE)
  }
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
  if(gesture.mode==='draw'&&remote.value){message.value='';path.value=[mapCell(view.value,start)];return}
  if (gesture.mode === 'draw') dragStart.value = dragEnd.value = mapCell(view.value, start)
}
function move(event: PointerEvent) {
  if (!gesture || gesture.pointer !== event.pointerId) return
  const next = relative(event)
  if (gesture.mode === 'pan') view.value = panMap(gesture.view, gesture.start, next)
  else if(gesture.mode==='draw'&&remote.value){
    const cell=mapCell(gesture.view,next)
    path.value=page.value==='road'?drawRoad(path.value,cell,gesture,event):[cell]
  }
  else if (gesture.mode === 'draw') dragEnd.value = mapCell(gesture.view, next)
}
function up(event: PointerEvent) {
  if (gesture?.pointer !== event.pointerId) return
  move(event)
  const point = mapCell(gesture.view, relative(event))
  const clicked = gesture.mode === 'select' || gesture.mode === 'draw' && dragStart.value?.x === point.x && dragStart.value.y === point.y
  if (clicked && !remote.value) {
    const zone = zoneAt(zones.value, point)
    if (gesture.mode === 'select' || zone && zone.id !== selectedId.value) { select(zone?.id); cancel() }
  }
  gesture = undefined
}
function cancel() { path.value=[];gesture = undefined; dragStart.value = dragEnd.value = undefined }
function cancelPointer(event: PointerEvent) {
  if (gesture?.pointer !== event.pointerId) return
  if (gesture.mode === 'draw') cancel()
  else gesture = undefined
}
function zoom(direction: number, pin = { x: .5, y: .5 }) {
  if (!gesture) view.value = zoomMap(view.value, direction, pin)
}
function wheel(event: WheelEvent) { if (event.deltaY) zoom(event.deltaY < 0 ? 1 : -1, relative(event)) }
function reset() { if (!gesture) view.value = initialViewport(MAP_SIZE) }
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
  editGrade.value=zone?.grade??1
  editKind.value = zone?.kind ?? kind.value
  mergeId.value = undefined
}
function apply(action: 'new' | 'add' | 'erase') {
  if (!draft.value||!allowed([draft.value,...(action==='new'?[]:selected.value?.bounds??[])])) return
  const zone = editZone(props.valley.state, kind.value, draft.value, action === 'new' ? undefined : selectedId.value, action === 'erase',grade.value)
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
  if(!allowed(zones.value.filter(z=>z.id===selectedId.value||z.id===mergeId.value).flatMap(z=>z.bounds)))return
  if (selectedId.value && mergeId.value && mergeZones(props.valley.state, selectedId.value, mergeId.value)) {
    mergeId.value = undefined; change()
  } else emit('failure', { ok: false, text: msg('district.editInvalid') })
}
function rename() {
  if (!selected.value||!allowed(selected.value.bounds)) return
  const changedKind = editKind.value !== selected.value.kind || editGrade.value!==(selected.value.grade??1)
  if (!updateZone(props.valley.state, selected.value.id, editKind.value, name.value,editGrade.value)) {
    emit('failure', { ok: false, text: msg('v041.zoneInvalid') }); return
  }
  mergeId.value = undefined
  change(changedKind)
}
function remove() {
  if (!allowed(selected.value?.bounds??[]))return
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
  <div v-if="office" class="button-row admin-tabs">
    <strong>{{seat?.name}}辖区</strong>
    <button v-for="(title,k) in {zone:'区域划分',building:'建筑规划',road:'道路与铁路'}" :key="k" class="button" :class="{primary:page===k}" @click="page=k">{{title}}</button>
    <button class="button" @click="focusSeat">定位镇中心</button>
    <button class="button" @click="reset">查看全境</button>
  </div>
  <p v-else class="district-help">{{ t('district.zoneHelp') }}</p>
  <div class="district-layout">
    <div class="district-chart">
      <div class="district-nav button-row">
        <button class="button" :class="{ primary: mode === 'draw' }" :aria-pressed="mode === 'draw'" type="button" @click="mode = 'draw'"><Pencil :size="15" />{{ remote?(page==='building'?'放置建筑':'绘制路线'):t('district.drawMode') }}</button>
        <button v-if="!remote" class="button" :class="{ primary: mode === 'select' }" :aria-pressed="mode === 'select'" type="button" @click="mode = 'select'; cancel()"><MousePointer2 :size="15" />{{ t('v042.selectRegion') }}</button>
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
      <template v-if="office">
        <strong>财政 {{s.gold.toLocaleString()}} 金币 · 在建 {{s.buildings.filter(b=>b.construction).length}} 项</strong>
        <small>明亮区域为当前辖区，暗色为其他聚落。深褐线为铁路，橙色为施工中。</small>
        <p role="status" v-if="message">{{message}}</p>
      </template>
      <template v-if="remote">
        <template v-if="page==='building'">
          <label class="district-field">选择建筑<select v-model="blueprint"><option v-for="d in designs" :key="d.id" :value="d.id">{{contentT(s.content,'buildings',d.id,'name')}} · {{d.width}}×{{d.height}} · {{d.price}} 金币</option></select></label>
          <button class="button" @click="orientation=rotate(orientation)">旋转 · {{orientation*90}}°</button>
          <small>点击地图确定建筑左上角。滚轮缩放，中键拖动。</small>
        </template>
        <template v-else>
          <label class="district-field">道路类型<select v-model="road"><option v-for="id in ['road','stone-road','brick-road','town-lamps','rail']" :key="id" :value="id">{{contentT(s.content,'buildings',id,'name')}}</option></select></label>
          <label class="district-field" v-if="road!=='rail'">宽度<select v-model="width"><option v-for="n in 3" :key="n" :value="n">{{n}} 格</option></select></label>
          <small>沿原路回退可缩短路线。Shift 锁直线，Alt 自由绘制。</small>
        </template>
        <div v-if="quote" class="worksite-card">
          <strong>起点 {{path[0].x}}, {{path[0].y}} · {{quote.cells.length}} 格 · {{quote.cost}} 金币</strong>
          <p>{{materialLabels(s,quote.materials).map(item=>text(item,s.content)).join(' · ')}}</p>
          <p v-if="!quote.outcome.ok">{{text(quote.outcome.text,s.content)}}</p>
        </div>
        <small>委托时支付工程款。施工人员按进度领料，工坊会预留下一批用料。缺料或无人施工时等待。</small>
        <button class="button primary" :disabled="!quote?.outcome.ok" @click="submit">确认远程委托</button>
        <button class="button" @click="cancel();message=''">取消规划</button>
      </template>
      <template v-else>
      <div class="district-swatches">
        <button v-for="entry in zoneKinds" :key="entry" type="button" :aria-pressed="kind === entry" class="button" :class="{ primary: kind === entry }" @click="kind = entry">
          <i :style="{ background: zoneColors[entry] }"></i>{{ t('district.kind.' + entry) }}
        </button>
      </div>
      <label v-if="kind==='housing'" class="district-field">新建住宅等级<select v-model="grade"><option v-for="n in 3" :key="n" :value="n">{{gradeNames[n]}}</option></select></label>
      <button class="button primary" :disabled="!draft" @click="apply('new')">{{ t('district.create') }}<small v-if="draft"> · {{ t('district.size', { count: draft.width * draft.height }) }}</small></button>
      <label class="district-field">{{ t('district.select') }}
        <select :value="selectedId ?? ''" @change="select(Number(($event.target as HTMLSelectElement).value) || undefined)">
          <option value="">—</option><option v-for="zone in zones" :key="zone.id" :value="zone.id">{{ zoneName(zone) }}</option>
        </select>
      </label>
      <p v-if="kind==='fishing'">{{t('fish.zoneHint')}}</p>
      <template v-if="selected">
        <label v-if="editKind==='housing'" class="district-field">住宅等级<select v-model="editGrade"><option v-for="n in 3" :key="n" :value="n">{{gradeNames[n]}}</option></select></label>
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
      </template>
    </div>
  </div>
  </div>
</template>

<style scoped>
.admin-tabs{margin-bottom:12px;flex-wrap:wrap}
.admin-tabs + .district-layout canvas{max-width:65dvh;margin:auto}
.district-controls select{max-width:100%}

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
