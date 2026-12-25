<script setup lang="ts">
import { surfaceAt } from '../game/hydrology'
import { getTile, isBlocked, inBounds } from '../game/world'
import QuickLab from './QuickLab.vue'
import { computed, ref, watch } from 'vue'
import { useSession } from '../stores/session'
import { contentT, gameClock, n, t } from '../i18n'
import { downloadJSON } from '../services/saves'
import { DeveloperTools, testStats, testWeather, type TestStat } from '../game/systems/developer'
import { debugRates, debugSwitches, effectiveSpeed } from '../game/systems/debugRules'
import { technologies, type Technology } from '../game/systems/research'
import { SEASONS, seasonOf, yearOf, dayOfSeason } from '../game/systems/calendar'
import { msg } from '../types/localization'
import type { Outcome, Season, Weather } from '../types/game'
const props = defineProps<{ tick: number; fps: number; frameMs: number; errors: string[] }>()
const emit = defineEmits<{ action: [outcome: Outcome, dirty?: boolean]; map: []; residents: []; region: []; journal: []; events: []; resetError: []; cityFilm: []; intro: []; industry: []; policies: []; bulk: []; zones: [] }>()
const game = useSession()
const tool = computed(() => new DeveloperTools(game.valley))
const state = computed(() => game.state)
const rules = computed(() => { void props.tick; return tool.value.rules })
const labs = ['resources', 'residents', 'technology', 'clock', 'map', 'story', 'performance', 'quick'] as const
const active = ref<typeof labs[number]>('resources')
const confirmCopy = ref(false)
const stat = ref<TestStat>('gold'), amount = ref(1000)
const item = ref(state.value.content.items[0]?.id ?? ''), quantity = ref(50)
const tech = ref<Technology>('agriculture'), blueprint = ref(state.value.content.buildings[0]?.id ?? '')
const building = ref(state.value.buildings.find(b => b.uid === 'homestead')?.uid ?? '')
const x = ref(Math.floor(state.value.player.x)), y = ref(Math.floor(state.value.player.y))
const day = ref(state.value.day), hour = ref(Math.floor(state.value.minute / 60)), minute = ref(state.value.minute % 60)
const weather = ref<Weather>(state.value.weather), season = ref<Season>(seasonOf(state.value.day))
const days = ref(1), event = ref(state.value.content.events[0]?.id ?? ''), quest = ref(state.value.content.quests[0]?.id ?? '')
const chapter = ref(state.value.content.quests.find(q => q.type === 'main')?.id ?? '')
const statValue = computed(() => {
  void props.tick
  return stat.value === 'energy' ? state.value.player.energy : stat.value === 'science' ? state.value.research.points : stat.value === 'governance' ? state.value.governance.points : state.value[stat.value]
})
const actors = computed(() => { void props.tick; return Object.values(state.value.residents) })
const cargo = computed(() => {
  const totals: Record<string, number> = {}
  for (const person of actors.value) for (const [id, count] of Object.entries(person.cargo)) totals[id] = (totals[id] ?? 0) + count
  return totals
})
const activePaths = computed(() => { void props.tick; return Object.values(game.valley.actors).filter(actor => actor.step < actor.path.length).length })
const stats = computed(() => { void props.tick; return {
  fps: props.fps, frame: props.frameMs.toFixed(1), npcs: actors.value.length, buildings: state.value.buildings.length,
  coords: Math.floor(state.value.player.x) + ', ' + Math.floor(state.value.player.y), paths: activePaths.value,
  searches: game.valley.navigation.searches, logic: game.valley.timings.logicMs.toFixed(2), speed: effectiveSpeed(state.value),
} })
const countByActivity = computed(() => {
  const counts: Record<string, number> = {}
  for (const person of actors.value) counts[person.activity] = (counts[person.activity] ?? 0) + 1
  return counts
})
const shortcuts: { field: TestStat; amount: number }[] = [
  { field: 'gold', amount: 1000 }, { field: 'gold', amount: 10000 }, { field: 'gold', amount: 100000 },
  { field: 'science', amount: 1000 }, { field: 'governance', amount: 100 }, { field: 'population', amount: 10 },
]
const run = (outcome: Outcome) => emit('action', outcome, outcome.ok)
const name = (category: 'items' | 'buildings' | 'quests' | 'events', id: string) => contentT(state.value.content, category, id, 'name')
watch(() => game.testing, enabled => { if (!enabled) active.value = 'resources' })
async function enter(copy: boolean) {
  const outcome = await game.enterTest(copy)
  confirmCopy.value = false
  emit('action', outcome)
  if (outcome.ok) {
    day.value = state.value.day; hour.value = Math.floor(state.value.minute / 60); minute.value = state.value.minute % 60
    weather.value = state.value.weather; season.value = seasonOf(state.value.day)
    x.value = Math.floor(state.value.player.x); y.value = Math.floor(state.value.player.y)
  }
}
watch(() => game.epoch, () => {
  const s = state.value
  day.value = s.day; hour.value = Math.floor(s.minute / 60); minute.value = s.minute % 60
  season.value = seasonOf(s.day); weather.value = s.weather
  x.value = Math.floor(s.player.x); y.value = Math.floor(s.player.y)
})
function applyCalendar(outcome: Outcome) {
  run(outcome)
  if (!outcome.ok) return
  day.value = state.value.day
  weather.value = state.value.weather
  season.value = seasonOf(day.value)
}
function changeTime() {
  if (!Number.isInteger(hour.value) || hour.value < 0 || hour.value > 23 || !Number.isInteger(minute.value) || minute.value < 0 || minute.value > 59) { run({ ok: false, text: msg('dev.invalid') }); return }
  applyCalendar(tool.value.calendar(day.value, hour.value * 60 + minute.value, weather.value))
}
function changeRate(index: number) {
  if (!rules.value) return
  rules.value.rate = debugRates.find(rate => rate === index)
  if (index) game.valley.setSpeed(1)
  game.refresh()
}
</script>

