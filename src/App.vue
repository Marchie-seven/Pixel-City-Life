<script setup lang="ts">
import {aboardLine} from './game/systems/rail'
import RailPanel from './components/RailPanel.vue'
import { MINUTE_MS as animalMinute } from './game/systems/clock'
import {animalAt,phase as animalPhase} from './game/systems/animals'
import { computed, defineAsyncComponent, onMounted, onUnmounted, ref, shallowRef, watch, watchEffect } from 'vue'
import { storeToRefs } from 'pinia'
import {
  ArrowRight, Backpack, Bell, BookOpen, ChartNoAxesCombined, Check, ChevronRight, CircleHelp, Cloud, CloudRain,
  CodeXml, Coins, Compass, Expand, FolderOpen, Grid2X2, Hammer, Heart, House, Leaf, LocateFixed, Map as MapIcon,
  Minus, Moon, PanelRightClose, PanelRightOpen, Pause, Play, Plus, RotateCw, Settings2, Snowflake, Sparkles, Sprout, Sun, Users, Volume2, X, Zap,
} from 'lucide-vue-next'
import WorldCanvas from './components/WorldCanvas.vue'
import OpeningScene from './components/OpeningScene.vue'
import GovernancePanel from './components/GovernancePanel.vue'
import IndustryPanel from './components/IndustryPanel.vue'
import BuildingBatch from './components/BuildingBatch.vue'
import { applyPlan, materialLabels, quotePlan, type PlanMode } from './game/systems/planning'
import { leadership, titles } from './game/systems/leadership'
import LocalePicker from './components/LocalePicker.vue'
import { contentT, gameClock, gold, locale, n, settlementName, t, text } from './i18n'
import { msg, type ContentCategory, type DisplayText } from './types/localization'
import MiniMap from './components/MiniMap.vue'
import WorldMap from './components/WorldMap.vue'
import OfficeRoom from './components/OfficeRoom.vue'
import {officeAccess} from './game/systems/municipal'
import ZonePanel from './components/ZonePanel.vue'
import ToolWheel from './components/ToolWheel.vue'
import ResidentPanel from './components/ResidentPanel.vue'
import EmploymentPanel from './components/EmploymentPanel.vue'
import WorksiteSettings from './components/WorksiteSettings.vue'
import HousingDetails from './components/HousingDetails.vue'
import ResearchPanel from './components/ResearchPanel.vue'
import RegionPanel from './components/RegionPanel.vue'
import LeadershipPanel from './components/LeadershipPanel.vue'
import { hasTechnology } from './game/systems/research'
import { debugEnabled, debugRules, developerBuild, effectiveSpeed } from './game/systems/debugRules'
const DeveloperPanel = developerBuild ? defineAsyncComponent(() => import('./components/DeveloperPanel.vue')) : undefined
import ModalFrame from './components/ModalFrame.vue'
import SavePanel from './components/SavePanel.vue'
import InventoryPanel from './components/InventoryPanel.vue'
import MarketPanel from './components/MarketPanel.vue'
import ContentEditor from './components/ContentEditor.vue'
import CityPanel from './components/CityPanel.vue'
import JournalPanel from './components/JournalPanel.vue'
import QuestDetails from './components/QuestDetails.vue'
import TownInbox from './components/TownInbox.vue'
import GuidePanel from './components/GuidePanel.vue'
import TutorialStrip from './components/TutorialStrip.vue'
import { useSession } from './stores/session'
import { ValleyAudio } from './services/audio'
import { mapInk } from './game/art/cartography'
import { artIcon, tools } from './game/art/icons'
import { footprint, rotate, type Orientation } from './game/footprint'
import { actorSprite, buildingSprite } from './game/art/sprites'
import { stageLabel } from './game/systems/leadership'
import { DAYS_PER_SEASON, seasonProgress, dayOfSeason, seasonOf, yearOf } from './game/systems/calendar'
import { listingPrice } from './game/systems/residentEconomy'
import { constructionMinutes, constructionMissing } from './game/systems/construction'
import { buildCostCheck, cityStats, findBuilding, stages, upgradeQuote } from './game/systems/economy'
import { accept, available, claim, progress, readyToSubmit } from './game/systems/narrative'
import { trackedTargets, type EdgeMarker, type QuestMarker } from './game/systems/questGuide'
import { advanceTutorial, startTutorial, tutorialSteps } from './game/systems/tutorial'
import { recordNotice } from './game/systems/notices'
import { noticeText } from './game/systems/noticeText'
import type { SceneHooks } from './game/scenes/ValleyScene'
import { buildingAt, propAt, REGIONS } from './game/world'
import type { BuildingDef, Content, Interaction, Outcome, Point, Speed, Tool } from './types/game'

type Panel = 'office' | 'administration' | 'animal' | '' | 'menu' | 'bag' | 'build' | 'shop' | 'journal' | 'events' | 'city' | 'ledger' | 'saves' | 'settings' | 'map' | 'editor' | 'help' | 'dialogue' | 'manage' | 'rest' | 'inbox' | 'residents' | 'employment' | 'research' | 'region' | 'leadership' | 'pause' | 'developer' | 'industry' | 'policies' | 'bulk' | 'zones'
import { prosperity } from './game/systems/prosperity'
import { version } from '../package.json'
const game = useSession()
const { state, valley, epoch, ready, intro, status, settings } = storeToRefs(game)
type MenuPage = { id: number; name: Exclude<Panel, ''>; journal: string; guide: string; questMap: boolean; teleport: boolean; site?: string }
const menu = ref<MenuPage[]>([])
const panel = computed<Panel>(() => menu.value.at(-1)?.name ?? '')
let menuId = 0
const tool = computed(() => state.value.equippedTool)
const blueprint = ref('')
const commissioned = computed(() => !debugEnabled(state.value, 'instantBuild'))
const orientation = ref<Orientation>(0)
let failedPlacement: Point | undefined
function rotateBuild() { orientation.value = rotate(orientation.value); failedPlacement = undefined }
const planning = ref<PlanMode>()
const planKind = ref('road')
const roadSurface=computed(()=>planKind.value.split(':')[0])
const configurableRoad=computed(()=>planning.value==='road' && ['road','stone-road','brick-road','town-lamps'].includes(roadSurface.value))
const planPoints = ref<Point[]>([])
const confirmingBatch = ref(false)
const draft = computed(() => {
  void miniTick.value
  return planning.value && planPoints.value.length ? quotePlan(valley.value, planning.value, planPoints.value, planKind.value, commissioned.value) : undefined
})
function planMode(mode: PlanMode, kind = 'road') {
  cancelBuild(); close(); planning.value = mode; planKind.value = kind
}
function commitPlan() {
  if (!planning.value || !draft.value?.outcome.ok) return
  const outcome = applyPlan(valley.value, planning.value, planPoints.value, planKind.value, commissioned.value)
  if (outcome.ok) planPoints.value = []
  report(outcome, true)
}
const mayorPlaying=ref(false)
// The trip is transient. Only the existing appointment action can grant a title.
const cityFilm = shallowRef<typeof import('./cinema/CityFilm.vue').default>()
const trip = ref<'' | 'story' | 'preview'>('')
const cityArrived = ref(false)
const filmError = ref(false)
async function travel(mode: 'story' | 'preview') {
  if (trip.value || mayorPlaying.value || intro.value || (mode === 'preview' && !developerBuild)) return
  trip.value = mode
  filmError.value = false
  if (!cityFilm.value) {
    try { cityFilm.value = (await import('./cinema/CityFilm.vue')).default }
    catch { filmError.value = true }
  }
}
function returnFromCity() {
  if (trip.value === 'story') cityArrived.value = true
  trip.value = ''
}
watch(trip, mode => {
  keys.clear()
  audio.cinematic(!!mode || intro.value || mayorPlaying.value, settings.value)
})
const movie=ref<HTMLIFrameElement>()
function promotionMessage(event:MessageEvent){
  if(mayorPlaying.value && event.origin===location.origin && event.source===movie.value?.contentWindow && event.data==='mayor-complete') mayorPlaying.value=false
}
watch(mayorPlaying,(on,previous)=>{
  if(on){ close(); cancelBuild(); toast.value=undefined }
  if(previous && !on && state.value.departing){
    close()
    void game.arrive()
  }
  keys.clear()
  audio.cinematic(on || !!trip.value || intro.value,settings.value)
})
function finishIntro() { intro.value = false; keys.clear(); audio.cinematic(false, settings.value) }
const managing = ref(false)
const target = ref<Interaction>()
const talkId = ref('')
const reply = ref<DisplayText>()
const detail = ref('')
const buildingAction = ref<'upgrade' | 'remove' | ''>('')
const miniTick = ref(0)
const animalId=ref(0)
const animal=computed(()=>{void miniTick.value;return state.value.ecology?.animals.find(a=>a.id===animalId.value)})
const animalHome=computed(()=>state.value.buildings.find(b=>b.uid===animal.value?.pen))
const questMarkers = ref<QuestMarker[]>([])
const directionHint = ref<EdgeMarker>()
const unreadNotices = ref(0)
const journalFocus = ref('')
const guideSection = ref('controls')
const declined = ref<string[]>([])
const frameRate = ref(0)
const frameMs = ref(0)
const developerErrors = ref<string[]>([])
const developerOptions = computed(() => { void miniTick.value; return debugRules(state.value) })
const displaySpeed = computed(() => { void miniTick.value; return effectiveSpeed(state.value) })
const tradeLocked = ref(false)
const wheel = ref(false)
let tradeTimer: ReturnType<typeof setTimeout> | undefined
const toast = ref<Outcome>()
const rewardToast = computed(() => typeof toast.value?.text === 'object' && 'key' in toast.value.text && toast.value.text.key === 'feedback.questCompleted')
const keys = new Set<string>()
const audio = new ValleyAudio()
const season = computed(() => seasonOf(state.value.day))
const stats = computed(() => { void miniTick.value; return cityStats(state.value) })
const ct = (category: ContentCategory, id: string, path: string) => contentT(state.value.content, category, id, path)
const translate = (value?: DisplayText) => text(value, state.value.content)
const officeDoor=computed(()=>{
  void miniTick.value
  const s=state.value
  if(s.rank<2||s.departing||panel.value||blueprint.value||planning.value)return
  return s.buildings.find(b=>(b.kind==='town-council'||b.kind==='hall')&&officeAccess(s,b.uid))?.uid
})
const valleyName = computed(() => settlementName(state.value.realm?.places.find(p=>p.id===state.value.realm?.office)?.name??state.value.name))
const currentStage = computed(() => t(stageLabel(state.value.stage, state.value.rank)))
const seasonLabel = computed(() => t('season.' + season.value))
watchEffect(() => { document.title = t('meta.title', { name: valleyName.value }) })
const activeQuest = computed(() => state.value.content.quests.find(q => q.id === state.value.trackedQuest && state.value.quests[q.id]?.status === 'active'))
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
const sideQuests = computed(() => state.value.content.quests.filter(quest => quest.giver === npc.value?.id && !declined.value.includes(quest.id)
  && (available(state.value, quest) || state.value.quests[quest.id]?.status === 'active')))
