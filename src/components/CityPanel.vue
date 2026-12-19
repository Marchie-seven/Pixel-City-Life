<script setup lang="ts">
import { stageLabel } from '../game/systems/leadership'
import FinancePanel from "./FinancePanel.vue"
import { computed, ref } from 'vue'
import { contentT, gold, n, t } from '../i18n'
import { Activity, ArrowDownRight, ArrowUpRight, Check, Coins, Heart, House, Users } from 'lucide-vue-next'
import type { GameState } from '../types/game'
import { cityStats, stages } from '../game/systems/economy'
import type { AdviceAction } from '../game/systems/advisor'
import TownCouncil from './TownCouncil.vue'
const props = defineProps<{ valley: import('../game/engine').Valley; state: GameState; tick: number; ledger: boolean }>()
const emit = defineEmits<{ changed:[]; navigate: [action: AdviceAction | 'research' | 'policies' | 'journal'] }>()
const stats = computed(() => { void props.tick; return cityStats(props.state) })
const range = ref<'cash' | 'resources'>('cash')
const resource = ref('food')
const rows = computed(() => { void props.tick; return props.state.ledger.slice(-12) })
const maximum = computed(() => Math.max(1, ...rows.value.flatMap(row => range.value === 'cash' ? [row.income, row.expenses] : [row.resources[resource.value] ?? 0])))
const today = computed(() => { void props.tick; return [props.state.dayIncome, props.state.dayExpenses] })
</script>
<template>
  <div v-if="!ledger">
    <div class="stat-grid">
      <div><Users :size="18" /><small>{{ t('city.residents') }}</small><strong>{{ state.population }} / {{ stats.housing }}</strong></div>
      <div><Activity :size="18" /><small>{{ t('city.employed') }}</small><strong>{{ Math.round(100*Object.values(state.residents).filter(p=>p.workplace && p.profession).length/Math.max(1,state.population)) }}%</strong></div>
      <div><Heart :size="18" /><small>{{ t('city.satisfaction') }}</small><strong>{{ state.satisfaction }}%</strong></div>
      <div><House :size="18" /><small>{{ t('city.buildings') }}</small><strong>{{ stats.operating }}</strong></div>
    </div>
    <TownCouncil :state="state" :tick="tick" @navigate="emit('navigate', $event)" />
    <details class="town-directory">
      <summary>{{ t('city.stages') }} · {{ t(stageLabel(state.stage,state.rank)) }}</summary>
      <div class="stage-list"><div v-for="(step, i) in stages" :key="i" :class="{ current: i === state.stage }">
        <span class="stage-marker"><Check v-if="i < state.stage" :size="15" /><template v-else>{{ i + 1 }}</template></span>
        <span><strong>{{ t('stage.' + i) }}</strong><small>{{ t('phase.stageCap', { cap: n(step.cap) }) }}</small></span>
      </div></div>
    </details>
    <div class="subheading"><h3>{{ t('city.neighbours') }}</h3><span>{{ t('city.profiles', { count: state.content.npcs.length }) }}</span></div>
    <div class="profile-grid"><article v-for="npc in state.content.npcs" :key="npc.id" :style="{ '--npc-color': npc.color }">
      <div><strong>{{ contentT(state.content, 'npcs', npc.id, 'name') }}</strong><small>{{ t('city.profile', { job: contentT(state.content, 'npcs', npc.id, 'job'), personality: contentT(state.content, 'npcs', npc.id, 'personality') }) }}</small></div>
      <p>{{ contentT(state.content, 'npcs', npc.id, 'bio') }}</p><span><Heart :size="13" /> {{ state.friendships[npc.id] ?? 0 }} / 100</span>
    </article></div>
  </div>
  <div v-else>
    <FinancePanel @changed="emit('changed')" :valley="valley" :tick="tick" :state="state" />
    <div class="stat-grid">
      <div><Coins :size="18" /><small>{{ t('ledger.treasury') }}</small><strong>{{ gold(state.gold) }}</strong></div>
      <div><ArrowUpRight :size="18" /><small>{{ t('ledger.todayIncome') }}</small><strong>{{ gold(today[0]) }}</strong></div>
      <div><ArrowDownRight :size="18" /><small>{{ t('ledger.todaySpent') }}</small><strong>{{ gold(today[1]) }}</strong></div>
      <div><House :size="18" /><small>{{ t('ledger.upkeep') }}</small><strong>{{ gold(stats.upkeep) }}</strong></div>
    </div>
    <div class="subheading">
      <h3>{{ t('ledger.settlement') }}</h3>
      <div class="button-row"><button class="button" :class="{ primary: range === 'cash' }" @click="range = 'cash'">{{ t('ledger.cash') }}</button><button class="button" :class="{ primary: range === 'resources' }" @click="range = 'resources'">{{ t('ledger.resources') }}</button></div>
    </div>
    <label v-if="range === 'resources'" class="resource-select">{{ t('ledger.resource') }} <select v-model="resource"><option value="food">{{ t('ledger.food') }}</option><option value="wood">{{ t('ledger.wood') }}</option><option value="stone">{{ t('ledger.stone') }}</option><option value="brick">{{ t('ledger.brick') }}</option></select></label>
    <div v-if="rows.length" class="ledger-chart" :aria-label="t(range === 'cash' ? 'ledger.cashChart' : 'ledger.resourceChart')" role="img">
      <div v-for="row in rows" :key="row.day" :title="range === 'cash' ? t('ledger.cashBar', { day: row.day, income: gold(row.income), expenses: gold(row.expenses) }) : t('ledger.resourceBar', { day: row.day, quantity: n(row.resources[resource] ?? 0), net: n(row.changes[resource] ?? 0) })" class="bar-group">
        <div class="plot-bars"><i :style="{ height: (range === 'cash' ? row.income : (row.resources[resource] ?? 0)) / maximum * 100 + '%' }"></i><i v-if="range === 'cash'" class="expense" :style="{ height: row.expenses / maximum * 100 + '%' }"></i></div>
        <small>{{ row.day }}</small>
      </div>
    </div>
    <div v-else class="empty-box">{{ t('ledger.empty') }}</div>
    <div v-if="rows.length && range === 'cash'" class="chart-key"><span><i /> {{ t('ledger.income') }}</span><span><i class="expense" /> {{ t('ledger.expenses') }}</span></div>
    <table v-if="rows.length" class="ledger-table">
      <thead><tr><th>{{ t('ledger.day') }}</th><template v-if="range === 'cash'"><th>{{ t('ledger.income') }}</th><th>{{ t('ledger.expenses') }}</th><th>{{ t('ledger.balance') }}</th></template><template v-else><th>{{ t('ledger.stock') }}</th><th>{{ t('ledger.change') }}</th></template></tr></thead>
      <tbody><tr v-for="row in [...rows].reverse()" :key="row.day"><td>{{ row.day }}</td><template v-if="range === 'cash'"><td>{{ gold(row.income) }}</td><td>{{ gold(row.expenses) }}</td><td>{{ gold(row.gold) }}</td></template><template v-else><td>{{ row.resources[resource] ?? 0 }}</td><td>{{ row.changes[resource] ?? 0 }}</td></template></tr></tbody>
    </table>
  </div>
</template>
