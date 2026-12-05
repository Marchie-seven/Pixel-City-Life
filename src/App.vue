<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch, watchEffect } from 'vue'
import { storeToRefs } from 'pinia'
import {
  ArrowRight, Backpack, Bell, BookOpen, ChartNoAxesCombined, Check, ChevronRight, CircleHelp, Cloud, CloudRain,
  CodeXml, Coins, Compass, Expand, FolderOpen, Grid2X2, Hammer, Heart, House, Leaf, LocateFixed, Map as MapIcon,
  Minus, Moon, Pause, Play, Plus, Settings2, Snowflake, Sprout, Sun, Users, Volume2, X, Zap,
} from 'lucide-vue-next'
import WorldCanvas from './components/WorldCanvas.vue'
import LocalePicker from './components/LocalePicker.vue'
import { contentT, gameClock, gold, locale, n, settlementName, t, text } from './i18n'
import { locales, msg, type ContentCategory, type DisplayText } from './types/localization'
import MiniMap from './components/MiniMap.vue'
import ModalFrame from './components/ModalFrame.vue'
import SavePanel from './components/SavePanel.vue'
import ContentEditor from './components/ContentEditor.vue'
import CityPanel from './components/CityPanel.vue'
import JournalPanel from './components/JournalPanel.vue'
import { useSession } from './stores/session'
import { ValleyAudio } from './services/audio'
import { artIcon, tools } from './game/art/icons'
import { actorSprite, buildingSprite } from './game/art/sprites'
import { dayOfSeason, seasonOf, yearOf } from './game/systems/calendar'
import { byCount, cityStats, findBuilding, prices, storage, upgradeQuote } from './game/systems/economy'
import { accept, available, progress } from './game/systems/narrative'
import type { SceneHooks } from './game/scenes/ValleyScene'
import { buildingAt, propAt } from './game/world'
import type { BuildingDef, Content, Interaction, Outcome, Point, Speed, Tool } from './types/game'

type Panel = '' | 'menu' | 'bag' | 'build' | 'shop' | 'journal' | 'events' | 'city' | 'ledger' | 'saves' | 'settings' | 'map' | 'editor' | 'help' | 'dialogue' | 'manage' | 'rest'
const helpActions = ['walk', 'interact', 'tool', 'panel', 'zoom', 'menu'] as const
const game = useSession()
const { state, valley, epoch, ready, status, settings } = storeToRefs(game)
const panel = ref<Panel>('')
const tool = computed(() => state.value.equippedTool)
const blueprint = ref('')
const managing = ref(false)
const target = ref<Interaction>()
const talkId = ref('')
const reply = ref<DisplayText>()
const detail = ref('')
const demolish = ref(false)
const miniTick = ref(0)
const frameRate = ref(0)
const tradeType = ref<'buy' | 'sell'>('buy')
const tradeQuantity = ref(1)
const shopFilter = ref('')
const toast = ref<Outcome>()
const keys = new Set<string>()
const audio = new ValleyAudio()
const season = computed(() => seasonOf(state.value.day))
const stats = computed(() => { void miniTick.value; return cityStats(state.value) })
const ct = (category: ContentCategory, id: string, path: string) => contentT(state.value.content, category, id, path)
const translate = (value?: DisplayText) => text(value, state.value.content)
const valleyName = computed(() => settlementName(state.value.name))
const currentStage = computed(() => t('stage.' + state.value.stage))
const seasonLabel = computed(() => t('season.' + season.value))
watchEffect(() => { document.title = t('meta.title', { name: valleyName.value }) })
const activeQuest = computed(() => state.value.content.quests.find(q => q.type === 'main' && state.value.quests[q.id]?.status === 'active')
  ?? state.value.content.quests.find(q => state.value.quests[q.id]?.status === 'active'))
