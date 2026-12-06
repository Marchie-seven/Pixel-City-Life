<script setup lang="ts">
import { computed } from 'vue'
import type { Valley } from '../game/engine'
import type { Outcome } from '../types/game'
import { activePolicy, policies, policyLocked, setPolicy, type Policy } from '../game/systems/governance'
import { prosperity } from '../game/systems/prosperity'
import { titles } from '../game/systems/leadership'
import { gold, t } from '../i18n'
import DependencyTree from './DependencyTree.vue'
const props = defineProps<{ valley: Valley; tick: number }>()
const emit = defineEmits<{ action: [value: Outcome] }>()
const state = computed(() => props.valley.state)
const report = computed(() => { void props.tick; return prosperity(state.value, props.valley.transport) })
const policy = (id: string) => policies.find(def => def.id === id)!
function toggle(id: string) { emit('action', setPolicy(state.value, id as Policy, report.value.score)) }
</script>
<template>
  <div class="governance-panel">
    <div class="subheading"><h3>{{ t('alpha.policies') }}</h3><strong>{{ t('alpha.points', { points: state.governance.points }) }} · {{ t('alpha.score', { score: report.score }) }}</strong></div>
    <p>{{ t('alpha.policyHint') }}</p>
    <DependencyTree :nodes="policies" :revision="tick">
      <template #default="{ id }">
        <article class="tech-card" :class="{ discovered: activePolicy(state, policy(id).id) }">
          <strong>{{ t('alpha.policy.' + id) }}</strong>
          <p>{{ t('alpha.policyEffect.' + id) }}</p>
          <small>{{ t('alpha.policyCost', { points: policy(id).cost, upkeep: gold(policy(id).upkeep) }) }}</small>
          <small>{{ t('alpha.policyGate', { rank: t('living.rank.' + titles[policy(id).rank].id), score: policy(id).prosperity }) }}</small>
          <button class="button" :disabled="!activePolicy(state, policy(id).id) && policyLocked(state, policy(id), report.score)" @click="toggle(id)">{{ t(activePolicy(state, policy(id).id) ? 'alpha.revoke' : 'alpha.enact') }}</button>
        </article>
      </template>
    </DependencyTree>
  </div>
</template>
