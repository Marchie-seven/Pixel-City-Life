<script setup lang="ts">
import { computed } from 'vue'
import { debugEnabled } from '../game/systems/debugRules'
import { artIcon } from '../game/art/icons'
import { cancelResearch, queueResearch, technologies, technology } from '../game/systems/research'
import DependencyTree from './DependencyTree.vue'
import { contentT, n, t } from '../i18n'
import type { GameState, Outcome } from '../types/game'
const props = defineProps<{ state: GameState; tick: number }>()
const emit = defineEmits<{ action: [value: Outcome]; build: [] }>()
const queue = computed(() => { void props.tick; return props.state.research.queue.flatMap(id => { const def = technology(id); return def ? [def] : [] }) })
</script>
<template>
  <div class="research-panel">
    <div class="subheading research-head"><strong>{{ t('living.scienceCount', { points: n(state.research.points) }) }}</strong><button class="button" @click="emit('build')">{{ t('build.build') }}</button></div>
    <p>{{ t('living.scienceLead') }}</p>
    <section class="research-queue">
      <h3>{{ t('living.queue') }} {{ queue.length }}/3</h3>
      <p v-if="!queue.length">{{ t('living.queueEmpty') }}</p>
      <div v-for="(def, index) of queue" :key="def.id" class="research-row">
        <span><strong>{{ t('living.tech.' + def.id) }}</strong><small>{{ t(index ? 'living.researchWaiting' : 'living.researchRunning', { elapsed: state.research.elapsed, max: def.minutes }) }}</small></span>
        <progress v-if="!index" :aria-label="t('living.tech.' + def.id)" :value="state.research.elapsed" :max="def.minutes" />
        <button class="button" @click="emit('action', cancelResearch(state, def.id))">{{ t('ui.cancel') }}</button>
      </div>
    </section>
    <DependencyTree :nodes="technologies" :revision="tick">
      <template #default="{ id }">
      <article v-for="def of [technology(id)!]" :key="id" class="tech-card" :class="{ discovered: state.research.unlocked.includes(def.id) }">
        <div class="tech-title"><img :src="artIcon(def.icon)" alt="" /><strong>{{ t('living.tech.' + def.id) }}</strong></div>
        <details><summary>{{ t('alpha.techDetails') }}</summary><p>{{ t('living.techEffect.' + def.id) }}</p><small v-for="building of state.content.buildings.filter(b => b.technology === def.id)" :key="building.id">{{ contentT(state.content, 'buildings', building.id, 'name') }}</small></details>
        <small>{{ t('living.scienceCost', { points: def.cost, minutes: def.minutes }) }}</small>
        <small v-if="def.requires.length">{{ t('living.sciencePrior', { name: def.requires.map(id => t('living.tech.' + id)).join(' · ') }) }}</small>
        <small v-if="def.requires.some(id => !state.research.unlocked.includes(id))">{{ t('alpha.techLocked') }}</small>
        <button v-if="state.research.unlocked.includes(def.id)" class="button" @click="emit('build')">{{ t('living.discovered') }}</button>
        <button v-else class="button" :disabled="state.research.queue.includes(def.id) || !debugEnabled(state, 'science') && state.research.points < def.cost || state.research.queue.length >= 3 || def.requires.some(id => !state.research.unlocked.includes(id))" @click="emit('action', queueResearch(state, def.id))">{{ t(state.research.queue.includes(def.id) ? 'living.researchWaiting' : 'living.startResearch') }}</button>
      </article>
      </template>
    </DependencyTree>
  </div>
</template>