const newsCount = computed(() => state.value.activeEvents.filter(event => event.choice === undefined).length)
const seasonDay = computed(() => dayOfSeason(state.value.day))
const weatherIcon = computed(() => ({ Clear: Sun, Cloudy: Cloud, Rain: CloudRain, Snow: Snowflake })[state.value.weather])
const npc = computed(() => state.value.content.npcs.find(entry => entry.id === talkId.value))
const story = computed(() => state.value.content.stories.find(entry => entry.id === npc.value?.story))
const dialogueLine = computed(() => {
  const current = story.value
  if (!current) return ''
  return current.followUp && state.value.flags.includes(current.followUp.flag)
    ? ct('stories', current.id, 'followUp.line')
    : current.lines.map((_, index) => ct('stories', current.id, 'lines.' + index)).join(locale.value === 'zh-CN' ? '' : ' ')
})
const sideQuests = computed(() => state.value.content.quests.filter(quest => quest.giver === npc.value?.id && available(state.value, quest)))
const building = computed(() => { void miniTick.value; return state.value.buildings.find(b => b.uid === detail.value) })
const buildingDef = computed(() => building.value && findBuilding(state.value, building.value.kind))
const upgradeCost = computed(() => buildingDef.value && building.value ? upgradeQuote(buildingDef.value, building.value.level) : undefined)
const modalHeading = computed(() => panel.value === 'dialogue' && npc.value ? ct('npcs', npc.value.id, 'name') : panel.value === 'manage' && buildingDef.value ? ct('buildings', buildingDef.value.id, 'name') : t('p.' + (panel.value || 'menu')))
const art = new Map<string, string>()
const avatar = computed(() => npc.value ? actorSprite('down', 0, npc.value.color).toDataURL() : '')
const inventory = computed(() => state.value.content.items.filter(item => state.value.bag[item.id] > 0))
const storeItems = computed(() => state.value.content.items.filter(item => prices(state.value, item.id)[tradeType.value] > 0
  && (tradeType.value === 'buy' || state.value.bag[item.id] > 0) && [item.name, ...locales.map(language => contentT(state.value.content, 'items', item.id, 'name', undefined, language))].some(name => name.toLocaleLowerCase().includes(shopFilter.value.trim().toLocaleLowerCase()))))
const highlightedCrop = computed(() => state.value.content.crops.find(crop => crop.id === state.value.selectedCrop))
const coords = computed(() => { void miniTick.value; return [Math.floor(state.value.player.x), Math.floor(state.value.player.y)] })
let toastTimer: ReturnType<typeof setTimeout> | undefined
let autosave: ReturnType<typeof setInterval> | undefined
let lastMinute = -1
let lastDay = -1