<template>
  <div class="developer-panel">
    <div class="notice dev-status"><strong>{{ t(game.testing ? 'dev.active' : 'dev.inactive') }}</strong><p>{{ t('dev.isolationDescription') }}</p></div>
    <button class="button" :disabled="game.switchingTest" @click="emit('cityFilm')">{{ t('dev.cityFilm') }}</button>
    <template v-if="!game.testing">
      <div class="button-row">
        <button class="button primary" :disabled="game.switchingTest" @click="confirmCopy ? enter(true) : confirmCopy = true">{{ t(confirmCopy ? 'dev.confirmCopy' : 'dev.copyNormal') }}</button>
        <button class="button" :disabled="game.switchingTest" @click="enter(false)">{{ t('dev.resumeTest') }}</button>
      </div>
      <p>{{ t('dev.copyNote') }}</p>
    </template>
    <template v-else-if="rules">
      <div class="button-row">
        <button class="button" :disabled="game.switchingTest" @click="game.save().then(outcome => emit('action', outcome))">{{ t('dev.saveTest') }}</button>
        <button class="button" @click="downloadJSON('pixel-city-life-test.json', game.exportSave())">{{ t('dev.exportTest') }}</button>
        <button class="button" @click="run(tool.reset())">{{ t('dev.reset') }}</button>
        <button class="button danger" :disabled="game.switchingTest" @click="game.leaveTest().then(outcome => emit('action', outcome))">{{ t('dev.exitMode') }}</button>
      </div>
      <nav class="dev-tabs" :aria-label="t('dev.title')"><button v-for="lab of labs" :key="lab" class="button" :class="{ primary: active === lab }" :aria-pressed="active === lab" @click="active = lab">{{ t('dev.tab.' + lab) }}</button></nav>
      <QuickLab v-if="active === 'quick'" :tick="tick" :stats="stats" @action="run" />
      <section v-else-if="active === 'resources'" class="dev-page">
        <div class="dev-checks">
          <label v-for="flag of [...debugSwitches.slice(0, 8), 'governance' as const]" :key="flag"><input type="checkbox" :checked="rules.switches[flag]" @change="run(tool.toggle(flag, ($event.target as HTMLInputElement).checked))" />{{ t('dev.flag.' + flag) }}</label>
        </div>
        <div class="dev-row">
          <label>{{ t('dev.statField') }}<select v-model="stat" :aria-label="t('dev.statField')"><option v-for="field of testStats" :key="field" :value="field">{{ t('dev.stat.' + field) }}</option></select></label>
          <label>{{ t('dev.value') }}<input v-model.number="amount" type="number" min="0" step="1" /></label>
          <div class="button-row"><button class="button" @click="run(tool.stat(stat, amount))">{{ t('dev.set') }}</button><button class="button" @click="run(tool.stat(stat, amount, true))">{{ t('dev.add') }}</button></div>
        </div>
        <small>{{ t('dev.current', { value: n(statValue) }) }}</small>
        <div class="button-row"><button v-for="shortcut of shortcuts" :key="shortcut.field + shortcut.amount" class="button" @click="run(tool.stat(shortcut.field, shortcut.amount, true))">{{ t('dev.shortcut', { amount: n(shortcut.amount), name: t('dev.stat.' + shortcut.field) }) }}</button></div>
        <div class="dev-row">
          <label>{{ t('dev.item') }}<select v-model="item" :aria-label="t('dev.item')"><option v-for="entry of state.content.items" :key="entry.id" :value="entry.id">{{ name('items', entry.id) }}</option></select></label>
          <label>{{ t('shop.quantity') }}<input v-model.number="quantity" type="number" min="0" step="1" /></label>
          <div class="button-row"><button class="button" @click="run(tool.item(item, quantity))">{{ t('dev.setItem') }}</button><button class="button" @click="run(tool.item(item, quantity, true))">{{ t('dev.addItem') }}</button></div>
        </div>
        <small>{{ t('dev.current', { value: n(state.bag[item] ?? 0) }) }}</small>
      </section>
      <section v-else-if="active === 'residents'" class="dev-page">
        <label class="dev-check"><input type="checkbox" :checked="rules.switches.migration" @change="run(tool.toggle('migration', ($event.target as HTMLInputElement).checked))" />{{ t('dev.flag.migration') }}</label>
        <p>{{ t('dev.rosterHelp') }}</p>
        <div class="button-row">
          <button class="button" @click="run(tool.stat('population', 10, true))">{{ t('dev.shortcut', { amount: 10, name: t('dev.stat.population') }) }}</button>
          <button class="button" @click="run(tool.stat('population', 100))">{{ t('dev.setPopulation', { count: 100 }) }}</button>
          <button class="button" @click="run(tool.restResidents())">{{ t('dev.restoreResidents') }}</button>
          <button class="button" @click="emit('residents')">{{ t('living.residents') }}</button>
        </div>
        <p>{{ t('dev.populationInfo', { population: state.population, count: actors.length }) }}</p>
        <div class="dev-chips"><span v-for="(count, key) of countByActivity" :key="key">{{ t('living.activity.' + key) }} · {{ count }}</span></div>
        <h3>{{ t('dev.actualStock') }}</h3>
        <div class="dev-chips"><span v-for="(count, id) of state.bag" :key="id">{{ name('items', id) }} · {{ n(count) }}</span></div>
        <h3>{{ t('living.cargo') }}</h3>
        <div class="dev-chips"><span v-for="(count, id) of cargo" :key="id">{{ name('items', id) }} · {{ n(count) }}</span><small v-if="!Object.keys(cargo).length">{{ t('dev.none') }}</small></div>
        <div v-if="state.ledger.length" class="dev-chips"><span v-for="(delta, id) of state.ledger.at(-1)?.changes" :key="id">{{ name('items', id) }} {{ delta >= 0 ? '+' : '' }}{{ n(delta) }}</span></div>
      </section>
      <section v-else-if="active === 'technology'" class="dev-page">
        <div class="button-row"><button class="button" @click="emit('industry')">{{ t('alpha.industry') }}</button><button class="button" @click="emit('policies')">{{ t('alpha.policies') }}</button><button class="button" @click="emit('bulk')">{{ t('alpha.bulk') }}</button><button class="button" @click="emit('zones')">{{ t('panel.zones') }}</button></div>
        <div class="dev-checks">
          <label v-for="flag of debugSwitches.slice(8, 13)" :key="flag"><input type="checkbox" :checked="rules.switches[flag]" @change="run(tool.toggle(flag, ($event.target as HTMLInputElement).checked))" />{{ t('dev.flag.' + flag) }}</label>
        </div>
        <div class="dev-row"><label>{{ t('living.research') }}<select v-model="tech"><option v-for="def of technologies" :key="def.id" :value="def.id">{{ t('living.tech.' + def.id) }}</option></select></label>
          <div class="button-row"><button class="button" @click="run(tool.technology(tech))">{{ t('dev.unlockSelected') }}</button><button class="button" @click="run(tool.technology('all'))">{{ t('dev.unlockAll') }}</button><button class="button" @click="run(tool.finishStudy())">{{ t('dev.finishStudy') }}</button></div>
        </div>
        <p>{{ t('dev.recipeInfo') }}</p>
        <div class="button-row"><button class="button" @click="run(tool.toggle('ignoreLocks', true))">{{ t('dev.unlockBuildings') }}</button><button class="button" @click="run(tool.unlockRecipes())">{{ t('dev.unlockRecipes') }}</button></div>
        <label>{{ t('dev.blueprint') }}<select v-model="blueprint" :aria-label="t('dev.blueprint')"><option v-for="def of state.content.buildings" :key="def.id" :value="def.id">{{ name('buildings', def.id) }}</option></select></label>
        <div class="dev-row">
          <label>X<input v-model.number="x" type="number" min="0" max="383" /></label><label>Y<input v-model.number="y" type="number" min="0" max="383" /></label>
          <button class="button" @click="run(tool.construction(blueprint, { x, y }))">{{ t('dev.testConstruction') }}</button>
        </div>
        <small v-if="rules.pending">{{ t('dev.constructionRemaining', { count: rules.pending.remaining }) }}</small>
        <label>{{ t('dev.existingBuilding') }}<select v-model="building"><option v-for="b of state.buildings" :key="b.uid" :value="b.uid">{{ name('buildings', b.kind) }} ({{ b.x }}, {{ b.y }}) · {{ b.level }}</option></select></label>
        <button class="button" @click="run(tool.upgrade(building))">{{ t('dev.quickUpgrade') }}</button>
      </section>
      <section v-else-if="active === 'clock'" class="dev-page">
        <p>{{ t('menu.date', { year: yearOf(state.day), day: dayOfSeason(state.day), season: t('season.' + seasonOf(state.day)) }) }} · {{ gameClock(state.minute) }} · {{ t('weather.' + state.weather) }}</p>
        <div class="dev-row">
          <label>{{ t('dev.day') }}<input v-model.number="day" type="number" min="1" max="100000" /></label>
          <label>{{ t('dev.hour') }}<input v-model.number="hour" type="number" min="0" max="23" /></label>
          <label>{{ t('dev.minute') }}<input v-model.number="minute" type="number" min="0" max="59" /></label>
          <label>{{ t('dev.weather') }}<select v-model="weather" :aria-label="t('dev.weather')"><option v-for="entry of testWeather" :key="entry" :value="entry">{{ t('weather.' + entry) }}</option></select></label>
          <button class="button" @click="changeTime">{{ t('dev.applyTime') }}</button>
        </div>
        <div class="dev-row"><label>{{ t('dev.season') }}<select v-model="season"><option v-for="entry of SEASONS" :key="entry" :value="entry">{{ t('season.' + entry) }}</option></select></label><button class="button" @click="applyCalendar(tool.season(season))">{{ t('dev.applySeason') }}</button></div>
        <div class="button-row"><button class="button" @click="changeRate(0)">{{ t('dev.normalRates') }}</button><button v-for="rate of debugRates" :key="rate" class="button" :aria-pressed="rules.rate === rate" @click="changeRate(rate)">{{ rate }}×</button></div>
        <p>{{ t('dev.timeLimits') }}</p>
        <div class="dev-row"><label>{{ t('dev.safeDays') }}<input v-model.number="days" type="number" min="1" max="7" /></label><button class="button primary" @click="run(tool.advance(days))">{{ t('dev.advanceDays') }}</button></div>
      </section>
      <section v-else-if="active === 'map'" class="dev-page">
        <p>{{ t('map.seed', { seed: state.seed }) }} · G{{ state.worldVersion }}</p>
        <p v-if="Number.isInteger(x) && Number.isInteger(y) && inBounds(x,y)">
          {{ x }}, {{ y }} · {{ surfaceAt(game.valley.world,x,y) }} / {{ getTile(game.valley.world,x,y) }}
          · {{ isBlocked(game.valley.world,state,x,y) ? '×' : '✓' }}
        </p>
        <div class="dev-row"><label>X<input v-model.number="x" type="number" min="0" max="383" /></label><label>Y<input v-model.number="y" type="number" min="0" max="383" /></label><button class="button" @click="run(tool.teleport({ x, y }))">{{ t('dev.teleport') }}</button><button class="button" @click="emit('map')">{{ t('dev.mapTeleport') }}</button></div>
        <label class="dev-check"><input v-model="rules.collision" type="checkbox" />{{ t('dev.collision') }}</label>
      </section>
      <section v-else-if="active === 'story'" class="dev-page">
        <button class="button" @click="emit('intro')">{{ t('alpha.replay') }}</button>
        <div class="dev-row"><label>{{ t('dev.event') }}<select v-model="event" :aria-label="t('dev.event')"><option v-for="def of state.content.events" :key="def.id" :value="def.id">{{ name('events', def.id) }}</option></select></label><button class="button" @click="run(tool.event(event))">{{ t('dev.trigger') }}</button><button class="button" @click="emit('events')">{{ t('panel.events') }}</button></div>
        <div class="dev-row"><label>{{ t('dev.quest') }}<select v-model="quest" :aria-label="t('dev.quest')"><option v-for="def of state.content.quests" :key="def.id" :value="def.id">{{ name('quests', def.id) }}</option></select></label><button class="button" @click="run(tool.quest(quest))">{{ t('dev.finishQuest') }}</button></div>
        <div class="dev-row"><label>{{ t('dev.chapter') }}<select v-model="chapter"><option v-for="def of state.content.quests.filter(q => q.type === 'main')" :key="def.id" :value="def.id">{{ name('quests', def.id) }}</option></select></label><button class="button" @click="run(tool.chapter(chapter))">{{ t('dev.switchChapter') }}</button><button class="button" @click="emit('journal')">{{ t('nav.journal') }}</button></div>
        <button class="button" @click="emit('region')">{{ t('living.region') }}</button>
      </section>
      <section v-else class="dev-page">
        <div class="dev-checks">
          <label><input v-model="rules.metrics" type="checkbox" />{{ t('dev.overlay') }}</label>
          <label><input v-model="rules.paths" type="checkbox" />{{ t('dev.paths') }}</label>
          <label><input v-model="rules.collision" type="checkbox" />{{ t('dev.collision') }}</label>
        </div>
        <dl class="dev-stats"><div v-for="(value, key) of stats" :key="key"><dt>{{ t('dev.metric.' + key) }}</dt><dd>{{ value }}</dd></div></dl>
        <p>{{ t(stats.speed ? 'dev.systemsRunning' : 'dev.systemsPaused') }}</p>
        <div class="subheading"><h3>{{ t('dev.errors') }}</h3><button class="button" :disabled="!errors.length" @click="emit('resetError')">{{ t('dev.clearErrors') }}</button></div>
        <ol v-if="errors.length" class="dev-errors"><li v-for="(error, index) of errors" :key="index">{{ error }}</li></ol><p v-else>{{ t('dev.noErrors') }}</p>
      </section>
    </template>
  </div>
</template>
