<script setup lang="ts">
import { titles } from '../game/systems/leadership'
import { computed, ref } from 'vue'
import { contentT, gold, t } from '../i18n'
import { cooperate, delivery, deliveryQuote, regionalTrade, regionState, regionTerms, settlements, type Settlement } from '../game/systems/region'
import type { GameState, Outcome } from '../types/game'
const props = defineProps<{ state: GameState; tick: number }>()
const emit = defineEmits<{ action: [value: Outcome] }>()
const selected = ref<Settlement>('alder')
const quantity = ref(5)
const town = computed(() => settlements.find(town => town.id === selected.value)!)
const terms = computed(() => { void props.tick; return regionTerms(props.state, selected.value) })
const quote = computed(() => { void props.tick; return deliveryQuote(props.state, selected.value) })
const relation = computed(() => { void props.tick; return regionState(props.state, selected.value) })
</script>
<template>
  <div class="region-panel">
    <p>{{ t('living.regionLead') }}</p>
    <div class="regional-chart" style="background-image: linear-gradient(15deg,#253e32bd,#52674840),url('./assets/valley.png')">
      <button v-for="place of settlements" :key="place.id" class="region-pin" :class="{ selected: selected === place.id }" :style="{ left: place.x + '%', top: place.y + '%' }" @click="selected = place.id">{{ t('living.town.' + place.id) }}</button>
    </div>
    <div class="subheading"><h3>{{ t('living.town.' + town.id) }}</h3><small>{{ t('living.regionStats', { population: town.population, level: town.level, relation: relation.relation }) }}</small></div>
    <p>{{ t('living.townTrade.' + town.id) }}</p>
    <p v-if="terms.locked && terms.gate" class="notice">{{ t('alpha.tradeGate', { rank: t('living.rank.' + titles[terms.gate.rank].id), stage: t('stage.' + terms.gate.stage), tech: t('living.tech.' + terms.gate.technology) }) }}</p>
    <p v-if="terms.festival" class="notice">{{ t('living.marketFestivalNotice', { name: t('living.town.' + town.id) }) }}</p>
    <label>{{ t('shop.quantity') }}<input v-model.number="quantity" type="number" step="1" min="1" max="35" /></label>
    <div class="choice-list">
      <button class="button" :disabled="!Number.isInteger(quantity) || quantity < 1 || quantity > terms.importLimit" @click="emit('action', regionalTrade(state, town.id, 'import', quantity))">{{ t('living.importGoods', { item: contentT(state.content, 'items', town.offers, 'name'), value: gold(terms.importCost * quantity), count: terms.importLimit }) }}</button>
      <button class="button" :disabled="!Number.isInteger(quantity) || quantity < 1 || quantity > terms.exportLimit" @click="emit('action', regionalTrade(state, town.id, 'export', quantity))">{{ t('living.exportGoods', { item: contentT(state.content, 'items', town.needs, 'name'), value: gold(terms.exportPrice * quantity), count: terms.exportLimit }) }}</button>
    </div>
    <section v-if="quote" class="research-queue">
      <h3>{{ t('living.regionalContract') }}</h3>
      <p>{{ t('living.contractQuote', { item: contentT(state.content, 'items', quote.item, 'name'), quantity: quote.quantity, reward: gold(quote.reward) }) }}</p>
      <p v-if="terms.locked || state.rank < 1">{{ t('living.contractRank') }}</p>
      <p v-else-if="quote.status === 'done'">{{ t('living.contractComplete') }}</p>
      <button v-else class="button" @click="emit('action', delivery(state, town.id, quote.status === 'active'))">{{ t(quote.status === 'active' ? 'living.contractDeliver' : 'living.contractAccept') }}</button>
    </section>
    <h3>{{ t('living.cooperation') }}</h3>
    <div class="choice-list">
      <button v-for="action of (['aid', 'festival', 'study'] as const)" :key="action" class="button" @click="emit('action', cooperate(state, town.id, action))">{{ t('living.regionAction.' + action) }}</button>
    </div>
  </div>
</template>
