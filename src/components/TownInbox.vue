<script setup lang="ts">
import { Bell, Check, CloudRain, Coins, Hammer, Home, Package, Sprout, Star } from 'lucide-vue-next'
import type { GameState } from '../types/game'
import { gameClock, t, text } from '../i18n'
import { label, msg } from '../types/localization'
import { noticeText } from '../game/systems/noticeText'
defineProps<{ state: GameState; tick: number }>()
const icons = { stage: Star, quest: Check, ready: Check, migration: Home, ripe: Sprout, supplies: Package, finance: Coins, event: CloudRain, research: Sprout, appointment: Star, regional: Package, construction: Hammer }
</script>
<template>
  <div v-if="!state.notices.length" class="empty-box">{{ t('notice.empty') }}</div>
  <ol v-else class="town-inbox" :data-tick="tick">
    <li v-for="(notice, index) in state.notices.slice().reverse()" :key="index">
      <span class="notice-icon"><component :is="icons[notice.kind] ?? Bell" :size="17" /></span>
      <div>
        <strong>{{ text(noticeText(notice), state.content) }}</strong>
        <small>{{ t('ui.day', { day: notice.day }) }} · {{ gameClock(notice.minute) }}</small>
        <p v-if="notice.kind === 'stage' && state.content.buildings.some(def => def.stage === notice.amount && (!def.technology || state.research.unlocked.includes(def.technology)))">
          {{ text(msg('notice.unlocks', { names: state.content.buildings.filter(def => def.stage === notice.amount && (!def.technology || state.research.unlocked.includes(def.technology))).map(def => label('buildings', def.id, 'name')) }), state.content) }}
        </p>
      </div>
    </li>
  </ol>
</template>
