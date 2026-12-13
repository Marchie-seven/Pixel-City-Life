<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Valley } from '../game/engine'
import type { Building } from '../types/game'
import { findBuilding } from '../game/systems/economy'
import { prosperity } from '../game/systems/prosperity'
import { foundryRecipes, productionRecipe } from '../game/systems/mineralRecipes'
import { managedIndustries } from '../data/regional-content'
import { contentT, gold, n, t } from '../i18n'
const props = defineProps<{ valley: Valley; tick: number }>()
const state = computed(() => props.valley.state)
const report = computed(() => { void props.tick; return prosperity(state.value, props.valley.transport) })
const assigned = computed(() => { void props.tick; return Object.values(state.value.residents).filter(resident => resident.workplace && resident.profession).length })
const current = ref(true)
const range = computed(() => { void props.tick; return current.value ? state.value.production : state.value.ledger.at(-1)?.production })
const chain = computed(() => state.value.content.buildings.filter(def => Object.keys(def.output).length > 0))
const rows = computed(() => { void props.tick; return props.valley.transport.connections().filter(row => managedIndustries.has(row.building.kind) || range.value?.industries[row.building.uid]) })
const item = ref('wood')
const history = computed(() => { void props.tick; return state.value.ledger.slice(-12) })
const maxBar = computed(() => Math.max(1, ...history.value.map(row => Math.max(row.production?.produced[item.value] ?? 0, row.production?.consumed[item.value] ?? 0))))
const name = (id: string) => contentT(state.value.content, 'items', id, 'name') || id
function shortage(building: Building) {
  const def = findBuilding(state.value, building.kind)
  const inputs = def ? productionRecipe(state.value, building, def).input : {}
  const buffer = state.value.logistics.reserves[building.uid] ?? {}
  return Object.entries(inputs).flatMap(([id, count]) => {
    const deficit = count - (state.value.bag[id] ?? 0) - (buffer[id] ?? 0)
    return deficit > 0 ? [deficit + ' × ' + name(id)] : []
  }).join(' · ')
}
const items = computed(() => { void props.tick; return state.value.content.items.filter(def => (state.value.bag[def.id] ?? 0) || range.value?.produced[def.id] || range.value?.consumed[def.id] || range.value?.imports[def.id] || range.value?.exports[def.id] || ['wood', 'stone', 'food'].includes(def.id)) })
const caption = computed(() => current.value ? { income: state.value.dayIncome, expenses: state.value.dayExpenses } : state.value.ledger.at(-1))
</script>
<template>
  <div class="industry-panel">
    <div class="subheading"><h3>{{ t('alpha.score', { score: report.score }) }}</h3><span>{{ t('alpha.jobs', { working: assigned, idle: state.population - assigned }) }}</span></div>
    <div class="prosperity-meters"><div v-for="metric of report.metrics" :key="metric.id"><span>{{ t('alpha.factor.' + metric.id) }}</span><meter :max="metric.limit" :value="metric.value" /> <small>{{ metric.value }}/{{ metric.limit }}</small></div></div>
    <p>{{ t('path.formula') }}</p>
    <p v-if="(state.bag.food ?? 0) < report.fullSupply">{{ t('path.stock', { goal: n(report.fullSupply), food: n(state.bag.food ?? 0) }) }}</p>
    <p v-if="report.weakest.length">{{ t('alpha.bottleneck', { names: report.weakest.map(m => t('alpha.factor.' + m.id)).join(' · ') }) }}</p>
    <p v-for="weak of report.weakest" :key="weak.id">{{ t('alpha.advice.' + weak.id) }}</p>
    <div class="subheading"><h3>{{ t('alpha.accounting') }}</h3><span v-if="caption">{{ t('alpha.cash', { income: gold(caption.income), expenses: gold(caption.expenses) }) }}</span></div>
    <div class="button-row"><button class="button" :class="{primary: current}" @click="current = true">{{ t('alpha.today') }}</button><button class="button" :class="{primary: !current}" @click="current = false">{{ t('alpha.yesterday') }}</button></div>
    <div class="industry-table"><table><thead><tr><th v-for="key in ['item','stock','produced','consumed','imports','exports','net']" :key="key">{{ t('alpha.column.' + key) }}</th></tr></thead>
      <tbody><tr v-for="def of items" :key="def.id"><td>{{ name(def.id) }}</td><td>{{ n(state.bag[def.id] ?? 0) }}</td><td>{{ n(range?.produced[def.id] ?? 0) }}</td><td>{{ n(range?.consumed[def.id] ?? 0) }}</td>
        <td>{{ n(range?.imports[def.id] ?? 0) }}</td><td>{{ n(range?.exports[def.id] ?? 0) }}</td><td>{{ n(current ? (state.bag[def.id] ?? 0) - (state.dayStock[def.id] ?? 0) : state.ledger.at(-1)?.changes[def.id] ?? 0) }}</td></tr></tbody></table></div>
    <div class="subheading"><h3>{{ t('alpha.trend') }}</h3><select v-model="item" :aria-label="t('alpha.column.item')"><option v-for="def of state.content.items" :key="def.id" :value="def.id">{{ name(def.id) }}</option></select></div>
    <div v-if="history.length" class="output-trend" :aria-label="t('alpha.trend')" role="img">
      <div v-for="row of history" :key="row.day" :title="row.day + ': ' + (row.production?.produced[item] ?? 0) + ' / ' + (row.production?.consumed[item] ?? 0)">
        <span :style="{ height: (row.production?.produced[item] ?? 0) / maxBar * 100 + '%' }" />
        <i :style="{ height: (row.production?.consumed[item] ?? 0) / maxBar * 100 + '%' }" /><small>{{ row.day }}</small>
      </div>
    </div><p v-else>{{ t('alpha.noHistory') }}</p>
    <div class="subheading"><h3>{{ t('alpha.logistics') }}</h3><span>{{ t('alpha.routes', { links: report.links, carts: state.logistics.shipments.length }) }}</span></div>
    <div class="industry-rows">
      <article v-for="{ building, route } of rows" :key="building.uid" class="building-bulk-row">
        <strong>{{ contentT(state.content, 'buildings', building.kind, 'name') }} · {{ building.x }}, {{ building.y }}</strong>
        <span>{{ route ? t('alpha.connected', { minutes: route.duration, efficiency: Math.round(route.efficiency * 100) }) : t('alpha.noRoad') }}</span>
        <small v-if="shortage(building)">{{ t('alpha.shortage', { items: shortage(building) }) }}</small>
        <small>{{ t('alpha.efficiency', { done: range?.industries[building.uid]?.batches ?? 0, total: range?.industries[building.uid]?.attempts ?? 0 }) }}
          · {{ t('alpha.cash', { income: gold(range?.industries[building.uid]?.income ?? 0), expenses: gold(range?.industries[building.uid]?.expenses ?? 0) }) }}</small>
      </article>
    </div>
    <div class="subheading"><h3>{{ t('alpha.chains') }}</h3></div>
    <div class="industry-rows"><article v-for="def of chain" :key="def.id" class="building-bulk-row">
      <strong>{{ contentT(state.content, 'buildings', def.id, 'name') }}</strong>
      <small>{{ Object.entries(def.input).map(([id, num]) => num + ' × ' + name(id)).join(' + ') || t('alpha.localInput') }} → {{ Object.entries(def.output).map(([id, num]) => num + ' × ' + name(id)).join(' + ') }}</small>
      <small v-if="def.id === 'ore-quarry'">{{ t('district.quarry') }}</small>
      <small v-if="def.id === 'smelter'" v-for="(recipe, index) in foundryRecipes()" :key="index">{{ Object.entries(recipe.input).map(([id, num]) => num + ' × ' + name(id)).join(' + ') }} → {{ Object.entries(recipe.output).map(([id, num]) => num + ' × ' + name(id)).join(' + ') }}</small>
    </article></div>
  </div>
</template>
