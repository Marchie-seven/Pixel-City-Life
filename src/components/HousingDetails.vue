<script setup lang="ts">
import { computed } from 'vue'
import type { Building, GameState } from '../types/game'
import { homeCapacity } from '../game/systems/housing'
import { contentT, t } from '../i18n'

const props = defineProps<{ state: GameState; building: Building; tick: number }>()
const capacity = computed(() => { void props.tick; return homeCapacity(props.state, props.building) })
const occupants = computed(() => {
  void props.tick
  return props.state.content.npcs.filter(npc => props.state.homes[npc.id] === props.building.uid)
})
</script>

<template>
  <section class="worksite-card housing-details">
    <strong>{{ t('housing.occupancy', { count: occupants.length, capacity }) }}</strong>
    <p v-if="building.construction">{{ t('housing.underConstruction') }}</p>
    <p v-else-if="!occupants.length">{{ t('housing.empty') }}</p>
    <div v-else class="button-row">
      <span v-for="npc in occupants" :key="npc.id" class="soft-tag">{{ contentT(state.content, 'npcs', npc.id, 'name') }}</span>
    </div>
  </section>
</template>
