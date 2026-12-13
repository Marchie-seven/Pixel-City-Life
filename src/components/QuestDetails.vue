<script setup lang="ts">
import { Check, Gift } from 'lucide-vue-next'
import { contentT, gold, t, text } from '../i18n'
import type { GameState, QuestDef } from '../types/game'
import { progress } from '../game/systems/narrative'
import { objectiveMethod } from '../game/systems/questGuide'
defineProps<{ state: GameState; quest: QuestDef; tick?: number }>()
</script>
<template>
  <div class="quest-details">
    <div v-for="(obj, index) in quest.objectives" :key="index" class="quest-goal">
      <div class="quest-objective">
        <span class="check-box" :class="{ done: state.quests[quest.id]?.status === 'complete' || progress(state, quest, obj) >= obj.count }">
          <Check v-if="state.quests[quest.id]?.status === 'complete' || progress(state, quest, obj) >= obj.count" :size="12" />
        </span>
        {{ contentT(state.content, 'quests', quest.id, 'objectives.' + index + '.text') }}
        <span class="count">{{ state.quests[quest.id]?.status === 'complete' ? obj.count : Math.min(obj.count, progress(state, quest, obj)) }}/{{ obj.count }}</span>
      </div>
      <progress :max="obj.count" :value="state.quests[quest.id]?.status === 'complete' ? obj.count : Math.min(obj.count, progress(state, quest, obj))" :aria-label="contentT(state.content, 'quests', quest.id, 'objectives.' + index + '.text')" />
      <template v-if="quest.type === 'main' && state.quests[quest.id]?.status !== 'complete' && progress(state, quest, obj) < obj.count">
        <strong>{{ t('town.remaining', { count: obj.count - progress(state, quest, obj) }) }}</strong>
        <template v-for="def in state.content.buildings.filter(d => obj.metric === 'build' && d.id === obj.target)" :key="def.id">
          <small v-if="state.stage < def.stage">{{ t('path.build', { stage: t('stage.' + def.stage) }) }}</small>
          <small v-if="def.technology && !state.research.unlocked.includes(def.technology)">{{ t('phase.science', { name: t('living.tech.' + def.technology) }) }}</small>
        </template>
      </template>
      <small class="objective-method">{{ text(objectiveMethod(obj)) }}</small>
    </div>
    <div class="quest-rewards" v-if="quest.reward.length">
      <strong><Gift :size="14" /> {{ t('quest.rewards') }}</strong>
      <template v-for="(effect, index) in quest.reward" :key="index">
        <span v-if="effect.gold">{{ gold(effect.gold) }}</span>
        <span v-for="(count, item) in effect.items" :key="item">{{ t('ui.amount', { count, name: contentT(state.content, 'items', item, 'name') }) }}</span>
        <span v-for="(amount, npc) in effect.friendship" :key="npc">{{ t('quest.friendReward', { name: contentT(state.content, 'npcs', npc, 'name'), amount: (amount > 0 ? '+' : '') + amount }) }}</span>
        <span v-if="effect.satisfaction">{{ t('city.satisfaction') }} {{ effect.satisfaction > 0 ? '+' : '' }}{{ effect.satisfaction }}</span>
        <span v-if="effect.population">{{ t('city.residents') }} {{ effect.population > 0 ? '+' : '' }}{{ effect.population }}</span>
        <span v-if="effect.energy">{{ t('hud.stamina') }} {{ effect.energy > 0 ? '+' : '' }}{{ effect.energy }}</span>
      </template>
    </div>
  </div>
</template>
