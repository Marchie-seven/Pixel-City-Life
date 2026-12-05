<script setup lang="ts">
import { computed } from 'vue'
import { n, t } from '../i18n'
import { appoint, leadership } from '../game/systems/leadership'
import type { GameState, Outcome } from '../types/game'
const props = defineProps<{ state: GameState; tick: number }>()
const emit = defineEmits<{ action: [value: Outcome] }>()
const progress = computed(() => { void props.tick; return leadership(props.state) })
</script>
<template>
  <div class="leadership-panel">
    <h3>{{ t('living.rank.' + progress.active.id) }}</h3>
    <p>{{ t('living.rankStory.' + progress.active.id) }}</p>
    <template v-if="progress.next">
      <div class="subheading"><h3>{{ t('living.rank.' + progress.next.id) }}</h3><span>{{ t('living.nextRank') }}</span></div>
      <dl class="rank-goals">
        <div v-for="goal of progress.milestones" :key="goal.key">
          <dt>{{ t('living.rankGoal.' + goal.key) }}</dt>
          <dd><progress :value="Math.min(goal.current, goal.target)" :max="Math.max(1, goal.target)" /> {{ n(goal.current) }} / {{ n(goal.target) }} <strong v-if="goal.met" :aria-label="t('living.requirementMet')">✓</strong></dd>
        </div>
      </dl>
      <p>{{ t('living.rankStory.' + progress.next.id) }}</p>
      <button class="button primary" :disabled="!progress.eligible" @click="emit('action', appoint(state))">{{ t('living.appoint') }}</button>
    </template>
  </div>
</template>
