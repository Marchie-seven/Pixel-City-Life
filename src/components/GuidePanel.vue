<script setup lang="ts">
import { Moon, Sprout } from 'lucide-vue-next'
import { t } from '../i18n'
import type { TutorialState } from '../types/game'
const props = defineProps<{ tutorial: TutorialState; tips: boolean; initial?: string }>()
const emit = defineEmits<{ rest: []; restart: []; skip: []; tips: [] }>()
const actions = ['walk', 'interact', 'tool', 'panel', 'zoom', 'menu'] as const
const subjects = ['controls', 'farming', 'trade', 'building', 'quests', 'time', 'navigation', 'residents', 'research'] as const
</script>
<template>
  <div class="help-panel">
    <p v-if="tutorial.status === 'complete'" class="notice">{{ t('tutorial.done') }}</p>
    <div class="help-topics">
      <details v-for="topic in subjects" :key="topic" :open="topic === (props.initial ?? 'controls')">
        <summary>{{ t('help.' + topic) }}</summary>
        <dl v-if="topic === 'controls'"><div v-for="action in actions" :key="action"><dt>{{ t('guide.' + action + 'Keys') }}</dt><dd>{{ t('guide.' + action) }}</dd></div></dl>
        <p v-else>{{ t(topic === 'farming' ? 'guide.farming' : 'help.' + topic + 'Text') }}</p>
      </details>
    </div>
    <div class="button-row guide-actions">
      <button class="button" @click="emit('rest')"><Moon :size="16" /> {{ t('rest.endDay') }}</button>
      <button class="button" @click="emit('restart')"><Sprout :size="16" /> {{ t('tutorial.restart') }}</button>
      <button v-if="tutorial.status === 'active'" class="button" @click="emit('skip')">{{ t('tutorial.skip') }}</button>
      <button v-if="!tips && tutorial.status === 'active'" class="button" @click="emit('tips')">{{ t('tutorial.reopen') }}</button>
    </div>
  </div>
</template>
