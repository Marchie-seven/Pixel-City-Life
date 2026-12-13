<script setup lang="ts">
import { computed } from 'vue'
import { Check, ChevronRight, Compass, Home, Landmark, Sprout } from 'lucide-vue-next'
import { contentT, gold, n, t, text } from '../i18n'
import type { GameState } from '../types/game'
import { needsStudy } from '../game/systems/narrative'
import { housingSummary } from '../game/systems/housing'
import { councilReport, townPerks, type AdviceAction } from '../game/systems/advisor'
import { MIGRATION_SATISFACTION } from '../game/systems/economy'
const props = defineProps<{ state: GameState; tick: number }>()
const emit = defineEmits<{ navigate: [action: AdviceAction | 'research' | 'policies' | 'journal'] }>()
const report = computed(() => { void props.tick; return councilReport(props.state) })
const homes = computed(() => { void props.tick; return housingSummary(props.state) })
const measure = (value: number, key: string) => key === 'gold' ? gold(value) : key === 'satisfaction' ? t('ui.percent', { count: value }) : n(value)
</script>
<template>
  <section class="council-sheet council-growth">
    <div class="subheading"><h3><Landmark :size="18" /> {{ t('town.next') }}</h3><strong v-if="report.requirements.length" class="soft-tag">{{ t('stage.' + (state.stage + 1)) }}</strong></div>
    <p v-if="!report.requirements.length">{{ t('town.max') }}</p>
    <div v-else class="growth-grid">
      <article v-for="goal in report.requirements" :key="goal.key" class="growth-metric" :class="{ met: goal.current >= goal.goal }">
        <div><strong>{{ t('town.' + goal.key) }}</strong><span v-if="goal.current >= goal.goal"><Check :size="13" /> {{ t('town.met') }}</span><span v-else>{{ t('town.remaining', { count: measure(goal.goal - goal.current, goal.key) }) }}</span></div>
        <progress :value="Math.min(goal.current, goal.goal)" :max="goal.goal" :aria-label="t('town.' + goal.key)" />
        <small>{{ t('town.stageState', { current: measure(goal.current, goal.key), goal: measure(goal.goal, goal.key) }) }}</small>
      </article>
    </div>
    <div v-if="report.development.next" class="advisor-list">
      <article><p>{{ (report.development.next.met.science ? '✓ ' : '○ ') + t('phase.science', { name: t('living.tech.' + report.development.next.technology) }) }}</p><button class="button" @click="emit('navigate', 'research')">{{ t('phase.reviewScience') }}</button></article>
      <p v-if="needsStudy(state)">{{ t('path.study') }}</p>
      <article><p>{{ (report.development.next.met.policy ? '✓ ' : '○ ') + t('phase.policy', { name: t('alpha.policy.' + report.development.next.policy) }) }}</p><button class="button" @click="emit('navigate', 'policies')">{{ t('phase.reviewPolicy') }}</button></article>
      <article v-if="report.development.next.quest"><p>{{ (report.development.next.met.quest ? '✓ ' : '○ ') + t('phase.quest', { name: contentT(state.content, 'quests', report.development.next.quest, 'name') }) }}</p><button class="button" @click="emit('navigate', 'journal')">{{ t('phase.reviewQuest') }}</button></article>
      <p v-else>{{ t('phase.missingQuest') }}</p>
      <p>{{ t('phase.reward', { cap: n(report.development.next.capacity), points: report.development.next.governance }) }}</p>
    </div>
    <div v-if="report.requirements.length" class="council-unlocks">
      <strong><Sprout :size="15" /> {{ t('town.unlocks') }}</strong>
      <div class="button-row"><span v-for="def in report.unlocks" :key="def.id" class="soft-tag">{{ contentT(state.content, 'buildings', def.id, 'name') }}</span></div>
      <p>{{ t('town.perk.' + townPerks[state.stage + 1]) }}</p>
    </div>
  </section>
  <section class="council-sheet">
    <div class="subheading"><h3><Home :size="18" /> {{ t('town.migration') }}</h3></div>
    <p>{{ t('district.migrationRule', { goal: MIGRATION_SATISFACTION }) }}</p>
    <p>{{ t('district.migrationFactors', { cap: report.forecast.migrationCap, food: report.forecast.foodCapacity, demand: report.forecast.demand, score: report.forecast.prosperityScore }) }}</p>
    <dl class="migration-facts">
      <div><dt>{{ t('phase.cap') }}</dt><dd>{{ n(report.development.cap) }}</dd></div>
      <div><dt>{{ t('housing.population') }}</dt><dd>{{ state.population }}</dd></div>
      <div><dt>{{ t('housing.capacity') }}</dt><dd>{{ homes.total }}</dd></div>
      <div><dt>{{ t('housing.housed') }}</dt><dd>{{ homes.housed }}</dd></div>
      <div><dt>{{ t('town.freeHomes') }}</dt><dd>{{ homes.free }}</dd></div>
      <div><dt>{{ t('housing.unhoused') }}</dt><dd>{{ homes.unhoused }}</dd></div>
      <div><dt>{{ t('town.freeJobs') }}</dt><dd>{{ report.jobs }} / {{ report.stats.jobs }}</dd></div>
      <div><dt>{{ t('town.provisions') }}</dt><dd>{{ report.availableFood }} / {{ report.foodRequired }}</dd></div>
      <div><dt>{{ t('town.expectedMood') }}</dt><dd>{{ report.satisfaction }}%</dd></div>
    </dl>
    <p class="migration-summary" :class="{ blocked: report.blocks.length }">{{ report.blocks.length ? t('town.blocked') : t('town.arrivals', { count: report.arrivals }) }}</p>
    <ul v-if="report.blocks.length" class="migration-blocks"><li v-for="issue in report.blocks" :key="issue">{{ t(issue === 'populationCap' && !report.development.next ? 'phase.finalCap' : 'town.block.' + issue) }}</li></ul>
  </section>
  <section class="council-sheet">
    <div class="subheading"><h3><Compass :size="18" /> {{ t('advisor.title') }}</h3></div>
    <div v-if="report.advice.length" class="advisor-list">
      <article v-for="advice in report.advice" :key="advice.text.key">
        <p>{{ text(advice.text, state.content) }}</p>
        <button class="button" @click="emit('navigate', advice.action)">{{ t('advisor.' + advice.action) }} <ChevronRight :size="14" /></button>
      </article>
    </div>
    <p v-else>{{ t('advisor.clear') }}</p>
  </section>
</template>
