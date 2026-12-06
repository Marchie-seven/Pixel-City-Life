<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Valley } from '../game/engine'
import type { Outcome } from '../types/game'
import { applyBuildingBatch, buildingBatch, materialLabels, type BuildingBulk } from '../game/systems/planning'
import { footprint } from '../game/footprint'
import { buildingSprite } from '../game/art/sprites'
import { contentT, gold, t, text } from '../i18n'
const props = defineProps<{ valley: Valley; tick: number; confirming: boolean }>()
const emit = defineEmits<{ action: [outcome: Outcome]; confirmation: [value: boolean] }>()
const selected = ref<string[]>([])
const filter = ref('')
const operation = ref<BuildingBulk>('upgrade')
const state = computed(() => props.valley.state)
const icons = new Map<string, string>()
const rows = computed(() => {
  void props.tick
  return state.value.buildings.filter(b => state.value.content.buildings.find(d => d.id === b.kind)?.art !== 'road')
    .map(b => ({ ...b, def: state.value.content.buildings.find(d => d.id === b.kind), name: contentT(state.value.content, 'buildings', b.kind, 'name') }))
    .filter(b => b.name.toLocaleLowerCase().includes(filter.value.trim().toLocaleLowerCase()))
})
const quote = computed(() => { void props.tick; return buildingBatch(state.value, selected.value, operation.value) })
function artwork(row: typeof rows.value[number]) {
  const key = row.kind + ':' + row.level + ':' + (row.orientation ?? 0)
  if (!icons.has(key) && row.def) {
    const { width, height } = footprint(row.def, row.orientation)
    icons.set(key, buildingSprite(row.def.art, width, height, row.level, row.kind, row.orientation).toDataURL())
  }
  return icons.get(key)
}
function execute() {
  if (operation.value === 'remove' && !props.confirming) emit('confirmation', true)
  else { emit('action', applyBuildingBatch(props.valley, selected.value, operation.value)); emit('confirmation', false) }
}
</script>
<template>
  <div class="bulk-panel">
    <div class="order-editor">
      <input type="search" v-model="filter" :aria-label="t('alpha.buildingSearch')" :placeholder="t('alpha.buildingSearch')" />
      <label>{{ t('alpha.action') }}<select v-model="operation" @change="emit('confirmation', false)"><option v-for="action in ['upgrade', 'repair', 'remove']" :key="action" :value="action">{{ t('alpha.operation.' + action) }}</option></select></label>
    </div>
    <div class="button-row"><button class="button" @click="selected = rows.map(row => row.uid)">{{ t('alpha.selectVisible') }}</button><button class="button" @click="selected = []; emit('confirmation', false)">{{ t('alpha.clear') }}</button></div>
    <div class="building-bulk-list">
      <label v-for="row of rows" :key="row.uid" class="building-bulk-row">
        <input type="checkbox" :value="row.uid" v-model="selected" @change="emit('confirmation', false)" />
        <img :src="artwork(row)" alt="" /><span>{{ row.name }} · {{ row.x }}, {{ row.y }}<small>{{ t('build.level', { level: row.level, condition: row.condition }) }}</small></span>
      </label>
    </div>
    <div class="notice">
      <strong>{{ t('alpha.bulkQuote', { count: quote.targets.length, skipped: quote.skipped, cost: gold(quote.cost) }) }}</strong>
      <p v-if="Object.keys(quote.materials).length">{{ materialLabels(state, quote.materials).map(entry => text(entry, state.content)).join(' · ') }}</p>
      <p v-if="!quote.outcome.ok">{{ text(quote.outcome.text, state.content) }}</p>
      <p v-if="confirming">{{ t('alpha.confirmRemoval', { count: quote.targets.length }) }}</p>
      <button class="button primary" :disabled="!quote.outcome.ok" @click="execute">{{ t(confirming ? 'build.confirmRemoval' : 'alpha.applyBatch') }}</button>
      <button v-if="confirming" class="button" @click="emit('confirmation', false)">{{ t('ui.cancel') }}</button>
    </div>
  </div>
</template>
