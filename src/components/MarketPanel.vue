<script setup lang="ts">
import { computed, ref } from 'vue'
import { artIcon } from '../game/art/icons'
import { stock } from '../game/systems/debugRules'
import { byCount, MAX_ORDER, maxTrade, prices, stockOnHand, storage } from '../game/systems/economy'
import { contentT, gold, t } from '../i18n'
import { locales } from '../types/localization'
import type { GameState } from '../types/game'
const props = defineProps<{ state: GameState; tick: number; locked: boolean }>()
const emit = defineEmits<{ trade: [id: string, quantity: number, direction: 'buy' | 'sell'] }>()
const tradeType = ref<'buy' | 'sell'>('buy')
const tradeQuantity = ref(1)
const tradeSelection = ref('')
const shopFilter = ref('')
const ct = (category: 'items', id: string, path: string) => contentT(props.state.content, category, id, path)
const storeItems = computed(() => {
  void props.tick
  const { state } = props
  return state.content.items.filter(item => prices(state, item.id)[tradeType.value] > 0
    && (tradeType.value === 'buy' || stock(state, item.id) > 0)
    && [item.name, ...locales.map(language => contentT(state.content, 'items', item.id, 'name', undefined, language))].some(name => name.toLocaleLowerCase().includes(shopFilter.value.trim().toLocaleLowerCase())))
})
const tradeItem = computed(() => storeItems.value.find(item => item.id === tradeSelection.value) ?? storeItems.value[0])
const tradeCap = computed(() => { void props.tick; return tradeItem.value ? maxTrade(props.state, tradeItem.value.id, tradeType.value) : 0 })
const movement = (id: string) => {
  const prior = props.state.ledger.at(-1)?.quotes?.[id]?.[tradeType.value]
  return prior === undefined ? undefined : prices(props.state, id)[tradeType.value] - prior
}
const validQuantity = computed(() => Number.isInteger(tradeQuantity.value) && tradeQuantity.value >= 1 && tradeQuantity.value <= MAX_ORDER)
function tradeBy(delta: number) { tradeQuantity.value = Math.max(1, Math.min(MAX_ORDER, (Number(tradeQuantity.value) || 1) + delta)) }
</script>
<template>
<div>
        <div class="market-controls">
          <div class="segmented"><button v-for="kind in (['buy', 'sell'] as const)" :key="kind" :class="{ selected: tradeType === kind }" @click="tradeType = kind">{{ t('shop.' + kind) }}</button></div>
          <input v-model="shopFilter" type="search" :aria-label="t('shop.filter')" :placeholder="t('shop.find')" />
          <div class="trade-summary"><strong>{{ gold(state.gold) }}</strong> · {{ Number.isFinite(storage(state)) ? t('living.marketCapacity', { used: byCount(state.bag), capacity: storage(state) }) : t('bag.unlimited', { used: byCount(state.bag) }) }}</div>
          <div class="order-editor">
            <label>{{ t('shop.quantity') }}<input v-model.number="tradeQuantity" type="number" min="1" :max="MAX_ORDER" step="1" /></label>
            <input v-model.number="tradeQuantity" type="range" min="1" :max="MAX_ORDER" :aria-label="t('living.quantitySlider')" />
            <div class="button-row">
              <button v-for="amount in [-10, -1, 1, 10]" :key="amount" class="button" @click="tradeBy(amount)">{{ amount > 0 ? '+' : '' }}{{ amount }}</button>
              <button class="button" :disabled="!tradeCap" @click="tradeQuantity = tradeCap">{{ t('living.maximum', { amount: tradeCap }) }}</button>
            </div>
            <label>{{ t('living.quoteItem') }}<select v-model="tradeSelection"><option value="">{{ tradeItem ? ct('items', tradeItem.id, 'name') : t('shop.empty') }}</option><option v-for="item in storeItems" :key="item.id" :value="item.id">{{ ct('items', item.id, 'name') }}</option></select></label>
            <strong v-if="tradeItem && validQuantity">{{ t('living.orderTotal', { amount: gold(prices(state, tradeItem.id)[tradeType] * tradeQuantity) }) }}</strong>
          </div>
        </div>
        <div class="market-list"><article v-for="item in storeItems" :key="item.id">
          <img :src="artIcon(item.art)" alt="" /><div><strong>{{ ct('items', item.id, 'name') }}</strong><small>{{ ct('items', item.id, 'description') }}</small><small>{{ t('living.marketStockLine', { market: stockOnHand(state, item.id), bag: state.bag[item.id] ?? 0 }) }}</small><small v-if="movement(item.id) !== undefined">{{ t('alpha.priceTrend', { delta: (movement(item.id)! > 0 ? '+' : '') + movement(item.id) }) }}</small></div>
          <button class="button" :disabled="locked || !validQuantity || tradeQuantity > maxTrade(state, item.id, tradeType)" @click="emit('trade', item.id, tradeQuantity, tradeType)">{{ t(tradeType === 'buy' ? 'shop.buyPrice' : 'shop.sellPrice', { price: gold(prices(state, item.id)[tradeType] * (validQuantity ? tradeQuantity : 0)) }) }}</button>
        </article><div v-if="!storeItems.length" class="empty-box">{{ t('shop.empty') }}</div></div>
      </div>
</template>
