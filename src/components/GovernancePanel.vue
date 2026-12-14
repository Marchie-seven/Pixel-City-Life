<script setup lang="ts">
import { stageLabel } from '../game/systems/leadership'
import { computed } from 'vue'
import type { Valley } from '../game/engine'
import type { Outcome } from '../types/game'
import { activePolicy, policies, policyGaps, policyLocked, setPolicy, type Policy } from '../game/systems/governance'
import { prosperity } from '../game/systems/prosperity'
import { leadership, titles } from '../game/systems/leadership'
import { gold, t } from '../i18n'
import DependencyTree from './DependencyTree.vue'
const props = defineProps<{ valley: Valley; tick: number }>()
const emit = defineEmits<{ leadership: []; action: [value: Outcome] }>()
const state = computed(() => props.valley.state)
const report = computed(() => { void props.tick; return prosperity(state.value, props.valley.transport) })
const policy = (id: string) => policies.find(def => def.id === id)!
const office = computed(() => { void props.tick; return leadership(state.value, props.valley.transport) })
function missing(id: string) {
  const def = policy(id)
  const gaps = policyGaps(state.value, def, report.value.score)
  return [
    gaps.rank && t('living.rank.' + titles[def.rank].id),
    gaps.score && t('alpha.score', { score: def.prosperity }),
    ...gaps.requires.map(key => t('alpha.policy.' + key)),
    gaps.points && t('alpha.points', { points: gaps.points }),
  ].filter(Boolean).join(' · ')
}
function toggle(id: string) { emit('action', setPolicy(state.value, id as Policy, report.value.score)) }
</script>
<template>
  <div class="governance-panel">
    <div class="subheading"><h3>{{ t('alpha.policies') }}</h3><strong>{{ t('alpha.points', { points: state.governance.points }) }} · {{ t('alpha.score', { score: report.score }) }}</strong></div>
    <p>{{ t('alpha.policyHint') }}</p>
    <button class="button" @click="emit('leadership')">{{ t('living.leadership') }} · {{ t('living.rank.' + office.active.id) }}<span v-if="office.next"> → {{ t('living.rank.' + office.next.id) }}</span></button>
    <p v-if="office.next">{{ office.eligible ? t('living.appoint') : office.milestones.filter(m => !m.met).map(m => t('living.rankGoal.' + m.key) + ' ' + (m.key === 'stage' ? t(stageLabel(m.target,state.rank+1)) : m.current + '/' + m.target)).join(' · ') }}</p>
    <p>{{ t('path.policyScore', { score: report.metrics.find(m => m.id === 'policy')?.value ?? 0, count: state.governance.active.length }) }} · {{ t('path.policies') }}</p>
    <DependencyTree :nodes="policies" :row-height="260" :revision="tick">
      <template #default="{ id }">
        <article class="tech-card" :class="{ discovered: activePolicy(state, policy(id).id) }">
          <strong>{{ t('alpha.policy.' + id) }}</strong>
          <small v-if="!activePolicy(state, policy(id).id) && missing(id)" class="policy-gap">{{ t('path.missing', { list: missing(id) }) }}</small>
          <p>{{ t('alpha.policyEffect.' + id) }}</p>
          <small>{{ t('alpha.policyCost', { points: policy(id).cost, upkeep: gold(policy(id).upkeep) }) }}</small>
          <small>{{ t('alpha.policyGate', { rank: t('living.rank.' + titles[policy(id).rank].id), score: policy(id).prosperity }) }}</small>
          <button class="button" :disabled="!activePolicy(state, policy(id).id) && policyLocked(state, policy(id), report.score)" @click="toggle(id)">{{ t(activePolicy(state, policy(id).id) ? 'alpha.revoke' : 'alpha.enact') }}</button>
        </article>
      </template>
    </DependencyTree>
  </div>
</template>
<style scoped>
.governance-panel .tech-card { height: 248px }
.policy-gap { color: #893b21; font-weight: bold }
</style>
