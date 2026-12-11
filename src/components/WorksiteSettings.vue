<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Building, GameState, Outcome } from '../types/game'
import { msg } from '../types/localization'
import { zoneName } from '../game/art/districtMap'
import { districtType, occupationDistrict, workRadius } from '../game/systems/worksites'
import { jobSites, professions } from '../game/systems/residents'
import { t } from '../i18n'
const props = defineProps<{ state: GameState; building: Building; tick: number }>()
const emit = defineEmits<{ change: [outcome: Outcome]; map: [] }>()
const name = ref(props.building.name ?? '')
const district = ref(props.building.workZone ?? '')
const recipe = ref(props.building.recipe ?? '')
const kind = computed(() => districtType(props.state, props.building))
const zones = computed(() => {
  void props.tick
  const matching = new Set(professions.filter(role => jobSites(props.state, role).includes(props.building)).map(occupationDistrict).filter(Boolean))
  if (kind.value) matching.add(kind.value)
  return props.state.zones.filter(zone => !matching.size || matching.has(zone.kind))
})
function save() {
  const label = name.value.trim()
  if (label) props.building.name = label
  else delete props.building.name
  if (district.value === '') delete props.building.workZone
  else if (zones.value.some(zone => zone.id === district.value)) props.building.workZone = Number(district.value)
  if (recipe.value === 'tools') props.building.recipe = 'tools'
  else delete props.building.recipe
  emit('change', { ok: true, text: msg('phase.worksiteSaved') })
}
</script>
<template>
  <form class="worksite-card" @submit.prevent="save">
    <label>{{ t('phase.worksiteName') }} <input v-model="name" maxlength="42" /></label>
    <label>{{ t('phase.district') }} <select v-model="district"><option value="">{{ t('phase.defaultDistrict') }}</option><option v-if="district !== '' && !zones.some(zone => zone.id === district)" :value="district" disabled>{{ t('phase.deletedDistrict') }}</option><option v-for="zone in zones" :key="zone.id" :value="zone.id">{{ zoneName(zone) }}</option></select></label>
    <label v-if="building.kind === 'workshop'">{{ t('phase.recipe') }} <select v-model="recipe"><option value="">{{ t('phase.bricks') }}</option><option value="tools">{{ t('phase.tools') }}</option></select></label>
    <p v-if="kind === 'forestry' || kind === 'mining'">{{ t('phase.range', { radius: workRadius(building) }) }}</p>
    <div class="button-row"><button class="button primary">{{ t('phase.saveWorksite') }}</button><button type="button" class="button" @click="emit('map')">{{ t('phase.viewWorksite') }}</button></div>
  </form>
</template>
