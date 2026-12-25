<script setup lang="ts">
import {targetPlace} from "../game/systems/frontier"
import { computed, onMounted, ref } from 'vue'
import { ChevronRight, ClipboardList, Compass, Gift, Sparkles } from 'lucide-vue-next'
import type { GameState, Outcome, QuestDef } from '../types/game'
import { accept, available, claim, dailyQuest, needsStudy, readyToSubmit, selectEvent } from '../game/systems/narrative'
import { defaultContent } from '../data/content'
import { textFields } from '../data/content-strings'
import { contentT, gold, t } from '../i18n'
import QuestDetails from './QuestDetails.vue'
const props = defineProps<{ state: GameState; tick: number; initial: 'quests' | 'events'; focus?: string; hasLocation?: boolean }>()
const emit = defineEmits<{ result: [value: Outcome]; change: []; track: [id: string | null]; locate: [id: string] }>()
const tab = ref(props.initial)
const filter = ref<'active' | 'available' | 'complete'>('active')
const category = ref<'all' | QuestDef['type']>('all')
const empty = { active: 'quest.emptyActive', available: 'quest.emptyAvailable', complete: 'quest.emptyComplete' }
const entries = computed(() => {
  void props.tick
  return props.state.content.quests.filter(quest => (category.value === 'all' || quest.type === category.value)
    && (filter.value === 'available' ? available(props.state, quest) : props.state.quests[quest.id]?.status === filter.value))
})
const events = computed(() => {
  void props.tick
  return props.state.activeEvents.flatMap(active => {
    const def = props.state.content.events.find(event => event.id === active.id)
    return def ? [{ active, def }] : []
  })
})
const focused = ref<HTMLElement>()
onMounted(() => { if (props.focus) focused.value?.querySelector('.quest-entry.focused')?.scrollIntoView({ block: 'nearest' }) })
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
  <div v-if="tab === 'quests'" ref="focused">
    <article v-if="state.realm && (category==='main'||category==='all') && (state.realm.transfer && filter==='active'||state.realm.office==='elm' && filter==='complete')" class="notice">
      <strong>主线 · 前往城镇 · {{targetPlace(state)?.name}}</strong>
      <p>{{state.realm.office==='elm'?'已就职':state.realm.transfer?.reached?'已到达城镇，请到钟楼南门打开职位面板办理就职':'步行或乘火车前往目标城镇'}} · 钟楼镇公所 (175, 65)</p>
    </article>
    <div class="segmented"><button v-for="value in (['active', 'available', 'complete'] as const)" :key="value" :class="{ selected: filter === value }" @click="filter = value">{{ t('quest.' + value) }}</button></div>
    <label class="quest-filter">{{ t('v041.questFilter') }}<select v-model="category"><option value="all">{{ t('v041.allQuests') }}</option><option v-for="type in (['main', 'side', 'daily'] as const)" :key="type" :value="type">{{ t('quest.' + type) }}</option></select></label>
    <section v-for="quest in entries" :key="quest.id" class="quest-entry" :class="{ focused: focus === quest.id, tracked: state.trackedQuest === quest.id }">
      <div class="subheading">
        <h3 v-if="filter === 'active'"><button class="quest-title" :aria-pressed="state.trackedQuest === quest.id" @click="emit('track', quest.id)">
          <Compass :size="16" /> {{ contentT(state.content, 'quests', quest.id, 'name') }}
        </button></h3>
        <h3 v-else>{{ contentT(state.content, 'quests', quest.id, 'name') }}</h3>
        <span class="soft-tag quest-category" :data-type="quest.type">{{ quest.type === 'daily' && dailyQuest(state)?.id === quest.id ? t('quest.today', { type: t('quest.daily') }) : t('quest.' + quest.type) }}</span>
      </div>
      <p>{{ contentT(state.content, 'quests', quest.id, 'description') }}</p>
      <QuestDetails :state="state" :quest="quest" :tick="tick" />
      <p v-if="quest.type === 'daily' && filter !== 'complete' && needsStudy(state)">{{ t('path.study') }}</p>
      <div v-if="filter === 'active'" class="button-row">
        <button v-if="state.trackedQuest !== quest.id" class="button" @click="emit('track', quest.id)"><Compass :size="15" /> {{ t('quest.track') }}</button>
        <template v-else>
          <button class="button" @click="emit('track', null)">{{ t('quest.untrack') }}</button>
          <button v-if="hasLocation" class="button" @click="emit('locate', quest.id)">{{ t('quest.locate') }}</button>
        </template>
        <button v-if="!quest.giver" class="button" :class="{ primary: readyToSubmit(state, quest) }" :disabled="!readyToSubmit(state, quest)" @click="report(claim(state, quest.id))"><Gift :size="15" /> {{ rewardText(quest) }}</button>
        <button v-else-if="readyToSubmit(state, quest)" class="button primary" @click="emit('locate', quest.id)">{{ t('quest.submitOnMap') }}</button>
      </div>
      <p v-if="filter === 'active' && quest.giver && readyToSubmit(state, quest)" class="quest-return">{{ t('quest.returnTo', { name: contentT(state.content, 'npcs', quest.giver, 'name') }) }}</p>
      <template v-if="filter === 'available'">
        <span v-if="quest.giver" class="quest-giver">{{ t('quest.speak', { name: contentT(state.content, 'npcs', quest.giver, 'name') }) }}</span>
        <button v-else class="button primary" @click="report(accept(state, quest.id))">{{ t('quest.accept') }} <ChevronRight :size="15" /></button>
      </template>
    </section>
    <template v-if="filter === 'active' && category === 'main'">
      <details v-for="later in state.content.quests.filter(q => q.type === 'main' && q.after && !state.quests[q.id])" :key="later.id" class="quest-entry">
        <summary>{{ contentT(state.content, 'quests', later.id, 'name') }} · {{ t('path.prior', { name: contentT(state.content, 'quests', later.after!, 'name') }) }}</summary>
        <QuestDetails :state="state" :quest="later" :tick="tick" />
      </details>
    </template>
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