const homestead = computed(() => state.value.buildings.find(entry => entry.uid === 'homestead'))
const building = computed(() => { void miniTick.value; return state.value.buildings.find(b => b.uid === detail.value) })
const orders = computed(() => { void miniTick.value; return state.value.buildings.filter(b => b.construction) })
const constructionStatus = computed(() => {
  void miniTick.value
  const site = building.value, order = site?.construction
  if (!site || !order) return
  return { order, percent: Math.floor(100 * order.progress / order.required), missing: constructionMissing(state.value, order),
    crew: valley.value.residents.crewSize(site) }
})
const buildingDef = computed(() => building.value && findBuilding(state.value, building.value.kind))
const upgradeCost = computed(() => buildingDef.value && building.value ? upgradeQuote(buildingDef.value, building.value.level) : undefined)
function lockedByScience(def: BuildingDef) { void miniTick.value; return !debugEnabled(state.value, 'ignoreLocks') && def.technology && !hasTechnology(state.value, def.technology) }
function lockedByStage(def: BuildingDef) { void miniTick.value; return !debugEnabled(state.value, 'ignoreLocks') && def.stage > state.value.stage }
const planFilter = ref<'all'|'town'|'roads'>('all')
watch(panel, page => { if(page !== 'build') planFilter.value = 'all' })
const townScore = computed(() => { void miniTick.value; return prosperity(state.value,valley.value.transport).score })
function civicLock(def: BuildingDef) {
  if (debugEnabled(state.value,'ignoreLocks')) return ''
  if (def.office && state.value.rank < def.office) return t('alpha.officeGate',{ title:t('living.rank.'+titles[def.office].id) })
  if (def.prosperity && townScore.value < def.prosperity) return t('alpha.scoreGate',{ score:def.prosperity, current:townScore.value })
  return ''
}
function constructionHint(def: BuildingDef) {
  if (civicLock(def)) return civicLock(def)
  if (lockedByScience(def)) return t('living.buildResearch', { technology: t('living.tech.' + def.technology) })
  if (lockedByStage(def)) {
    const goal = stages[def.stage]
    return t('phase.lockedStage', { stage: t('stage.' + def.stage), population: n(goal.population) })
  }
  const checked = buildCostCheck(state.value, def.price, def.materials)
  return checked.ok ? ct('buildings', def.id, 'description') : translate(checked.text)
}
const expansionPanels = ['residents', 'employment', 'research', 'region', 'leadership', 'pause']
const stationTitle=computed(()=>state.value.realm?.places.find(p=>p.station===building.value?.uid&&!!p.station)?.name)
const modalHeading = (name: Panel) => name==='manage'&&stationTitle.value?stationTitle.value+'站':name==='office'?'政府办公楼':name==='administration'?'行政全图':name === 'dialogue' && npc.value ? ct('npcs', npc.value.id, 'name') : name === 'manage' && buildingDef.value ? building.value?.name || ct('buildings', buildingDef.value.id, 'name') : t(expansionPanels.includes(name) ? 'living.' + name : (['industry', 'policies', 'bulk'].includes(name)) ? 'alpha.' + name : name === 'developer' ? 'dev.title' : name === 'inbox' ? 'notice.title' : name === 'zones' ? 'panel.zones' : 'p.' + (name || 'menu'))
const art = new Map<string, string>()
const avatar = computed(() => npc.value ? actorSprite('down', 0, npc.value.color, false, npc.value.id).toDataURL() : '')
const editingInventory = ref(false)
const cancelInventory = ref(0)
function transact(id: string, quantity: number, direction: 'buy' | 'sell') {
  if (tradeLocked.value) return
  const value = valley.value.exchange(id, quantity, direction)
  report(value, true)
  if (value.ok) {
    tradeLocked.value = true
    tradeTimer = setTimeout(() => { tradeLocked.value = false }, 280)
  }
}
function toggleWheel() { keys.clear(); wheel.value = !wheel.value }
function touchMove(event: PointerEvent, key: string) {
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  keys.add(key)
}
const highlightedCrop = computed(() => state.value.content.crops.find(crop => crop.id === state.value.selectedCrop))
const coords = computed(() => { void miniTick.value; return [Math.floor(state.value.player.x), Math.floor(state.value.player.y)] })
let toastTimer: ReturnType<typeof setTimeout> | undefined
let autosave: ReturnType<typeof setInterval> | undefined
let lastMinute = -1
let lastDay = -1
let latestNotice = ''
let latestTutorial = ''

