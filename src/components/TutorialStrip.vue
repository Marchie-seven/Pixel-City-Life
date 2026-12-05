<script setup lang="ts">
import { computed } from 'vue'
import { CircleHelp, Sprout, X } from 'lucide-vue-next'
import { t } from '../i18n'
import type { TutorialState } from '../types/game'
import { tutorialSteps } from '../game/systems/tutorial'
const props = defineProps<{ status: TutorialState['status']; stepIndex: number }>()
const emit = defineEmits<{ help: [section: string]; hide: []; skip: [] }>()
const step = computed(() => tutorialSteps[props.stepIndex])
const topics = { walk: 'controls', talk: 'controls', gather: 'farming', till: 'farming', plant: 'farming', water: 'farming', harvest: 'farming', sell: 'trade', build: 'building', town: 'building' }
</script>
<template>
  <section v-if="status === 'active' && step" class="tutorial-strip" :aria-label="t('tutorial.title')">
    <span class="tutorial-icon"><Sprout :size="20" /></span>
    <div class="tutorial-copy">
      <small>{{ t('tutorial.title') }} · {{ t('tutorial.progress', { step: stepIndex + 1, total: tutorialSteps.length }) }}</small>
      <strong>{{ t('tutorial.' + step.id) }}</strong>
      <p>{{ t('tutorial.' + step.id + 'Hint') }}</p>
    </div>
    <button class="card-icon" :aria-label="t('tutorial.stepHelp')" :title="t('tutorial.stepHelp')" @click="emit('help', topics[step.id])"><CircleHelp :size="17" /></button>
    <button class="card-icon tutorial-skip" @click="emit('skip')">{{ t('living.skip') }}</button>
    <button class="card-icon" :aria-label="t('tutorial.hide')" :title="t('tutorial.hide')" @click="emit('hide')"><X :size="17" /></button>
  </section>
</template>
