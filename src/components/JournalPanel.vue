<script setup lang="ts">
import { computed, ref } from 'vue'
import { Check, ChevronRight, ClipboardList, Gift, Sparkles } from 'lucide-vue-next'
import type { GameState, Outcome, QuestDef } from '../types/game'
import { accept, available, claim, dailyQuest, progress, selectEvent } from '../game/systems/narrative'
import { defaultContent } from '../data/content'
import { textFields } from '../data/content-strings'
import { contentT, gold, t } from '../i18n'
const props = defineProps<{ state: GameState; tick: number; initial: 'quests' | 'events' }>()
const emit = defineEmits<{ result: [value: Outcome]; change: [] }>()
const tab = ref(props.initial)
const filter = ref<'active' | 'available' | 'complete'>('active')
const empty = { active: 'quest.emptyActive', available: 'quest.emptyAvailable', complete: 'quest.emptyComplete' }
const entries = computed(() => {
  void props.tick
  return props.state.content.quests.filter(quest => filter.value === 'available'
    ? available(props.state, quest) : props.state.quests[quest.id]?.status === filter.value)
})
const events = computed(() => {
  void props.tick
  return props.state.activeEvents.flatMap(active => {
    const def = props.state.content.events.find(event => event.id === active.id)
    return def ? [{ active, def }] : []
  })
})
function done(quest: QuestDef) { return quest.objectives.every(obj => progress(props.state, quest, obj) >= obj.count) }
function report(value: Outcome) { if (value.ok) emit('change'); emit('result', value) }
function rewardText(quest: QuestDef) {
  const amount = quest.reward.reduce((sum, effect) => sum + (effect.gold ?? 0), 0)
  return amount ? t('quest.rewardGold', { gold: gold(amount) }) : t('quest.reward')
}
function chronicle(entry: GameState['eventLog'][number]) {
  const sources = [props.state.content, defaultContent]
  for (const source of sources) {
    const definition = source.events.find(event => event.id === entry.id)
    const field = Object.entries(textFields('events', definition)).find(([key, value]) => value === entry.text && (key === 'name' || key.endsWith('.reply')))
    if (field) return contentT(props.state.content, 'events', entry.id, field[0], entry.text)
  }
  return entry.text
}
</script>
<template>
  <div class="button-row panel-tabs"><button class="button" :class="{ primary: tab === 'quests' }" @click="tab = 'quests'"><ClipboardList :size="16" /> {{ t('quest.list') }}</button><button class="button" :class="{ primary: tab === 'events' }" @click="tab = 'events'"><Sparkles :size="16" /> {{ t('hud.news') }}</button></div>
  <div v-if="tab === 'quests'">
    <div class="segmented"><button v-for="value in (['active', 'available', 'complete'] as const)" :key="value" :class="{ selected: filter === value }" @click="filter = value">{{ t('quest.' + value) }}</button></div>
    <section v-for="quest in entries" :key="quest.id" class="quest-entry">
      <div class="subheading">
        <h3>{{ contentT(state.content, 'quests', quest.id, 'name') }}</h3>
        <span class="soft-tag">{{ quest.type === 'daily' && dailyQuest(state)?.id === quest.id ? t('quest.today', { type: t('quest.daily') }) : t('quest.' + quest.type) }}</span>
      </div>
      <p>{{ contentT(state.content, 'quests', quest.id, 'description') }}</p>
      <div v-for="(obj, index) in quest.objectives" :key="index" class="quest-objective">
        <span class="check-box" :class="{ done: (filter === 'complete' || progress(state, quest, obj) >= obj.count) }"><Check v-if="filter === 'complete' || progress(state, quest, obj) >= obj.count" :size="12" /></span>
        {{ contentT(state.content, 'quests', quest.id, 'objectives.' + index + '.text') }}
        <span class="count">{{ t('ui.progress', { count: filter === 'complete' ? obj.count : Math.min(obj.count, progress(state, quest, obj)), total: obj.count }) }}</span>
      </div>
      <button v-if="filter === 'active'" class="button" :class="{ primary: done(quest) }" :disabled="!done(quest)" @click="report(claim(state, quest.id))"><Gift :size="15" /> {{ rewardText(quest) }}</button>
      <template v-if="filter === 'available'">
        <span v-if="quest.giver" class="quest-giver">{{ t('quest.speak', { name: contentT(state.content, 'npcs', quest.giver, 'name') }) }}</span>
        <button v-else class="button primary" @click="report(accept(state, quest.id))">{{ t('quest.accept') }} <ChevronRight :size="15" /></button>
      </template>
    </section>
    <div v-if="!entries.length" class="empty-box">{{ t(empty[filter]) }}</div>
  </div>
  <div v-else>
    <section v-for="{ active, def } in events" :key="active.id" class="quest-entry">
      <div class="subheading"><h3>{{ contentT(state.content, 'events', def.id, 'name') }}</h3><span class="soft-tag">{{ t('event.until', { day: active.expires }) }}</span></div>
      <p>{{ contentT(state.content, 'events', def.id, 'description') }}</p>
      <p v-if="active.choice !== undefined" class="notice">{{ contentT(state.content, 'events', def.id, 'choices.' + active.choice + '.reply') }}</p>
      <div v-else class="choice-list"><button v-for="(_, index) in def.choices" :key="index" class="button" @click="report(selectEvent(state, active.id, index))">{{ contentT(state.content, 'events', def.id, 'choices.' + index + '.text') }} <ChevronRight :size="15" /></button></div>
    </section>
    <div v-if="!events.length" class="empty-box">{{ t('event.quiet') }}</div>
    <div v-if="state.eventLog.length" class="event-history"><h3>{{ t('event.chronicle') }}</h3><p v-for="(entry, index) in state.eventLog.slice(-8).reverse()" :key="index"><span>{{ t('ui.day', { day: entry.day }) }}</span> {{ chronicle(entry) }}</p></div>
  </div>
</template>