function displayArt(def: BuildingDef, level = 1) {
  const key = [def.art, def.width, def.height, level].join('-')
  let source = art.get(key)
  if (!source) { source = buildingSprite(def.art, def.width, def.height, level).toDataURL(); art.set(key, source) }
  return source
}
function formatMaterials(resources: Record<string, number>) {
  return Object.entries(resources).map(([id, count]) => t('ui.amount', { count: n(count), name: ct('items', id, 'name') || id })).join(' · ')
}
function report(value: Outcome, dirty = false) {
  if (value.ok && dirty) game.dirty()
  toast.value = value
  audio.ping(value.ok)
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { toast.value = undefined }, 3200)
}
function show(next: Panel) {
  keys.clear()
  panel.value = next
  if (next === 'shop') { tradeType.value = 'buy'; tradeQuantity.value = 1; shopFilter.value = '' }
}
function close() { show('') }
function chooseTool(next: Tool) { state.value.equippedTool = next; game.dirty(); cancelBuild(); close() }
function chooseBuild(id: string) {
  blueprint.value = id
  managing.value = false
  close()
  report({ ok: true, text: msg('feedback.buildGuide') })
}
function cancelBuild() { blueprint.value = ''; managing.value = false }
function zoom(amount: number) {
  game.updateSetting('zoom', Math.max(.62, Math.min(1.55, Math.round((settings.value.zoom + amount * .13) * 100) / 100)))
}
function changeSpeed(speed: Speed) { valley.value.setSpeed(speed); game.dirty() }
function talk(id: string) {
  if (!state.value.content.npcs.some(entry => entry.id === id)) return
  cancelBuild()
  talkId.value = id
  reply.value = undefined
  valley.value.meet(id)
  game.dirty()
  show('dialogue')
}
function actDialogue(index: number) {
  const outcome = valley.value.converse(talkId.value, index)
  if (outcome.ok) { reply.value = outcome.text; game.dirty(); audio.ping(true) }
  else report(outcome)
}
function interact(interaction: Interaction) {
  if (interaction.type === 'npc') { talk(interaction.id); return }
  const found = state.value.buildings.find(b => b.uid === interaction.id)
  if (!found) return
  const def = findBuilding(state.value, found.kind)
  if (def?.art === 'market') { show('shop'); return }
  if (found.uid === 'homestead') { show('rest'); return }
  openBuilding(found.uid)
}
function openBuilding(uid: string) { detail.value = uid; demolish.value = false; show('manage') }
function manage(action: 'repair' | 'upgrade' | 'remove') {
  const outcome = valley.value.manage(detail.value, action)
  if (outcome.ok && action === 'remove') close()
  report(outcome, true)
}
function useTile(point: Point) {
  if (panel.value) return
  if (blueprint.value) { report(valley.value.build(blueprint.value, point.x, point.y), true); return }
  const found = buildingAt(state.value, point.x, point.y)
  if (managing.value) {
    if (found) openBuilding(found.uid)
    else report({ ok: false, text: msg('feedback.inspectGuide') })
    return
  }
  if (tool.value !== 'hand') { report(valley.value.useTool(tool.value, point), true); return }
  const player = state.value.player
  const nearby = Math.hypot(point.x + .5 - player.x, point.y + .5 - player.y) < 3
  const actor = Object.entries(valley.value.actors).filter(([, value]) => Math.hypot(value.x - point.x - .5, value.y - point.y - .5) < .88)
    .sort(([, a], [, b]) => Math.hypot(a.x - point.x - .5, a.y - point.y - .5) - Math.hypot(b.x - point.x - .5, b.y - point.y - .5))[0]
  if (nearby && actor) { talk(actor[0]); return }
  if (nearby && found) { interact({ type: 'building', id: found.uid, name: '', ...point }); return }
  if (propAt(valley.value.world, state.value, point.x, point.y)?.kind === 'berry') report(valley.value.useTool('hand', point), true)
  else if (found || actor) report({ ok: false, text: msg('feedback.interactCloser') })
}
function useFacing() {
  const near = valley.value.near()
  if (tool.value === 'hand' && near && !blueprint.value && !managing.value) interact(near)
  else useTile(valley.value.faceTile())
}
function seedTool(id: string) { state.value.selectedCrop = id; chooseTool('seeds'); game.dirty() }
function rest() { close(); report(valley.value.nextDay(), true) }
function fullscreen() {
  try {
    const transition = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
    void transition?.catch(() => report({ ok: false, text: msg('feedback.noFullscreen') }))
  } catch { report({ ok: false, text: msg('feedback.noFullscreen') }) }
}
function keyDown(event: KeyboardEvent) {
  audio.start()
  if (event.target instanceof HTMLElement && ['INPUT', 'SELECT', 'TEXTAREA'].includes(event.target.tagName)) return
  const key = event.key.toLowerCase()
  if (panel.value) return
  if (['w', 'a', 's', 'd', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown'].includes(key)) {
    event.preventDefault(); keys.add(key); return
  }
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return
  if (/^[1-7]$/.test(key)) chooseTool(tools[Number(key) - 1].id)
  else if (key === 'e') useFacing()
  else if (key === 'b') show('build')
  else if (key === 'i') show('bag')
  else if (key === 'j') show('journal')
  else if (key === 'm') show('map')
  else if (key === 'escape') {
    if (blueprint.value || managing.value) cancelBuild()
    else show('menu')
  } else if (key === ' ' && !(event.target instanceof HTMLButtonElement)) {
    event.preventDefault(); changeSpeed(state.value.speed ? 0 : 1)
  }
}
function keyUp(event: KeyboardEvent) { keys.delete(event.key.toLowerCase()) }
function blur() { keys.clear() }
function unlockAudio() { audio.start() }
function rememberVisibility() { if (document.visibilityState === 'hidden') { keys.clear(); void game.save() } }
function reportView(next: Interaction | undefined, fps: number) {
  miniTick.value++
  if (Math.abs(frameRate.value - fps) > 2) frameRate.value = Math.round(fps)
  if (target.value?.id !== next?.id) target.value = next
  if (lastMinute !== state.value.minute || lastDay !== state.value.day) {
    if (lastDay !== -1 && lastDay !== state.value.day) game.dirty()
    else game.refresh()
    lastMinute = state.value.minute
    lastDay = state.value.day
  }
}
const hooks = computed<SceneHooks>(() => ({
  valley: valley.value, use: useTile, zoom, view: reportView, translate, language: () => locale.value,
  input: () => ({ x: Number(keys.has('d') || keys.has('arrowright')) - Number(keys.has('a') || keys.has('arrowleft')),
    y: Number(keys.has('s') || keys.has('arrowdown')) - Number(keys.has('w') || keys.has('arrowup')) }),
  mode: () => ({ tool: tool.value, building: blueprint.value, manage: managing.value, zoom: settings.value.zoom, suspended: !!panel.value }),
}))
watch(settings, next => audio.set(next), { deep: true, immediate: true })
watch(epoch, cancelBuild)
onMounted(() => {
  window.addEventListener('keydown', keyDown)
  window.addEventListener('keyup', keyUp)
  window.addEventListener('blur', blur)
  window.addEventListener('pointerdown', unlockAudio)
  document.addEventListener('visibilitychange', rememberVisibility)
  void game.boot()
  autosave = setInterval(() => { if (ready.value) void game.save() }, 18000)
})
onUnmounted(() => {
  clearInterval(autosave)
  clearTimeout(toastTimer)
  window.removeEventListener('keydown', keyDown)
  window.removeEventListener('keyup', keyUp)
  window.removeEventListener('blur', blur)
  window.removeEventListener('pointerdown', unlockAudio)
  document.removeEventListener('visibilitychange', rememberVisibility)
  audio.stop()
})
</script>


<template>
  <div class="app-shell">
    <header class="site-header">
      <div class="header-inner">
        <button class="brand" :aria-label="t('nav.brand')" @click="show('menu')">
          <img :src="'./assets/valley.png'" alt="" />
          <span><strong>{{ t('meta.brand') }}</strong><small>{{ t('meta.edition') }}</small></span>
        </button>
        <nav class="nav-tabs" :aria-label="t('nav.menus')">
          <button :class="{ active: !panel || !['city', 'ledger', 'journal', 'events'].includes(panel) }" @click="close"><Compass :size="17" /> {{ t('nav.explore') }}</button>
          <button :class="{ active: panel === 'city' || panel === 'ledger' }" @click="show('city')"><House :size="17" /> {{ t('p.city') }}</button>
          <button :class="{ active: panel === 'journal' || panel === 'events' }" @click="show('journal')"><BookOpen :size="17" /> {{ t('nav.journal') }}</button>
        </nav>
        <div class="header-actions">
          <LocalePicker />
          <button class="header-save" @click="show('saves')"><FolderOpen :size="16" /> <span>{{ t('nav.saves') }}</span></button>
          <button class="icon-button header-settings" :aria-label="t('p.settings')" :title="t('p.settings')" @click="show('settings')"><Settings2 :size="19" /></button>
        </div>
      </div>
    </header>

    <main class="page">
      <section class="settlement-heading">
        <div><div class="eyebrow region-label"><Leaf :size="13" /> {{ t('hud.district') }}</div><h1>{{ valleyName }}</h1></div>
        <div class="heading-right">
          <div class="hud-chip"><span class="hud-icon gold"><Coins :size="20" /></span><div><small>{{ t('hud.treasury') }}</small><strong>{{ n(state.gold) }} <em>{{ t('hud.goldUnit') }}</em></strong></div></div>
          <div class="hud-chip energy-chip"><span class="hud-icon energy"><Zap :size="19" /></span><div><small>{{ t('hud.stamina') }}</small><strong>{{ state.player.energy }}<em> / 100</em></strong><span class="energy-meter"><i :style="{ width: state.player.energy + '%' }" /></span></div></div>
          <div class="hud-chip"><span class="hud-icon residents"><Users :size="19" /></span><div><small>{{ t('hud.residents') }}</small><strong>{{ state.population }}<em> / {{ stats.housing }}</em></strong></div></div>
        </div>
      </section>

      <div class="game-layout">
        <section class="game-column" :aria-label="t('hud.gameTools')">
          <div class="map-frame" :class="{ 'build-mode': blueprint || managing }">
            <WorldCanvas v-if="ready" :key="epoch" :hooks="hooks" />
            <div v-else class="map-loading"><Sprout :size="24" /> {{ t('hud.loading') }}</div>
            <div class="map-time">
              <component :is="weatherIcon" :size="23" role="img" :aria-label="t('weather.' + state.weather)" />
              <div><span>{{ t('hud.date', { day: String(seasonDay).padStart(2, '0'), season: seasonLabel.toLocaleUpperCase(locale) }) }}</span><strong>{{ gameClock(state.minute) }}</strong></div>
            </div>
            <div class="map-buttons">
              <button :title="t('hud.zoomIn')" :aria-label="t('hud.zoomIn')" @click="zoom(1)"><Plus :size="17" /></button>
              <button :title="t('hud.zoomOut')" :aria-label="t('hud.zoomOut')" @click="zoom(-1)"><Minus :size="17" /></button>
              <button :title="t('hud.fullscreen')" :aria-label="t('hud.fullscreen')" @click="fullscreen"><Expand :size="16" /></button>
            </div>
            <div v-if="blueprint || managing" class="map-mode">
              <Hammer :size="16" /><span>{{ managing ? t('build.inspect') : t('build.placing', { building: ct('buildings', blueprint, 'name') }) }}</span>
              <button :title="t('hud.exitBuild')" :aria-label="t('hud.exitBuild')" @click="cancelBuild"><X :size="16" /></button>
            </div>
            <div v-else-if="tool === 'hand' && target && !panel" class="interaction-hint"><kbd>E</kbd> {{ translate(target.name) }}</div>
            <div class="map-bottom">
              <span class="map-coords"><LocateFixed :size="13" /> {{ t('hud.coords', { x: coords[0], y: coords[1] }) }}</span>
              <div class="time-buttons" :aria-label="t('hud.time')">
                <button :title="t('hud.pause')" :aria-label="t('hud.pause')" :aria-pressed="state.speed === 0" :class="{ active: state.speed === 0 }" @click="changeSpeed(0)"><Pause :size="13" /></button>
                <button :title="t('hud.normalSpeed')" :aria-label="t('hud.normalSpeed')" :aria-pressed="state.speed === 1" :class="{ active: state.speed === 1 }" @click="changeSpeed(1)"><Play :size="13" /></button>
                <button v-for="speed in ([2, 4] as const)" :key="speed" :aria-label="t('hud.speed', { speed })" :aria-pressed="state.speed === speed" :class="{ active: state.speed === speed }" @click="changeSpeed(speed)">{{ t('hud.multiply', { speed }) }}</button>
              </div>
            </div>
          </div>
          <div class="toolbelt">
            <div class="tool-group">
              <button v-for="entry in tools" :key="entry.id" class="tool-slot" :class="{ selected: tool === entry.id && !blueprint && !managing }" :title="t('toolHint.title', { tool: t('tool.' + entry.id), hint: t('toolHint.' + entry.id) })" :aria-label="t('tool.' + entry.id)" :aria-pressed="tool === entry.id && !blueprint && !managing" @click="chooseTool(entry.id)">
                <i>{{ entry.key }}</i><img :src="artIcon(entry.id)" alt="" /><span v-if="entry.id === 'seeds' && highlightedCrop" class="seed-count">{{ state.bag[highlightedCrop.seed] ?? 0 }}</span>
              </button>
              <span class="tool-name"><strong>{{ t('tool.' + tool) }}</strong><small>{{ tool === 'seeds' && highlightedCrop ? t('toolHint.crop', { crop: ct('crops', highlightedCrop.id, 'name'), hint: t('toolHint.seeds') }) : t('toolHint.' + tool) }}</small></span>
            </div>
            <div class="belt-actions">
              <button class="button belt-bag" @click="show('bag')"><Backpack :size="17" /> <span>{{ t('p.bag') }}</span> <kbd>I</kbd></button>
              <button class="button primary belt-build" @click="show('build')"><Hammer :size="17" /> <span>{{ t('build.build') }}</span> <kbd>B</kbd></button>
            </div>
          </div>
        </section>

        <aside class="side-rail" :aria-label="t('hud.overview')">
          <section class="side-card minimap-card">
            <div class="card-title"><h2><MapIcon :size="17" /> {{ t('hud.valleyMap') }}</h2><button class="card-icon" :title="t('hud.openMap')" :aria-label="t('hud.openMap')" @click="show('map')"><Expand :size="16" /></button></div>
            <button class="minimap-button" :title="t('hud.openSurvey')" @click="show('map')"><MiniMap :valley="valley" :tick="miniTick" /><span class="north-mark">{{ t('ui.north') }}</span></button>
            <div class="map-caption"><span><i class="map-pin" /> {{ t('hud.you') }}</span><span>{{ t('hud.sectors', { count: state.discovered.length, total: 256 }) }}</span></div>
          </section>

          <section class="side-card town-card">
            <div class="card-title"><h2><House :size="17" /> {{ t('hud.settlement') }}</h2><button class="card-icon" :title="t('hud.openCity')" :aria-label="t('hud.openCity')" @click="show('city')"><ChevronRight :size="17" /></button></div>
            <div class="stage-line"><span class="stage-art"><Sprout :size="20" /></span><div><small>{{ t('hud.stage', { stage: state.stage + 1, total: 5 }) }}</small><strong>{{ currentStage }}</strong></div></div>
            <div class="settlement-meta"><span><Heart :size="14" /> {{ t('city.satisfaction') }}</span><strong>{{ state.satisfaction }}%</strong></div>
            <div class="town-progress"><i :style="{ width: state.satisfaction + '%' }" /></div>
            <button class="ledger-link" @click="show('ledger')"><ChartNoAxesCombined :size="15" /> {{ t('hud.ledger') }} <ArrowRight :size="14" /></button>
          </section>

          <section class="side-card journal-card">
            <div class="card-title"><h2><BookOpen :size="17" /> {{ t('p.journal') }}</h2><button class="card-icon" :title="t('hud.openJournal')" :aria-label="t('hud.openJournal')" @click="show('journal')"><ChevronRight :size="17" /></button></div>
            <template v-if="activeQuest">
              <div class="quest-preview"><span class="soft-tag">{{ t(activeQuest.type === 'main' ? 'quest.main' : 'quest.pinned') }}</span><h3>{{ ct('quests', activeQuest.id, 'name') }}</h3>
              <div v-for="(obj, index) in activeQuest.objectives" :key="index" class="quest-objective">
                <span class="check-box" :class="{ done: progress(state, activeQuest, obj) >= obj.count }"><Check v-if="progress(state, activeQuest, obj) >= obj.count" :size="12" /></span>
                {{ ct('quests', activeQuest.id, 'objectives.' + index + '.text') }} <span class="count">{{ Math.min(obj.count, progress(state, activeQuest, obj)) }}/{{ obj.count }}</span>
              </div></div>
            </template>
            <p v-else class="quiet">{{ t('hud.emptyQuest') }}</p>
          </section>
        </aside>
      </div>

      <footer class="game-footer">
        <div class="footer-controls"><span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> {{ t('hud.move') }}</span><i /><span><kbd>E</kbd> {{ t('hud.interact') }}</span><i /><button @click="show('help')"><CircleHelp :size="15" /> {{ t('hud.guide') }}</button></div>
        <div class="footer-status">
          <button class="news-link" @click="show('events')"><Bell :size="15" /> {{ t('hud.news') }}<span v-if="newsCount" class="notify">{{ newsCount }}</span></button>
          <span class="save-status" :title="translate(status)"><i /> {{ translate(status) }}</span>
          <span class="version">v0.1.0</span>
        </div>
      </footer>
    </main>

    <div v-if="toast" class="toast" :class="{ bad: !toast.ok }" role="status"><Check v-if="toast.ok" :size="18" /><CircleHelp v-else :size="18" /><span>{{ translate(toast.text) }}</span></div>

    <ModalFrame v-if="panel" :key="panel" :title="modalHeading" :label="t('panel.' + panel)" :wide="['build', 'city', 'ledger', 'editor', 'shop'].includes(panel)" @close="close">
      <div v-if="panel === 'menu'" class="main-menu">
        <img :src="'./assets/valley.png'" alt="" />
        <h3>{{ valleyName }}</h3><p>{{ t('menu.date', { season: seasonLabel, day: seasonDay, year: yearOf(state.day) }) }}</p>
        <div class="choice-list"><button class="button primary" @click="close"><Play :size="17" /> {{ t('menu.continue') }}</button><button class="button" @click="show('saves')"><FolderOpen :size="17" /> {{ t('menu.saves') }}</button><button class="button" @click="show('settings')"><Settings2 :size="17" /> {{ t('p.settings') }}</button><button class="button" @click="show('help')"><CircleHelp :size="17" /> {{ t('hud.guide') }}</button></div>
      </div>

      <SavePanel v-else-if="panel === 'saves'" @result="report" @close="close" />
      <ContentEditor v-else-if="panel === 'editor'" :content="state.content" @apply="(content: Content) => report(game.applyContent(content))" @result="report" />
      <CityPanel v-else-if="panel === 'city' || panel === 'ledger'" :state="state" :tick="miniTick" :ledger="panel === 'ledger'" />
      <JournalPanel v-else-if="panel === 'journal' || panel === 'events'" :state="state" :tick="miniTick" :initial="panel === 'events' ? 'events' : 'quests'" @result="report" @change="() => { valley.refresh(); game.dirty(); miniTick++ }" />

      <div v-else-if="panel === 'map'" class="survey">
        <MiniMap :valley="valley" :tick="miniTick" full />
        <div><h3>{{ valleyName }}</h3><p>{{ t('map.surveyed', { count: state.discovered.length, total: 256 }) }}</p><p>{{ t('map.position', { x: coords[0], y: coords[1] }) }}</p><span class="soft-tag">{{ t('map.seed', { seed: state.seed }) }}</span></div>
      </div>

      <div v-else-if="panel === 'settings'" class="settings-panel">
        <div class="subheading"><h3><Volume2 :size="18" /> {{ t('settings.audio') }}</h3></div>
        <label v-for="channel in (['music', 'ambient', 'effects'] as const)" :key="channel" class="volume-row"><span>{{ t('settings.' + channel) }}</span><input :value="settings[channel]" type="range" min="0" max="1" step=".01" @input="game.updateSetting(channel, Number(($event.target as HTMLInputElement).value))" /><output>{{ Math.round(settings[channel] * 100) }}%</output></label>
        <div class="subheading"><h3><Expand :size="18" /> {{ t('settings.display') }}</h3><span>{{ t('settings.fps', { count: frameRate }) }}</span></div>
        <div class="button-row"><button class="button" @click="fullscreen"><Expand :size="16" /> {{ t('hud.fullscreen') }}</button><button class="button" @click="game.updateSetting('zoom', 1)">{{ t('settings.resetZoom') }}</button></div>
        <div class="subheading"><h3><CodeXml :size="18" /> {{ t('settings.developer') }}</h3></div>
        <button class="button" @click="show('editor')">{{ t('settings.editor') }} <ArrowRight :size="16" /></button>
      </div>

      <div v-else-if="panel === 'help'" class="help-panel">
        <dl><div v-for="action in helpActions" :key="action"><dt>{{ t('guide.' + action + 'Keys') }}</dt><dd>{{ t('guide.' + action) }}</dd></div></dl>
        <p>{{ t('guide.farming') }}</p>
        <button class="button" @click="show('rest')"><Moon :size="16" /> {{ t('rest.endDay') }}</button>
      </div>

      <div v-else-if="panel === 'rest'" class="rest-panel">
        <span class="rest-icon"><Moon :size="30" /></span><h3>{{ t('rest.confirm') }}</h3>
        <p>{{ t('rest.details') }}</p>
        <div class="button-row"><button class="button primary" @click="rest"><Moon :size="16" /> {{ t('rest.sleep') }}</button><button class="button" @click="close">{{ t('rest.keepExploring') }}</button></div>
      </div>


      <div v-else-if="panel === 'dialogue' && npc" class="dialogue-panel">
        <div class="dialogue-profile"><img :src="avatar" alt="" :style="{ backgroundColor: npc.color + '33' }" /><div><strong>{{ ct('npcs', npc.id, 'job') }}</strong><p>{{ ct('npcs', npc.id, 'bio') }}</p><span><Heart :size="14" /> {{ t('dialogue.friendship', { count: state.friendships[npc.id] ?? 0 }) }}</span></div></div>
        <blockquote>{{ reply ? translate(reply) : dialogueLine }}</blockquote>
        <div v-if="story && !reply" class="choice-list"><button v-for="(_, index) in story.choices" :key="index" class="button" @click="actDialogue(index)">{{ ct('stories', story.id, 'choices.' + index + '.text') }} <ChevronRight :size="16" /></button></div>
        <div v-if="sideQuests.length" class="subheading"><h3>{{ t('dialogue.requests') }}</h3></div>
        <div v-for="quest in sideQuests" :key="quest.id" class="npc-quest"><strong>{{ ct('quests', quest.id, 'name') }}</strong><p>{{ ct('quests', quest.id, 'description') }}</p><button class="button" @click="report(accept(state, quest.id), true)">{{ t('dialogue.accept') }} <Plus :size="15" /></button></div>
        <button v-if="npc.id === 'nora'" class="button primary" @click="show('shop')"><Coins :size="16" /> {{ t('dialogue.market') }}</button>
      </div>

      <div v-else-if="panel === 'build'">
        <div class="build-toolbar"><span><Grid2X2 :size="16" /> {{ t('build.select') }}</span><button class="button" @click="managing = true; blueprint = ''; close()"><Hammer :size="16" /> {{ t('build.manage') }}</button></div>
        <div class="blueprint-grid"><button v-for="def in state.content.buildings" :key="def.id" class="blueprint" :disabled="def.stage > state.stage" @click="chooseBuild(def.id)">
          <div class="blueprint-picture"><img :src="displayArt(def)" alt="" /></div>
          <span class="blueprint-copy"><strong>{{ ct('buildings', def.id, 'name') }}</strong><small>{{ ct('buildings', def.id, 'description') }}</small><span v-if="def.stage > state.stage" class="soft-tag">{{ t('build.locked', { stage: t('stage.' + def.stage) }) }}</span><span v-else class="build-price">{{ gold(def.price) }} <i /> {{ formatMaterials(def.materials) }}</span></span>
        </button></div>
      </div>

      <div v-else-if="panel === 'manage' && building && buildingDef" class="manage-panel">
        <div class="dialogue-profile"><img :src="displayArt(buildingDef, building.level)" alt="" /><div><strong>{{ t('build.level', { level: building.level, condition: building.condition }) }}</strong><p>{{ ct('buildings', buildingDef.id, 'description') }}</p><small>{{ t('build.running', { upkeep: gold(buildingDef.upkeep * building.level), jobs: buildingDef.jobs * building.level, housing: buildingDef.housing * building.level }) }}</small></div></div>
        <div class="choice-list">
          <button class="button" :disabled="building.level >= 3 || buildingDef.art === 'road'" @click="manage('upgrade')">{{ t('build.upgrade', { price: gold(upgradeCost?.price ?? 0) }) }} <small>{{ upgradeCost ? formatMaterials(upgradeCost.materials) : '' }}</small></button>
          <button class="button" :disabled="building.condition >= 100" @click="manage('repair')">{{ t('build.repair', { price: gold(Math.max(8, Math.ceil(buildingDef.price * (100 - building.condition) / 340))) }) }}</button>
          <button v-if="!building.original && !demolish" class="button danger" @click="demolish = true">{{ t('build.remove') }}</button>
          <div v-if="demolish" class="notice"><strong>{{ t('build.removeQuestion', { building: ct('buildings', buildingDef.id, 'name') }) }}</strong><button class="button danger" @click="manage('remove')">{{ t('build.confirmRemoval') }}</button><button class="button" @click="demolish = false">{{ t('ui.cancel') }}</button></div>
          <button v-if="building.uid === 'homestead'" class="button" @click="show('rest')"><Moon :size="16" /> {{ t('build.rest') }}</button>
          <button v-if="buildingDef.art === 'clinic'" class="button primary" @click="report(valley.visitFacility(building.uid, 'care'), true)"><Heart :size="16" /> {{ t('build.clinic') }}</button>
          <button v-if="buildingDef.art === 'hall'" class="button primary" @click="report(valley.visitFacility(building.uid, 'grant'), true)"><Coins :size="16" /> {{ t('build.grant') }}</button>
        </div>
      </div>

      <div v-else-if="panel === 'shop'">
        <div class="market-controls">
          <div class="segmented"><button v-for="kind in (['buy', 'sell'] as const)" :key="kind" :class="{ selected: tradeType === kind }" @click="tradeType = kind">{{ t('shop.' + kind) }}</button></div>
          <input v-model="shopFilter" type="search" :aria-label="t('shop.filter')" :placeholder="t('shop.find')" />
          <label class="quantity">{{ t('shop.quantity') }}<select v-model.number="tradeQuantity"><option v-for="quantity in (state.stage >= 2 ? [1, 5, 10, 25, 50] : [1, 5, 10])" :key="quantity" :value="quantity">{{ quantity }}</option></select></label>
        </div>
        <div class="market-list"><article v-for="item in storeItems" :key="item.id">
          <img :src="artIcon(item.art)" alt="" /><div><strong>{{ ct('items', item.id, 'name') }}</strong><small>{{ ct('items', item.id, 'description') }}</small></div>
          <button class="button" @click="report(valley.exchange(item.id, tradeQuantity, tradeType), true)">{{ t(tradeType === 'buy' ? 'shop.buyPrice' : 'shop.sellPrice', { price: gold(prices(state, item.id)[tradeType] * tradeQuantity) }) }}</button>
        </article><div v-if="!storeItems.length" class="empty-box">{{ t('shop.empty') }}</div></div>
      </div>

      <div v-else-if="panel === 'bag'">
        <div class="subheading"><h3>{{ t('bag.items') }}</h3><span class="soft-tag">{{ byCount(state.bag) }} / {{ storage(state) }}</span></div>
        <div class="market-list"><article v-for="item in inventory" :key="item.id"><img :src="artIcon(item.art)" alt="" />
          <div><strong>{{ ct('items', item.id, 'name') }} <span class="soft-tag">×{{ state.bag[item.id] }}</span></strong><small>{{ ct('items', item.id, 'description') }}</small></div>
          <button v-if="state.content.crops.some(crop => crop.seed === item.id)" class="button" @click="seedTool(state.content.crops.find(crop => crop.seed === item.id)!.id)">{{ t('bag.equipSeed') }}</button>
          <button v-else-if="item.energy" class="button" @click="report(valley.eat(item.id), true)">{{ t('bag.eat', { energy: item.energy }) }}</button>
        </article></div>
        <div class="subheading"><h3>{{ t('bag.tools') }}</h3></div>
        <div class="bag-tools"><button v-for="entry in tools" :key="entry.id" class="button" @click="chooseTool(entry.id)"><img :src="artIcon(entry.id)" alt="" /> {{ t('tool.' + entry.id) }}</button></div>
      </div>
    </ModalFrame>
  </div>
</template>