function displayArt(def: BuildingDef, level = 1, facing: Orientation = 0) {
  const { width, height } = footprint(def, facing)
  const key = [def.id, def.art, width, height, level, facing].join('-')
  let source = art.get(key)
  if (!source) { source = buildingSprite(def.art, width, height, level, def.id, facing).toDataURL(); art.set(key, source) }
  return source
}
function formatMaterials(resources: Record<string, number>) {
  return Object.entries(resources).map(([id, count]) => t('ui.amount', { count: n(count), name: ct('items', id, 'name') || id })).join(' · ')
}
function report(value: Outcome, dirty = false) {
  const code = typeof value.text === 'object' && 'key' in value.text ? value.text.key : ''
  const emptySupplies = !value.ok && ['feedback.needMaterials', 'feedback.moreSeeds', 'feedback.storageFull'].includes(code)
  if (emptySupplies) recordNotice(state.value, 'supplies')
  if (value.ok && dirty || emptySupplies) game.dirty()
  toast.value = value
  if (rewardToast.value) audio.reward()
  else audio.ping(value.ok)
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { toast.value = undefined }, 3200)
}
function show(next: Exclude<Panel, ''>, questMap = false, teleport = false, site?: string) {
  keys.clear()
  wheel.value = false
  if (next === 'saves' && game.testing) next = 'developer'
  if (panel.value === next) return
  menu.value.push({ id: ++menuId, name: next, journal: journalFocus.value, guide: guideSection.value, questMap, teleport, site })
  if (next === 'inbox') unreadNotices.value = 0
  if (next === 'city' && state.value.tutorial.status === 'active' && tutorialSteps[state.value.tutorial.step]?.id === 'town') {
    state.value.counters.townViewed = (state.value.counters.townViewed ?? 0) + 1
    advanceTutorial(state.value)
    game.dirty()
  }
}
function close() {
  keys.clear()
  wheel.value = false
  buildingAction.value = ''
  confirmingBatch.value = false
  editingInventory.value = false
  menu.value = []
}
function back() {
  keys.clear()
  buildingAction.value = ''
  confirmingBatch.value = false
  editingInventory.value = false
  menu.value.pop()
}
function toggleDeveloper() {
  if (!developerBuild) return
  const index = menu.value.findIndex(page => page.name === 'developer')
  if (index >= 0) { menu.value.splice(index); keys.clear() }
  else show('developer')
}
function logDeveloperError(error: string) {
  if (developerBuild && game.testing) developerErrors.value = [...developerErrors.value.slice(-29), error.slice(0, 500)]
}
function onGameError(event: ErrorEvent) { logDeveloperError(event.message) }
function onGameRejection(event: PromiseRejectionEvent) { logDeveloperError(String(event.reason)) }
function escape() {
  keys.clear()
  if (intro.value) { finishIntro(); return }
  if (panel.value === 'bag' && editingInventory.value) { cancelInventory.value++; return }
  if (panel.value === 'bulk' && confirmingBatch.value) { confirmingBatch.value = false; return }
  if (planning.value) { cancelBuild(); return }
  if (panel.value === 'manage' && buildingAction.value) { buildingAction.value = ''; return }
  if (blueprint.value || managing.value && !panel.value) { cancelBuild(); return }
  if (wheel.value) { wheel.value = false; return }
  if (panel.value) { back(); return }
  show('pause')
}
function openGuide(section = 'controls') { guideSection.value = section; show('help') }
function openJournal(id = '') { journalFocus.value = id; show('journal') }
function trackQuest(id: string | null) {
  state.value.trackedQuest = id && state.value.quests[id]?.status === 'active' ? id : null
  questMarkers.value = trackedTargets(state.value, valley.value.world, valley.value.actors)
  directionHint.value = undefined
  game.dirty()
}
function locateQuest(id: string) { trackQuest(id); show('map', true) }
function tutorial(status: 'active' | 'skipped') {
  state.value.tutorial = startTutorial(state.value, status)
  if (status === 'active') { game.updateSetting('tips', true); close() }
  game.dirty()
}
function questOffer(id: string) {
  const result = accept(state.value, id)
  if (result.ok) { trackQuest(id); valley.value.refresh() }
  report(result, true)
}
function turnIn(id: string) {
  const result = claim(state.value, id, talkId.value)
  if (result.ok) valley.value.refresh()
  report(result, true)
}
function chooseTool(next: Tool) { state.value.equippedTool = next; game.dirty(); cancelBuild(); close() }
function chooseBuild(id: string) {
  if (findBuilding(state.value, id)?.art === 'road') { planMode('road', id); return }
  orientation.value = 0; failedPlacement = undefined
  blueprint.value = id
  managing.value = false
  close()
  report({ ok: true, text: msg('feedback.buildGuide') })
}
function cancelBuild() {
  const placement = blueprint.value
  orientation.value = 0; failedPlacement = undefined
  blueprint.value = ''; managing.value = false; planning.value = undefined; planPoints.value = []
  if (placement) toast.value = undefined
}
function zoom(amount: number) {
  game.updateSetting('zoom', Math.max(.62, Math.min(1.55, Math.round((settings.value.zoom + amount * .13) * 100) / 100)))
}
function changeSpeed(speed: Speed, normalButton = false) {
  const rules = debugRules(state.value)
  if (rules && speed && normalButton) rules.rate = undefined
  valley.value.setSpeed(speed); game.dirty()
}
function talk(id: string) {
  if (!state.value.content.npcs.some(entry => entry.id === id)) return
  cancelBuild()
  talkId.value = id
  declined.value = []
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
  if (def?.art==='hall'&&officeAccess(state.value,found.uid)){openBuilding(found.uid); show('office',false,false,found.uid);return}
  if (def?.art === 'market' && !found.construction) { show('shop'); return }
  if (found.uid === 'homestead') { show('rest', false, false, found.uid); return }
  openBuilding(found.uid)
}
function openBuilding(uid: string) { detail.value = uid; buildingAction.value = ''; show('manage') }
function manage(action: 'repair' | 'upgrade' | 'remove') {
  const outcome = valley.value.manage(detail.value, action)
  if (outcome.ok) { buildingAction.value = ''; if (action === 'remove') close() }
  report(outcome, true)
}
function useTile(point: Point) {
  if (panel.value || mayorPlaying.value || trip.value || intro.value) return
  if (blueprint.value) {
    const valleyNow = valley.value
    if (failedPlacement?.x === point.x && failedPlacement.y === point.y && !valleyNow.placement(blueprint.value, point.x, point.y, true, orientation.value, commissioned.value).ok) {
      rotateBuild()
      report({ ok: true, text: msg('district.rotated') })
      return
    }
    const outcome = valleyNow.build(blueprint.value, point.x, point.y, orientation.value, commissioned.value)
    failedPlacement = outcome.ok ? undefined : point
    report(outcome, true)
    return
  }
  const found = buildingAt(state.value, point.x, point.y)
  if (managing.value) {
    if (found) openBuilding(found.uid)
    else report({ ok: false, text: msg('feedback.inspectGuide') })
    return
  }
  if (tool.value !== 'hand') { report(valley.value.useTool(tool.value, point), true); return }
  const player = state.value.player
  const nearby = Math.hypot(point.x + .5 - player.x, point.y + .5 - player.y) < 3
  const actor = Object.entries(valley.value.actors).filter(([id, value]) => !state.value.residents[id]?.journey?.aboard && Math.hypot(value.x - point.x - .5, value.y - point.y - .5) < .88)
    .sort(([, a], [, b]) => Math.hypot(a.x - point.x - .5, a.y - point.y - .5) - Math.hypot(b.x - point.x - .5, b.y - point.y - .5))[0]
  if(!found&&!actor){
    const s=state.value
    const a=animalAt(s,point,s.day*1440+s.minute+s.clockCarry/animalMinute)
    if(a){animalId.value=a.id;show('animal');return}
  }
  if (found?.kind==='town-council'&&state.value.realm?.transfer){show('leadership');return}
  if(found?.kind.startsWith('town-rail-')){
    const local=state.value.realm?.places.find(p=>{
      const station=p.station&&state.value.buildings.find(b=>b.uid===p.station)
      return station&&point.x>=station.x-15&&point.x<station.x+10&&point.y>=station.y-3&&point.y<station.y+3
    })
    if(local?.station){openBuilding(local.station);return}
  }
  if(found?.kind==='town-rail-station'||found?.kind==='rail'){openBuilding(found.uid);return}
  if(found && officeAccess(state.value,found.uid)){openBuilding(found.uid);show('office',false,false,found.uid);return}
  if (nearby && actor) { talk(actor[0]); return }
  if (nearby && found) { interact({ type: 'building', id: found.uid, name: '', ...point }); return }
  if (propAt(valley.value.world, state.value, point.x, point.y)?.kind === 'berry') report(valley.value.useTool('hand', point), true)
  else if (found || actor) report({ ok: false, text: msg('feedback.interactCloser') })
}
function useFacing() {
  if(tool.value==='hand'&&!blueprint.value&&!managing.value){
    const hall=state.value.buildings.find(b=>(b.kind.endsWith('town-council')||b.kind==='hall')&&officeAccess(state.value,b.uid))
    if(hall){openBuilding(hall.uid);show('office',false,false,hall.uid);return}
  }
  const near = valley.value.near() ?? valley.value.near(target.value)
  if (tool.value === 'hand' && near && !blueprint.value && !managing.value) interact(near)
  else useTile(valley.value.faceTile())
}
function seedTool(id: string) { state.value.selectedCrop = id; chooseTool('seeds'); game.dirty() }
function rest() {
  const result = valley.value.nextDay()
  if (result.ok) close()
  report(result, true)
}
function fullscreen() {
  try {
    const transition = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
    void transition?.catch(() => report({ ok: false, text: msg('feedback.noFullscreen') }))
  } catch { report({ ok: false, text: msg('feedback.noFullscreen') }) }
}
function keyDown(event: KeyboardEvent) {
  if (trip.value) {
    if (event.key === 'Escape' && !event.repeat) returnFromCity()
    return
  }
  if(mayorPlaying.value){ if(event.key==='Escape') mayorPlaying.value=false; return }
  audio.start()
  const key = event.key.toLowerCase()
  if (key==='e' && panel.value==='office'&&!event.repeat){close();return}
  if (key === 'escape' && !event.isComposing) {
    event.preventDefault()
    if (!event.repeat) escape()
    return
  }
  if (intro.value) return
  if (developerBuild && key === 'f8' && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey) { event.preventDefault(); toggleDeveloper(); return }
  if (event.target instanceof HTMLElement && (event.target.isContentEditable || ['INPUT', 'SELECT', 'TEXTAREA'].includes(event.target.tagName))) return
  if (!event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey && key === 'f1') { event.preventDefault(); openGuide(); return }
  if (panel.value) return
  if (wheel.value) {
    if (key === 't' && !event.repeat) { event.preventDefault(); toggleWheel() }
    else if (!event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey && /^[1-7]$/.test(key)) { event.preventDefault(); chooseTool(tools[Number(key) - 1].id) }
    return
  }
  if (['w', 'a', 's', 'd', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown'].includes(key)) {
    event.preventDefault(); keys.add(key); return
  }
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return
  if (/^[1-7]$/.test(key)) chooseTool(tools[Number(key) - 1].id)
  else if (key === 'r' && blueprint.value) { event.preventDefault(); rotateBuild() }
  else if (key === 't') { event.preventDefault(); toggleWheel() }
  else if (key === 'e') useFacing()
  else if (key === 'b') show('build')
  else if (key === 'i') show('bag')
  else if (key === 'j') openJournal()
  else if (key === 'm') show('map')
  else if (event.code === 'Space' && (!(event.target instanceof HTMLButtonElement) || event.target.closest('.time-buttons'))) {
    event.preventDefault(); changeSpeed(state.value.speed ? 0 : state.value.resumeSpeed)
  }
}
function keyUp(event: KeyboardEvent) { keys.delete(event.key.toLowerCase()) }
function blur() { keys.clear() }
function unlockAudio() { if (!trip.value && !mayorPlaying.value && !intro.value) audio.start() }
function rememberVisibility() { if (document.visibilityState === 'hidden') { keys.clear(); void game.save() } }
const appointmentOffer=ref(false)
let nextOfficeCheck=0
function reportView(next: Interaction | undefined, fps: number, markers: QuestMarker[], direction?: EdgeMarker, elapsed = 0) {
  miniTick.value++
  if(state.value.rank===1&&state.value.realm&&!state.value.departing&&performance.now()>=nextOfficeCheck){
    nextOfficeCheck=performance.now()+1500
    appointmentOffer.value=leadership(state.value,valley.value.transport).eligible
  }
  frameMs.value = elapsed
  const construction = debugRules(state.value)
  if (construction?.constructionResult) { report(construction.constructionResult, true); construction.constructionResult = undefined }
  if (markers.length || questMarkers.value.length) questMarkers.value = markers
  directionHint.value = direction
  if (Math.abs(frameRate.value - fps) > 2) frameRate.value = Math.round(fps)
  if (target.value?.id !== next?.id) target.value = next
  if (lastMinute !== state.value.minute || lastDay !== state.value.day) {
    if (lastDay !== -1 && lastDay !== state.value.day) game.dirty()
    else game.refresh()
    lastMinute = state.value.minute
    lastDay = state.value.day
  }
  const notice = state.value.notices.at(-1)
  const noticeKey = notice ? JSON.stringify(notice) : ''
  if (noticeKey !== latestNotice) {
    if (notice && panel.value !== 'inbox') unreadNotices.value = Math.min(72, unreadNotices.value + 1)
    if (notice && !toast.value && !panel.value && notice.kind !== 'supplies') report({ ok: notice.kind !== 'finance', text: noticeText(notice) })
    latestNotice = noticeKey
  }
  const tutorialKey = state.value.tutorial.status + ':' + state.value.tutorial.step
  if (tutorialKey !== latestTutorial) {
    if (latestTutorial) game.dirty()
    latestTutorial = tutorialKey
  }
}
const plannedCells=computed(()=>draft.value && (draft.value.lane||draft.value.width>1)
  ? [...draft.value.effective,...draft.value.invalid] : planPoints.value)
const hooks = computed<SceneHooks>(() => ({
  valley: valley.value, use: useTile, cancel: cancelBuild, plan: points => { planPoints.value = points },
  selection: () => ({ points: plannedCells.value, valid: !!draft.value?.outcome.ok, invalid: draft.value?.invalid ?? [] }), zoom, view: reportView, translate, language: () => locale.value,
  input: () => ({ x: Number(keys.has('d') || keys.has('arrowright')) - Number(keys.has('a') || keys.has('arrowleft')),
    y: Number(keys.has('s') || keys.has('arrowdown')) - Number(keys.has('w') || keys.has('arrowup')) }),
  mode: () => ({ tool: tool.value, building: blueprint.value, commissioned: commissioned.value, orientation: orientation.value, manage: managing.value, zoom: settings.value.zoom, planning: planning.value, bridgeOnly: planKind.value==='timber-deck', suspended: mayorPlaying.value || !!trip.value || intro.value || !!panel.value || game.switchingTest, livePanel: !mayorPlaying.value && !trip.value && !intro.value && !game.switchingTest && (panel.value === 'research' || panel.value === 'residents' || panel.value === 'industry' || panel.value === 'manage' && (!!building.value?.construction||building.value?.kind==='town-rail-station') || panel.value === 'developer' && game.testing), quality: settings.value.quality }),
}))
watch(settings, next => audio.cinematic(intro.value || !!trip.value || mayorPlaying.value, next), { deep: true, immediate: true })
watch(intro, playing => { audio.cinematic(playing, settings.value); if (playing) keys.clear() })
watch(epoch, () => {
  appointmentOffer.value=false;nextOfficeCheck=0
  mayorPlaying.value=!!state.value.departing
  trip.value = ''
  cityArrived.value = false
  if(menu.value.some(p=>p.name==='office'))close()
  if (!game.testing) developerErrors.value = []
  cancelBuild()
  questMarkers.value = []
  directionHint.value = undefined
  const notice = state.value.notices.at(-1)
  latestNotice = notice ? JSON.stringify(notice) : ''
  latestTutorial = state.value.tutorial.status + ':' + state.value.tutorial.step
  unreadNotices.value = 0
})
onMounted(() => {
  window.addEventListener('message',promotionMessage)
  window.addEventListener('keydown', keyDown)
  if (developerBuild) { window.addEventListener('error', onGameError); window.addEventListener('unhandledrejection', onGameRejection) }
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
  clearTimeout(tradeTimer)
  window.removeEventListener('message',promotionMessage)
  window.removeEventListener('keydown', keyDown)
  if (developerBuild) { window.removeEventListener('error', onGameError); window.removeEventListener('unhandledrejection', onGameRejection) }
  window.removeEventListener('keyup', keyUp)
  window.removeEventListener('blur', blur)
  window.removeEventListener('pointerdown', unlockAudio)
  document.removeEventListener('visibilitychange', rememberVisibility)
  audio.stop()
})
</script>


<template>
  <div class="app-shell" :inert="!!trip">
    <header class="site-header">
      <div class="header-inner">
        <button class="brand" :aria-label="t('nav.brand')" @click="show('menu')">
          <img :src="'./assets/valley.png'" alt="" />
          <span><strong>{{ t('meta.brand') }}</strong><small>{{ t('alpha.edition', { version: 'v' + version }) }}</small></span>
        </button>
        <nav class="nav-tabs" :aria-label="t('nav.menus')">
          <button :class="{ active: !panel || !['city', 'ledger', 'journal', 'events'].includes(panel) }" @click="close"><Compass :size="17" /> {{ t('nav.explore') }}</button>
          <button :class="{ active: panel === 'city' || panel === 'ledger' }" @click="show('city')"><House :size="17" /> {{ t('p.city') }}</button>
          <button :class="{ active: panel === 'journal' || panel === 'events' }" @click="openJournal()"><BookOpen :size="17" /> {{ t('nav.journal') }}</button>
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
        <div><div class="eyebrow region-label"><Leaf :size="13" /> {{ t('hud.district') }}</div><h1>{{ valleyName }}</h1><button class="office-chip" @click="show('leadership')">{{ t('living.rank.' + titles[state.rank].id) }}</button></div>
        <div class="heading-right">
          <div class="hud-chip"><span class="hud-icon gold"><Coins :size="20" /></span><div><small>{{ t('hud.treasury') }}</small><strong>{{ n(state.gold) }} <em>{{ t('hud.goldUnit') }}</em></strong></div></div>
          <div class="hud-chip energy-chip"><span class="hud-icon energy"><Zap :size="19" /></span><div><small>{{ t('hud.stamina') }}</small><strong>{{ state.player.energy }}<em> / 100</em></strong><span class="energy-meter"><i :style="{ width: state.player.energy + '%' }" /></span></div></div>
          <div class="hud-chip"><span class="hud-icon residents"><Users :size="19" /></span><div><small>{{ t('hud.residents') }}</small><strong>{{ state.population }}<em> / {{ stats.housing }}</em></strong></div></div>
        </div>
      </section>

      <div v-if="game.testing" class="test-banner"><strong>{{ t('dev.active') }}</strong><button class="button" @click="toggleDeveloper">{{ t('dev.title') }} · F8</button><button class="button" :disabled="game.switchingTest" @click="game.leaveTest().then(outcome => report(outcome))">{{ t('dev.exitMode') }}</button></div>
      <div class="game-layout" :class="{ 'rail-hidden': !settings.rail, onboard: settings.tips && state.tutorial.status === 'active' }">
        <section class="game-column" :aria-label="t('hud.gameTools')">
          <div class="map-frame" :class="{ 'build-mode': blueprint || managing || planning }">
            <WorldCanvas v-if="ready" :key="epoch" :hooks="hooks" :film="!!trip || mayorPlaying" />
            <div v-else class="map-loading"><Sprout :size="24" /> {{ t('hud.loading') }}</div>
            <div class="map-time" :class="{ 'clock-stopped': !state.speed }">
              <component :is="weatherIcon" :size="23" role="img" :aria-label="t('weather.' + state.weather)" />
              <div><span>{{ t('hud.date', { year: yearOf(state.day), day: seasonDay, season: seasonLabel.toLocaleUpperCase(locale) }) }}</span><progress class="season-progress" :title="t('hud.seasonLength', { length: DAYS_PER_SEASON })" :aria-label="t('hud.seasonLength', { length: DAYS_PER_SEASON })" :value="seasonProgress(state.day, state.minute)" max="1" /><strong>{{ gameClock(state.minute) }}</strong><small class="clock-state">{{ t('weather.' + state.weather) }} · {{ state.speed ? t('clock.running', { speed: displaySpeed }) : t('clock.paused') }}</small></div>
            </div>
            <button v-if="state.rail?.aboard" class="button" style="position:absolute;bottom:10px;left:35%;z-index:6" @click="openBuilding(state.realm!.places.find(p=>p.id===aboardLine(state)?.stops[aboardLine(state)!.index])!.station!)">{{aboardLine(state)?.path.length?'乘车中':'候车中'}} · 查看线路</button>
            <button v-if="officeDoor" class="button" style="position:absolute;bottom:68px;left:42%;z-index:5" @click="show('office',false,false,officeDoor)">进入镇长办公室 · E</button>
            <button v-if="state.rank===1 && !state.departing && (state.realm?.transfer||appointmentOffer)" class="button" style="position:absolute;top:8px;left:30%;z-index:5" @click="show('leadership')">{{state.realm?.transfer?'继续赴任 · 专车接送':'收到镇长任命 · 查看任命书'}}</button>
            <div class="map-buttons">
              <button :title="t('hud.zoomIn')" :aria-label="t('hud.zoomIn')" @click="zoom(1)"><Plus :size="17" /></button>
              <button :title="t('hud.zoomOut')" :aria-label="t('hud.zoomOut')" @click="zoom(-1)"><Minus :size="17" /></button>
              <button :title="t('hud.fullscreen')" :aria-label="t('hud.fullscreen')" @click="fullscreen"><Expand :size="16" /></button>
              <button :title="t(settings.rail ? 'hud.railHide' : 'hud.railShow')" :aria-label="t(settings.rail ? 'hud.railHide' : 'hud.railShow')" :aria-expanded="settings.rail" @click="game.updateSetting('rail', !settings.rail)"><component :is="settings.rail ? PanelRightClose : PanelRightOpen" :size="16" /></button>
            </div>
            <div v-if="planning" class="plan-toolbar" :class="{ 'dirt-toolbar': configurableRoad }">
              <div class="road-width" v-if="configurableRoad">
                <strong>{{ct('buildings',roadSurface,'name')}} · {{t('ops.width')}}</strong>
                <div class="road-width-options">
                <button v-for="(kind,i) in [roadSurface,roadSurface+':2',roadSurface+':3']" :key="kind" class="button" :class="{primary:planKind===kind}" :aria-pressed="planKind===kind" @click="planKind=kind">{{t('ops.tiles',{n:i+1})}}</button>
                </div>
                <small>{{planPoints.length?t('ops.routeLength',{n:planPoints.length}):t('ops.widthHint')}}</small>
              </div>
              <div class="plan-actions">
              <div v-if="planKind.startsWith('wide-')"><button class="button" @click="planKind=planKind==='wide-right'?'wide-left':'wide-right'">{{t('ops.widen')}} · {{t(planKind==='wide-right'?'ops.right':'ops.left')}}</button><small>{{t('ops.side')}}</small></div>
              <div v-else><strong>{{ planKind==='rail'?'铺设铁路 · 河流自动架桥':t('alpha.mode.' + planning) }}</strong><small>{{ t('alpha.dragHint') }} {{planning==="road"?"· Shift 锁直线 · Alt 自由绘制":""}} · {{ t('district.cancelBuild') }}</small></div>
              <div v-if="draft"><strong>{{ t('alpha.planQuote', { count: draft.effective.length, cost: gold(draft.cost), energy: draft.energy }) }}</strong>
                <small v-if="draft.bridgeLength">{{ t('projects.bridge', { length: draft.bridgeLength }) }}</small>
                <small v-if="draft.staged">{{ t('v041.roadCommission') }}</small>
                <small v-if="planning === 'till' && draft.invalid.length" class="plan-skipped"><i aria-hidden="true">×</i> {{ t('clearing.skipped', { count: draft.invalid.length }) }}</small>
                <small v-if="draft.recovery.discarded">{{ t('clearing.overflowQuote', draft.recovery) }}</small>
                <small v-else-if="draft.clearing.wood">{{ t('clearing.woodQuote', { wood: draft.clearing.wood }) }}</small>
                <small v-if="Object.keys(draft.materials).length">{{ materialLabels(state, draft.materials).map(translate).join(' · ') }}</small>
                <small v-if="!draft.outcome.ok">{{ translate(draft.outcome.text) }}</small></div>
              <button class="button primary" :disabled="!draft?.outcome.ok" @click="commitPlan">{{ t('alpha.applyPlan') }}</button>
              </div>
              <button class="icon-button" :aria-label="t('hud.exitBuild')" @click="cancelBuild"><X :size="16" /></button>
            </div>
            <div v-else-if="blueprint || managing" class="map-mode" :data-orientation="blueprint ? orientation : undefined">
              <Hammer :size="16" /><span>{{ managing ? t('build.inspect') : t('build.placing', { building: ct('buildings', blueprint, 'name') }) }}</span><kbd class="cancel-placement-key">{{ t('district.cancelBuild') }}</kbd>
              <button v-if="blueprint" :title="t('district.rotate')" :aria-label="t('district.rotate')" @click="rotateBuild"><RotateCw :size="15" /></button>
              <button :title="t('hud.exitBuild')" :aria-label="t('hud.exitBuild')" @click="cancelBuild"><X :size="16" /></button>
            </div>
            <button v-else-if="tool === 'hand' && target && !panel" class="interaction-hint" @click="useFacing"><kbd>E</kbd> {{ translate(target.name) }}</button>
            <button v-if="directionHint && !panel" class="quest-arrow" :style="{ left: directionHint.x + '%', top: directionHint.y + '%' }"
              :title="t('marker.arrow', { name: translate(directionHint.name), distance: t('marker.distance', { count: directionHint.distance }) })" @click="show('map')">
              <span class="quest-needle" :style="{ transform: 'rotate(' + directionHint.angle + 'deg)' }" aria-hidden="true">➜</span>
              {{ t('marker.distance', { count: directionHint.distance }) }}
            </button>
            <TutorialStrip v-if="settings.tips && !wheel" :status="state.tutorial.status" :step-index="state.tutorial.step" @help="openGuide" @hide="game.updateSetting('tips', false)" @skip="tutorial('skipped')" />
            <div v-if="!wheel" class="touch-pad" :aria-label="t('living.movement')">
              <button v-for="direction in [{ key: 'w', symbol: '↑' }, { key: 'a', symbol: '←' }, { key: 's', symbol: '↓' }, { key: 'd', symbol: '→' }]" :key="direction.key" :class="'touch-' + direction.key" :aria-label="t('living.move.' + direction.key)" @pointerdown.prevent="touchMove($event, direction.key)" @lostpointercapture="keys.delete(direction.key)">{{ direction.symbol }}</button>
            </div>
            <ToolWheel v-if="wheel" :tool="tool" @pick="chooseTool" @close="toggleWheel" />
            <div v-if="developerOptions?.metrics" class="dev-overlay" data-debug-overlay>
              <strong>{{ t('dev.active') }}</strong><span>{{ frameRate }} FPS · {{ frameMs.toFixed(1) }} ms · {{ displaySpeed }}×</span>
              <span>{{ t('dev.metric.npcs') }} {{ Object.keys(valley.actors).length }} · {{ t('dev.metric.paths') }} {{ Object.values(valley.actors).filter(actor => actor.step < actor.path.length).length }}</span>
              <span>{{ t('dev.metric.logic') }} {{ valley.timings.logicMs.toFixed(2) }} ms · {{ coords.join(', ') }}</span>
            </div>
            <div class="map-bottom">
              <span class="map-coords"><LocateFixed :size="13" /> {{ t('hud.coords', { x: coords[0], y: coords[1] }) }}</span>
              <div class="time-buttons" :aria-label="t('hud.time')" :title="t('clock.hint')">
                <button :title="t('hud.pause')" :aria-label="t('hud.pause')" :aria-pressed="state.speed === 0" :class="{ active: state.speed === 0 }" @click="changeSpeed(0)"><Pause :size="13" /></button>
                <button :title="t('hud.normalSpeed')" :aria-label="t('hud.normalSpeed')" :aria-pressed="state.speed === 1" :class="{ active: state.speed === 1 }" @click="changeSpeed(1, true)"><Play :size="13" /></button>
                <button v-for="speed in ([2, 4] as const)" :key="speed" :aria-label="t('hud.speed', { speed })" :aria-pressed="state.speed === speed" :class="{ active: state.speed === speed }" @click="changeSpeed(speed, true)">{{ t('hud.multiply', { speed }) }}</button>
              </div>
            </div>
          </div>
          <div class="toolbelt">
            <div class="tool-group">
              <button class="tool-slot selected" :title="t('living.tools') + ' · T'" :aria-label="t('living.tools')" :aria-expanded="wheel" @click="toggleWheel">
                <i>T</i><img :src="artIcon(tool)" alt="" /><span v-if="tool === 'seeds' && highlightedCrop" class="seed-count">{{ state.bag[highlightedCrop.seed] ?? 0 }}</span>
              </button>
              <span class="tool-name"><strong>{{ t('tool.' + tool) }}</strong><small>{{ tool === 'seeds' && highlightedCrop ? t('toolHint.crop', { crop: ct('crops', highlightedCrop.id, 'name'), hint: t('toolHint.seeds') }) : t('toolHint.' + tool) }}</small></span>
            </div>
            <div class="belt-actions">
              <button class="button belt-bag" @click="show('bag')"><Backpack :size="17" /> <span>{{ t('p.bag') }}</span> <kbd>I</kbd></button>
              <button class="button primary belt-build" @click="show('build')"><Hammer :size="17" /> <span>{{ t('build.build') }}</span> <kbd>B</kbd></button>
            </div>
          </div>
        </section>

        <aside v-show="settings.rail" class="side-rail" :aria-label="t('hud.overview')">
          <section class="side-card minimap-card">
            <div class="card-title"><h2><MapIcon :size="17" /> {{ t('hud.valleyMap') }}</h2><button class="card-icon" :title="t('hud.openMap')" :aria-label="t('hud.openMap')" @click="show('map')"><Expand :size="16" /></button></div>
            <button class="minimap-button" :title="t('hud.openSurvey')" @click="show('map')"><MiniMap :key="epoch" :valley="valley" :tick="miniTick" :markers="questMarkers" /><span class="north-mark">{{ t('ui.north') }}</span></button>
            <div class="map-caption"><span><i class="map-pin" /> {{ t('hud.you') }}</span><span>{{ t('hud.sectors', { count: state.discovered.length, total: REGIONS ** 2 }) }}</span></div>
            <div class="mini-legend"><span v-for="layer of (['npcs', 'buildings', 'resources'] as const)" :key="layer"><i :style="{ backgroundColor: mapInk[layer] }" />{{ t('living.layer.' + layer) }}</span></div>
            <div v-if="questMarkers.length" class="map-caption quest-legend"><span><i class="map-pin" /> {{ t('marker.legend') }}</span><strong>{{ translate(questMarkers[0].name) }}</strong></div>
          </section>

          <section class="side-card town-card">
            <div class="card-title"><h2><House :size="17" /> {{ t('hud.settlement') }}</h2><button class="card-icon" :title="t('hud.openCity')" :aria-label="t('hud.openCity')" @click="show('city')"><ChevronRight :size="17" /></button></div>
            <div class="stage-line"><span class="stage-art"><Sprout :size="20" /></span><div><small>{{ t('hud.stage', { stage: state.stage + 1, total: 5 }) }}</small><strong>{{ currentStage }}</strong></div></div>
            <div class="settlement-meta"><span><Heart :size="14" /> {{ t('city.satisfaction') }}</span><strong>{{ state.satisfaction }}%</strong></div>
            <div class="town-progress"><i :style="{ width: state.satisfaction + '%' }" /></div>
            <button class="ledger-link" @click="show('ledger')"><ChartNoAxesCombined :size="15" /> {{ t('hud.ledger') }} <ArrowRight :size="14" /></button>
          </section>

          <section class="side-card journal-card">
            <div class="card-title"><h2><BookOpen :size="17" /> {{ t('p.journal') }}</h2><button class="card-icon" :title="t('hud.openJournal')" :aria-label="t('hud.openJournal')" @click="openJournal()"><ChevronRight :size="17" /></button></div>
            <template v-if="activeQuest">
              <div class="quest-preview"><span class="soft-tag">{{ t(readyToSubmit(state, activeQuest) ? 'quest.ready' : 'quest.tracking') }}</span><h3>{{ ct('quests', activeQuest.id, 'name') }}</h3>
              <div v-for="(obj, index) in activeQuest.objectives" :key="index" class="quest-objective">
                <span class="check-box" :class="{ done: progress(state, activeQuest, obj) >= obj.count }"><Check v-if="progress(state, activeQuest, obj) >= obj.count" :size="12" /></span>
                {{ ct('quests', activeQuest.id, 'objectives.' + index + '.text') }} <span class="count">{{ Math.min(obj.count, progress(state, activeQuest, obj)) }}/{{ obj.count }}</span>
              </div>
              <button v-if="questMarkers.length" class="ledger-link quest-locate" @click="locateQuest(activeQuest.id)"><LocateFixed :size="14" /> {{ t('quest.locate') }}</button>
              <button v-else class="ledger-link quest-locate" @click="openJournal(activeQuest.id)"><BookOpen :size="14" /> {{ t(readyToSubmit(state, activeQuest) ? 'quest.readyJournal' : 'quest.noFixedHint') }}</button>
              </div>
            </template>
            <p v-else class="quiet">{{ t('quest.freeTracking') }}</p>
          </section>
        </aside>
      </div>

      <footer class="game-footer">
        <div class="footer-controls"><span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> {{ t('hud.move') }}</span><i /><span><kbd>E</kbd> {{ t('hud.interact') }}</span><i /><button @click="openGuide()"><CircleHelp :size="15" /> {{ t('hud.guide') }}</button></div>
        <div class="footer-status">
          <button class="news-link" @click="show('events')"><Bell :size="15" /> {{ t('hud.news') }}<span v-if="newsCount" class="notify">{{ newsCount }}</span></button>
          <button class="inbox-link" :title="t('notice.open')" :aria-label="t('notice.title')" @click="show('inbox')"><Sparkles :size="15" /> {{ t('notice.title') }}<span v-if="unreadNotices" class="notify">{{ unreadNotices }}</span></button>
          <span class="save-status" :title="translate(status)"><i /> {{ translate(status) }}</span>
          <span class="version">v{{ version }}</span>
        </div>
      </footer>
    </main>

    <div v-if="toast" class="toast" :class="{ bad: !toast.ok, reward: rewardToast }" role="status"><Sparkles v-if="rewardToast" :size="19" /><Check v-else-if="toast.ok" :size="18" /><CircleHelp v-else :size="18" /><span>{{ translate(toast.text) }}</span></div>

    <div v-if="mayorPlaying" style="position:fixed;inset:0;z-index:10000;background:#141c26">
      <iframe ref="movie" title="Pixel City Life" src="./mayor.html?appointment" allowfullscreen style="width:100%;height:100%;border:0"></iframe>
      <button class="button" style="position:absolute;right:12px;top:56px" @click="mayorPlaying=false">{{ t('finance.skip') }}</button>
    </div>
    <OpeningScene v-if="intro" :name="valleyName" :volume="settings.music" @done="finishIntro" />
    <ModalFrame v-for="(page, index) in menu" :key="page.id" :active="!trip && !mayorPlaying && index === menu.length - 1" :parent="index ? modalHeading(menu[index - 1].name) : undefined" :title="modalHeading(page.name)" :label="['office','administration'].includes(page.name)?'城镇政务':t(expansionPanels.includes(page.name) ? 'living.' + page.name : ['industry', 'policies', 'bulk'].includes(page.name) ? 'alpha.' + page.name : page.name === 'developer' ? 'dev.activeLabel' : page.name === 'inbox' ? 'panel.events' : 'panel.' + page.name)" :wide="(page.name==='manage'&&!!stationTitle)||['build', 'city', 'ledger', 'editor', 'shop', 'developer', 'industry', 'policies', 'bulk', 'zones', ...expansionPanels].includes(page.name)" :full-map="page.name === 'map'||page.name==='administration'" @close="close" @back="back">
      <div v-if="page.name === 'menu'" class="main-menu">
        <img :src="'./assets/valley.png'" alt="" />
        <h3>{{ valleyName }}</h3><p>{{ t('menu.date', { season: seasonLabel, day: seasonDay, year: yearOf(state.day) }) }}</p>
        <div class="choice-list"><button class="button primary" @click="close"><Play :size="17" /> {{ t('menu.continue') }}</button><button class="button" @click="show('saves')"><FolderOpen :size="17" /> {{ t('menu.saves') }}</button><button class="button" @click="game.save().then(result => report(result))">{{ t('save.manual') }}</button><button class="button" @click="show('settings')"><Settings2 :size="17" /> {{ t('p.settings') }}</button><button class="button" @click="openGuide()"><CircleHelp :size="17" /> {{ t('hud.guide') }}</button></div>
      </div>

      <div v-else-if="page.name === 'pause'" class="choice-list">
        <button class="button primary" @click="close">{{ t('menu.continue') }}</button>
        <button class="button" @click="game.save().then(result => report(result))">{{ t('save.manual') }}</button>
        <button class="button" @click="show('saves')">{{ t('menu.saves') }}</button>
        <button class="button" @click="show('settings')">{{ t('p.settings') }}</button>
        <button class="button" @click="openGuide()">{{ t('hud.guide') }}</button>
        <button class="button" @click="show('menu')">{{ t('living.mainMenu') }}</button>
      </div>
      <component :is="DeveloperPanel" @city-film="travel('preview')" v-else-if="page.name === 'developer' && DeveloperPanel" :tick="miniTick" :fps="frameRate" :frame-ms="frameMs" :errors="developerErrors" @action="report" @map="show('map', false, true)" @residents="show('residents')" @region="show('region')" @journal="openJournal()" @events="show('events')" @reset-error="developerErrors = []" @intro="close(); intro = true" @industry="show('industry')" @policies="show('policies')" @bulk="show('bulk')" @zones="show('zones')" />
      <SavePanel v-else-if="page.name === 'saves'" @result="report" @close="close" />
      <ContentEditor v-else-if="page.name === 'editor'" :content="state.content" @apply="(content: Content) => report(game.applyContent(content))" @result="report" />
      <template v-else-if="page.name === 'animal'">
        <article v-if="animal" class="worksite-card">
          <h3>{{t('life.'+animal.species)}} · {{t('life.'+animalPhase(animal))}} · {{animal.age}} {{t('life.days')}}</h3>
          <p>{{t('life.health')}} {{animal.health}} · {{t('life.hunger')}} {{animal.hunger}} · {{t('life.'+animal.activity)}}</p>
          <p>{{t('life.breed')}} · {{animalPhase(animal)!=='adult'||animal.hunger>=45||animal.health<70?t('life.unfit'):animal.cooldown?animal.cooldown+' '+t('life.days'):t('life.ready')}}</p>
          <p v-if="animalHome">{{animalHome.name||ct('buildings',animalHome.kind,'name')}} ({{animalHome.x}}, {{animalHome.y}})</p>
        </article>
      </template>
      <template v-else-if="page.name === 'city' || page.name === 'ledger'">
        <div v-if="page.name === 'city'" class="button-row"><button class="button" @click="show('residents')"><Users :size="16" /> {{ t('living.residents') }}</button>
          <button class="button" @click="show('ledger')"><ChartNoAxesCombined :size="16" /> {{ t('finance.entry') }}</button>
          <button class="button" @click="show('employment')"><ChartNoAxesCombined :size="16" /> {{ t('living.employment') }}</button>
          <button class="button" @click="show('research')"><Sparkles :size="16" /> {{ t('living.research') }}</button>
          <button class="button" @click="show('region')"><MapIcon :size="16" /> {{ t('living.region') }}</button>
          <button class="button" @click="show('leadership')"><BookOpen :size="16" /> {{ t('living.leadership') }}</button>
          <button class="button" @click="show('industry')"><ChartNoAxesCombined :size="16" />{{ t('alpha.industry') }}</button>
          <button class="button" @click="show('zones')"><MapIcon :size="16" />{{ t('panel.zones') }}</button>
          <button class="button" @click="show('policies')"><BookOpen :size="16" />{{ t('alpha.policies') }}</button>
        </div>
        <div v-if="page.name === 'city'" class="worksite-card"><label class="checkline"><input type="checkbox" :checked="state.autoManage" @change="state.autoManage = !state.autoManage; game.dirty()" /> {{ t('phase.automatic') }}</label><p>{{ t('phase.automaticHelp') }}</p></div>
        <CityPanel @changed="valley.refresh(); game.dirty(); game.refresh()" :valley="valley" :state="state" :tick="valley.revision" :ledger="page.name === 'ledger'" @navigate="action => action === 'help' ? openGuide('building') : show(action)" />
      </template>
      <div v-else-if="page.name === 'residents'">
        <button class="button" @click="show('zones')">{{ t('panel.zones') }}</button>
        <ResidentPanel :key="page.id" :initial-site="page.site" :valley="valley" :tick="miniTick" @action="result => report(result, true)" @locate="show('map')" @worksite="site => show('map', false, false, site)" />
      </div>
      <EmploymentPanel v-else-if="page.name === 'employment'" :tick="valley.revision" :valley="valley" @residents="show('residents')" />
      <ResearchPanel v-else-if="page.name === 'research'" :state="state" :tick="miniTick" @action="result => report(result, true)" @build="show('build')" />
      <RegionPanel v-else-if="page.name === 'region'" :state="state" :tick="miniTick" @action="result => report(result, true)" />
      <IndustryPanel v-else-if="page.name === 'industry'" :valley="valley" :tick="miniTick" />
      <GovernancePanel @leadership="show('leadership')" v-else-if="page.name === 'policies'" :valley="valley" :tick="miniTick" @action="outcome => { if (outcome.ok) { valley.refresh(); miniTick++ } report(outcome, true) }" />
      <BuildingBatch v-else-if="page.name === 'bulk'" :valley="valley" :tick="miniTick" :confirming="confirmingBatch" @confirmation="confirmingBatch = $event" @action="outcome => report(outcome, true)" />
      <LeadershipPanel :arrived="cityArrived" @depart="travel('story')" @mayor="mayorPlaying=true" v-else-if="page.name === 'leadership'" :transport="valley.transport" :state="state" :tick="miniTick" @action="result => { if (result.ok) miniTick++; report(result, true) }" />
      <JournalPanel v-else-if="page.name === 'journal' || page.name === 'events'" :state="state" :tick="miniTick" :initial="page.name === 'events' ? 'events' : 'quests'" :focus="page.journal" :has-location="!!questMarkers.length" @track="trackQuest" @locate="locateQuest" @result="report" @change="() => { valley.refresh(); game.dirty(); miniTick++ }" />
      <TownInbox v-else-if="page.name === 'inbox'" :state="state" :tick="miniTick" />

      <OfficeRoom v-else-if="page.name==='office'" :state="state" @map="show('administration',false,false,page.site)" @leave="close"/>
      <ZonePanel v-else-if="page.name === 'zones'||page.name==='administration'" :office="page.name==='administration'?page.site:undefined" :valley="valley" @change="coverage => { if (coverage) valley.residents.refreshDistricts(); game.dirty(); miniTick++ }" @failure="report" />
      <div v-else-if="page.name === 'map'" class="survey-world">
        <button class="button" @click="show('zones')"><MapIcon :size="16" />{{ t('panel.zones') }}</button>
        <WorldMap :worksite="page.site" :valley="valley" :tick="miniTick" :markers="questMarkers" :focus-quest="page.questMap" :teleport="page.teleport && game.testing" @test-outcome="outcome => report(outcome, true)" @change="game.dirty(); miniTick++" />
        <div v-if="activeQuest">
          <div v-if="activeQuest" class="survey-target">
            <strong>{{ ct('quests', activeQuest.id, 'name') }}</strong>
            <p v-if="questMarkers.length">{{ t('marker.legend') }} · {{ translate(questMarkers[0].name) }} · {{ t('map.position', { x: Math.floor(questMarkers[0].x), y: Math.floor(questMarkers[0].y) }) }}</p>
            <p v-else>{{ t('quest.noMarker') }}</p>
            <button class="button" @click="openJournal(activeQuest.id)">{{ t('quest.view') }}</button>
          </div>
        </div>
      </div>

      <div v-else-if="page.name === 'settings'" class="settings-panel">
        <div class="subheading"><h3><Volume2 :size="18" /> {{ t('settings.audio') }}</h3></div>
        <label v-for="channel in (['music', 'ambient', 'effects'] as const)" :key="channel" class="volume-row"><span>{{ t('settings.' + channel) }}</span><input :value="settings[channel]" type="range" min="0" max="1" step=".01" @input="game.updateSetting(channel, Number(($event.target as HTMLInputElement).value))" /><output>{{ Math.round(settings[channel] * 100) }}%</output></label>
        <div class="subheading"><h3><Expand :size="18" /> {{ t('settings.display') }}</h3><span>{{ t('settings.fps', { count: frameRate }) }}</span></div>
        <div class="button-row"><button class="button" @click="fullscreen"><Expand :size="16" /> {{ t('hud.fullscreen') }}</button><button class="button" @click="game.updateSetting('zoom', 1)">{{ t('settings.resetZoom') }}</button></div>
        <div class="experience-settings">
          <label>{{ t('settings.quality') }}<select :value="settings.quality" @change="game.updateSetting('quality', ($event.target as HTMLSelectElement).value === 'lite' ? 'lite' : 'detailed')"><option value="detailed">{{ t('settings.detailed') }}</option><option value="lite">{{ t('settings.lite') }}</option></select></label>
          <label class="check-setting"><input type="checkbox" :checked="settings.tips" @change="game.updateSetting('tips', ($event.target as HTMLInputElement).checked)" /> {{ t('settings.tips') }}</label>
          <button class="button" @click="tutorial('active')">{{ t('tutorial.restart') }}</button>
        </div>
        <div class="subheading"><h3><CodeXml :size="18" /> {{ t('settings.developer') }}</h3></div>
        <button v-if="developerBuild" class="button" @click="toggleDeveloper">{{ t('dev.title') }} <kbd>F8</kbd></button>
        <button class="button" @click="show('editor')">{{ t('settings.editor') }} <ArrowRight :size="16" /></button>
      </div>

      <GuidePanel v-else-if="page.name === 'help'" :tutorial="state.tutorial" :tips="settings.tips" :initial="page.guide" @rest="show('rest')" @restart="tutorial('active')" @skip="tutorial('skipped')" @tips="game.updateSetting('tips', true)" />

      <div v-else-if="page.name === 'rest'" class="rest-panel">
        <span class="rest-icon"><Moon :size="30" /></span><h3>{{ t('rest.confirm') }}</h3>
        <p>{{ t('rest.details') }}</p>
        <HousingDetails v-if="page.site && homestead?.uid === page.site && homestead" :state="state" :building="homestead" :tick="miniTick" />
        <p v-if="!state.speed" class="notice">{{ t('feedback.resumeToSleep') }}</p>
        <div class="button-row"><button v-if="!state.speed" class="button" @click="changeSpeed(state.resumeSpeed)"><Play :size="16" /> {{ t('clock.resume', { speed: state.resumeSpeed }) }}</button><button class="button primary" :disabled="!state.speed" @click="rest"><Moon :size="16" /> {{ t('rest.sleep') }}</button><button class="button" @click="close">{{ t('rest.keepExploring') }}</button></div>
      </div>


      <div v-else-if="page.name === 'dialogue' && npc" class="dialogue-panel">
        <div class="dialogue-profile"><img :src="avatar" alt="" :style="{ backgroundColor: npc.color + '33' }" /><div><strong>{{ ct('npcs', npc.id, 'job') }}</strong><p>{{ ct('npcs', npc.id, 'bio') }}</p><span><Heart :size="14" /> {{ t('dialogue.friendship', { count: state.friendships[npc.id] ?? 0 }) }}</span></div></div>
        <blockquote>{{ reply ? translate(reply) : dialogueLine }}</blockquote>
        <div v-if="story && !reply" class="choice-list"><button v-for="(_, index) in story.choices" :key="index" class="button" @click="actDialogue(index)">{{ ct('stories', story.id, 'choices.' + index + '.text') }} <ChevronRight :size="16" /></button></div>
        <div v-if="sideQuests.length" class="subheading"><h3>{{ t('dialogue.requests') }}</h3></div>
        <div v-for="quest in sideQuests" :key="quest.id" class="npc-quest">
          <strong>{{ ct('quests', quest.id, 'name') }}</strong><p>{{ ct('quests', quest.id, 'description') }}</p>
          <QuestDetails :state="state" :quest="quest" />
          <div class="button-row">
            <template v-if="!state.quests[quest.id]">
              <button class="button primary" @click="questOffer(quest.id)">{{ t('dialogue.accept') }} <Plus :size="15" /></button>
              <button class="button" @click="declined = [...declined, quest.id]">{{ t('quest.decline') }}</button>
            </template>
            <template v-else>
              <button v-if="readyToSubmit(state, quest)" class="button primary" @click="turnIn(quest.id)">{{ t('quest.turnIn') }}</button>
              <button class="button" @click="openJournal(quest.id)">{{ t('quest.view') }}</button>
            </template>
          </div>
        </div>
        <button v-if="npc.id === 'nora'" class="button primary" @click="show('shop')"><Coins :size="16" /> {{ t('dialogue.market') }}</button>
      </div>

      <div v-else-if="page.name === 'build'">
        <div class="build-toolbar"><span><Grid2X2 :size="16" /> {{ t('build.select') }}</span><button class="button" @click="managing = true; blueprint = ''; close()"><Hammer :size="16" /> {{ t('build.manage') }}</button></div>
        <div class="button-row plan-entry"><button class="button" @click="planMode('road','rail')">铺设铁路</button><button class="button" @click="planMode('road','wide-right')">{{t('ops.widen')}}</button><button class="button" @click="planMode('road','timber-deck')">{{t('fish.bridge')}}</button><button class="button" @click="planMode('till')">{{ t('alpha.mode.till') }}</button><button class="button" @click="planMode('plant')">{{ t('alpha.mode.plant') }}</button><button class="button" @click="show('bulk')">{{ t('alpha.bulk') }}</button><button class="button" @click="show('zones')">{{ t('panel.zones') }}</button></div>
        <p v-if="commissioned">{{ t('worksite.help') }}</p>
        <details v-if="orders.length" class="worksite-card">
          <summary>{{ t('projects.queue', { count: orders.length }) }}</summary>
          <div class="button-row">
            <button class="button" v-for="site in orders" :key="site.uid" @click="openBuilding(site.uid)">
              {{ site.bridge ? t('projects.bridge', { length: site.bridge.length }) : ct('buildings', site.kind, 'name') }}
              ({{ site.x }}, {{ site.y }}) · {{ site.owner ? t(site.construction && !site.construction.upgradeTo ? 'house.client':'projects.owner', { name: ct('npcs', site.owner, 'name') }) : t('projects.public') }}
              · {{ Math.floor(100 * site.construction!.progress / site.construction!.required) }}%
            </button>
          </div>
        </details>
        <div class="button-row town-filter">
          <button v-for="tab in (['all','roads','town'] as const)" :key="tab" class="button" :class="{primary:planFilter===tab}" :aria-pressed="planFilter===tab" @click="planFilter=tab">{{ t(tab==='all'?'alpha.allPlans':tab==='town'?'alpha.townPlans':'ops.roadPlans') }}</button>
        </div>
        <div class="blueprint-grid"><button v-for="def in state.content.buildings.filter(d=>d.id!=='rail' && (!d.id.startsWith('town-rail-')||d.id==='town-rail-station') && !d.id.startsWith('compact-town-') && (planFilter==='all' || (planFilter==='roads'?d.art==='road'||d.id==='town-rail-station':d.id.startsWith('town-') || d.id==='brick-road')))" :key="def.id" class="blueprint" :disabled="lockedByStage(def) || !!lockedByScience(def) || !!civicLock(def)" :title="constructionHint(def)" @click="chooseBuild(def.id)">
          <div class="blueprint-picture"><img :src="displayArt(def)" alt="" /></div>
          <span class="blueprint-copy"><strong>{{ ct('buildings', def.id, 'name') }}</strong><small>{{ ct('buildings', def.id, 'description') }}</small><span v-if="civicLock(def)" class="soft-tag">{{ civicLock(def) }}</span><span v-else-if="lockedByStage(def)" class="soft-tag">{{ t('build.locked', { stage: t('stage.' + def.stage) }) }}</span><span v-else-if="lockedByScience(def)" class="soft-tag">{{ constructionHint(def) }}</span><span v-else class="build-price">{{ gold(def.price) }} <i /> {{ formatMaterials(def.materials) }}</span><small v-if="commissioned">{{ t('worksite.hours', { hours: n(constructionMinutes(def) / 60, { maximumFractionDigits: 1 }) }) }}</small></span>
        </button></div>
      </div>

      <RailPanel v-else-if="page.name==='manage' && building?.kind==='town-rail-station' && !building.construction && state.rail" :v="valley" :uid="building.uid" :tick="miniTick" @change="game.dirty()" @close="close()"/>
      <div v-else-if="page.name === 'manage' && building && buildingDef" class="manage-panel">
        <div class="dialogue-profile"><img :src="displayArt(buildingDef, building.level, building.orientation)" alt="" /><div><strong>{{ constructionStatus ? t('worksite.site') : t('build.level', { level: building.level, condition: building.condition }) }}</strong><p>{{ ct('buildings', buildingDef.id, 'description') }}</p><small v-if="!constructionStatus">{{ t('build.running', { upkeep: gold(buildingDef.upkeep * building.level), jobs: buildingDef.jobs * building.level, housing: buildingDef.housing * building.level }) }}</small></div></div>
        <button v-if="buildingDef.art==='hall'" class="button primary" :disabled="!officeAccess(state,building.uid)" @click="show('office',false,false,building.uid)">进入办公室{{officeAccess(state,building.uid)?'':' · 需镇长在任职辖区的办公楼门口'}}</button>
        <WorksiteSettings v-if="!building.construction && buildingDef.jobs > 0" :key="building.uid" :state="state" :building="building" :tick="miniTick" @change="outcome => { valley.residents.rebuild(); report(outcome, true) }" @map="show('map', false, false, building.uid)" />
        <strong v-if="building.bridge">{{ t('projects.bridge', { length: building.bridge.length }) }}</strong>
        <strong v-if="buildingDef.housing || constructionStatus">{{ building.owner ? t(building.construction && !building.construction.upgradeTo ? 'house.client':'projects.owner', { name: ct('npcs', building.owner, 'name') }) : t('projects.public') }}</strong>
        <div v-if="listingPrice(state, building)" class="worksite-card">
          <p>{{ t('projects.market') }}</p>
          <p v-if="building.seller">居民换房转售 · 成交款归原业主 {{building.seller}}</p>
          <button v-else class="button" @click="building.forSale = !building.forSale; game.dirty(); miniTick++">{{ t(building.forSale ? 'projects.withdraw' : 'projects.list', { price: gold(listingPrice(state, building)) }) }}</button>
        </div>
        <HousingDetails v-if="buildingDef.housing > 0" :state="state" :building="building" :tick="miniTick" />
        <div v-if="constructionStatus" class="worksite-card">
          <strong>{{ t('worksite.progress', { percent: constructionStatus.percent, count: constructionStatus.crew }) }}</strong>
          <progress :value="constructionStatus.order.progress" :max="constructionStatus.order.required" :aria-label="t('worksite.site')" />
          <p v-if="Object.keys(constructionStatus.missing).length">{{ t('worksite.missing', { materials: formatMaterials(constructionStatus.missing) }) }}</p>
          <p v-else-if="!constructionStatus.crew">{{ t('projects.wait') }}</p>
          <button class="button primary" @click="show('residents', false, false, building.uid)">{{ t(buildingDef.art === 'road' ? 'v041.assignRoad' : 'worksite.assign') }}</button>
        </div>
        <div class="choice-list">
          <button v-if="!constructionStatus && buildingDef.jobs && !buildingDef.housing && ['farm','warehouse','workshop','market'].includes(buildingDef.art) && !['builders-guild','roadworks'].includes(building.kind)" class="button" @click="building.suspended=!building.suspended; valley.refresh(); game.dirty(); game.refresh()">{{t(building.suspended?'ops.resume':'ops.pause')}}</button>
          <button v-if="!buildingDef.id.startsWith('town-rail-') && !buildingAction && !constructionStatus && !building.owner" class="button" :disabled="building.level >= 3 || buildingDef.art === 'road'" :title="upgradeCost ? translate(buildCostCheck(state, upgradeCost.price, upgradeCost.materials).text) || t('method.upgrade') : t('feedback.upgradeLimit')" @click="buildingAction = 'upgrade'">{{ t('build.upgrade', { price: gold(upgradeCost?.price ?? 0) }) }} <small>{{ upgradeCost ? formatMaterials(upgradeCost.materials) : '' }}</small></button>
          <div v-if="buildingAction === 'upgrade' && upgradeCost" class="notice">
            <strong>{{ t('dev.upgradePreview', { level: building.level + 1, price: gold(upgradeCost.price) }) }}</strong><p>{{ formatMaterials(upgradeCost.materials) }}</p>
            <button class="button primary" @click="manage('upgrade')">{{ t('dev.confirmUpgrade') }}</button><button class="button" @click="buildingAction = ''">{{ t('ui.cancel') }}</button>
          </div>
          <button v-if="!constructionStatus" class="button" :disabled="building.condition >= 100" @click="manage('repair')">{{ t('build.repair', { price: gold(Math.max(8, Math.ceil(buildingDef.price * (100 - building.condition) / 340))) }) }}</button>
          <button v-if="(!building.original || building.construction?.upgradeTo) && !buildingAction" class="button danger" @click="buildingAction = 'remove'">{{ t(constructionStatus ? 'projects.cancel' : 'build.remove') }}</button>
          <div v-if="buildingAction === 'remove'" class="notice"><strong>{{ constructionStatus ? t('projects.confirm') : t('build.removeQuestion', { building: ct('buildings', buildingDef.id, 'name') }) }}</strong><button class="button danger" @click="manage('remove')">{{ t(constructionStatus ? 'projects.cancel' : 'build.confirmRemoval') }}</button><button class="button" @click="buildingAction = ''">{{ t('ui.cancel') }}</button></div>
          <button v-if="building.uid === 'homestead'" class="button" @click="show('rest', false, false, building.uid)"><Moon :size="16" /> {{ t('build.rest') }}</button>
          <button v-if="!constructionStatus && buildingDef.art === 'clinic' && buildingDef.id !== 'fire-station'" class="button primary" @click="report(valley.visitFacility(building.uid, 'care'), true)"><Heart :size="16" /> {{ t('build.clinic') }}</button>
          <button v-if="!constructionStatus && buildingDef.art === 'hall'" class="button primary" @click="report(valley.visitFacility(building.uid, 'grant'), true)"><Coins :size="16" /> {{ t('build.grant') }}</button>
        </div>
      </div>

      <MarketPanel v-else-if="page.name === 'shop'" :state="state" :tick="miniTick" :locked="tradeLocked" @trade="transact" />

      <InventoryPanel v-else-if="page.name === 'bag'" :state="state" :tick="miniTick" :cancel="cancelInventory"
        @action="result => report(result, true)" @seed="seedTool" @eat="id => report(valley.eat(id), true)" @edit="editingInventory = $event">
        <div class="subheading"><h3>{{ t('bag.tools') }}</h3></div>
        <div class="bag-tools"><button v-for="entry in tools" :key="entry.id" class="button" @click="chooseTool(entry.id)"><img :src="artIcon(entry.id)" alt="" /> {{ t('tool.' + entry.id) }}</button></div>
      </InventoryPanel>
    </ModalFrame>
  </div>
  <Teleport to="body">
    <template v-if="trip">
      <component :is="cityFilm" v-if="cityFilm" :mode="trip" :valley="valley" :settings="settings" :english="locale === 'en-US'" @done="returnFromCity" />
      <div v-else role="status" style="position:fixed;inset:0;z-index:20000;display:grid;place-content:center;gap:1em;color:#fff1cb;background:#0a171f">
        {{ t(filmError ? 'living.cityUnavailable' : 'living.cityLoading') }}
        <button class="button" @click="returnFromCity">{{ t('finance.skip') }}</button>
      </div>
    </template>
  </Teleport>
</template>
