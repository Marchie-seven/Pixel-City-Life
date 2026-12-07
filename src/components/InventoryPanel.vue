<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Trash2 } from 'lucide-vue-next'
import type { GameState, Outcome } from '../types/game'
import { artIcon } from '../game/art/icons'
import { byCount, storage, storageSpace } from '../game/systems/economy'
import { discardItem, discardLimit, DISCARD_CONFIRM_AT } from '../game/systems/inventory'
import { contentT, n, t } from '../i18n'

const props = defineProps<{ state: GameState; tick: number; cancel: number }>()
const emit = defineEmits<{ action: [result: Outcome]; seed: [id: string]; eat: [id: string]; edit: [editing: boolean] }>()
const selected = ref('')
const amount = ref<number | string>(1)
const confirmation = ref<number>()
const revision = ref(0)
const used = computed(() => { void props.tick; void revision.value; return byCount(props.state.bag) })
const capacity = computed(() => { void props.tick; return storage(props.state) })
const free = computed(() => storageSpace(props.state, used.value))
const rows = computed(() => {
  void props.tick; void revision.value
  return props.state.content.items.filter(item => props.state.bag[item.id] > 0).map(item => ({
    ...item, seed: props.state.content.crops.find(crop => crop.seed === item.id)?.id, limit: discardLimit(props.state, item.id),
  }))
})
const limit = computed(() => rows.value.find(item => item.id === selected.value)?.limit ?? 0)
const quantity = computed(() => Number(amount.value))
const valid = computed(() => Number.isSafeInteger(quantity.value) && quantity.value > 0 && quantity.value <= limit.value)
const name = (id: string) => contentT(props.state.content, 'items', id, 'name')
function closeEditor() {
  selected.value = ''; amount.value = 1; confirmation.value = undefined
  emit('edit', false)
}
watch(() => props.cancel, closeEditor)
function open(id: string) {
  selected.value = id; amount.value = 1; confirmation.value = undefined
  emit('edit', true)
}
function submit(count: number) {
  if (!Number.isSafeInteger(count) || count < 1 || count > limit.value) return
  if (count >= DISCARD_CONFIRM_AT) confirmation.value = count
  else commit(count)
}
function commit(count: number) {
  const result = discardItem(props.state, selected.value, count)
  emit('action', result)
  if (result.ok) {
    revision.value++
    closeEditor()
  } else confirmation.value = undefined
}
</script>

<template>
  <div class="inventory-panel">
    <div class="subheading"><h3>{{ t('bag.items') }}</h3>
      <span class="soft-tag inventory-capacity" aria-live="polite">{{ Number.isFinite(capacity)
        ? t('bag.capacity', { used: n(used), capacity: n(capacity), free: n(free) })
        : t('bag.unlimited', { used: n(used) }) }}</span>
    </div>
    <div class="market-list">
      <article v-for="item in rows" :key="item.id" class="inventory-row">
        <img :src="artIcon(item.art)" alt="" />
        <div><strong>{{ name(item.id) }} <span class="soft-tag">×{{ n(state.bag[item.id]) }}</span></strong><small>{{ contentT(state.content, 'items', item.id, 'description') }}</small>
          <small v-if="!item.limit">{{ t('bag.protected') }}</small></div>
        <div class="button-row inventory-actions">
          <button v-if="item.seed" class="button" @click="emit('seed', item.seed)">{{ t('bag.equipSeed') }}</button>
          <button v-else-if="item.energy" class="button" @click="emit('eat', item.id)">{{ t('bag.eat', { energy: item.energy }) }}</button>
          <button v-if="item.limit" class="button" :aria-label="t('bag.discardItem', { item: name(item.id) })" @click="open(item.id)"><Trash2 :size="15" />{{ t('bag.discard') }}</button>
        </div>
        <div v-if="selected === item.id" class="inventory-discard">
          <template v-if="confirmation !== undefined">
            <p role="status">{{ t('bag.discardQuestion', { count: n(confirmation), item: name(item.id) }) }}</p>
            <div class="button-row">
              <button class="button danger" :disabled="confirmation > limit" @click="commit(confirmation)">{{ t('bag.confirmDiscard') }}</button>
              <button class="button" @click="confirmation = undefined">{{ t('ui.cancel') }}</button>
            </div>
          </template>
          <template v-else>
            <div class="inventory-quantity">
              <label>{{ t('bag.discardQuantity') }}<input v-model.number="amount" type="number" min="1" :max="limit" step="1" /></label>
              <input :value="valid ? quantity : 1" type="range" min="1" :max="Math.max(1, limit)" :aria-label="t('bag.discardSlider')" @input="amount = Number(($event.target as HTMLInputElement).value)" />
              <button class="button" :disabled="!limit" @click="amount = limit">{{ t('bag.maximum') }}</button>
            </div>
            <p v-if="limit < state.bag[item.id]">{{ t('bag.reserved', { count: n(state.bag[item.id] - limit) }) }}</p>
            <div class="button-row">
              <button class="button danger" :disabled="!valid" @click="submit(quantity)">{{ t('bag.discard') }}</button>
              <button class="button" :disabled="limit !== state.bag[item.id]" @click="submit(limit)">{{ t('bag.discardAll') }}</button>
              <button class="button" @click="closeEditor">{{ t('ui.cancel') }}</button>
            </div>
          </template>
        </div>
      </article>
    </div>
    <slot />
  </div>
</template>

<style scoped>
.inventory-capacity { white-space: normal; }
.market-list .inventory-row { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; }
.inventory-actions { justify-content: flex-end; }
.inventory-discard .button-row { justify-content: flex-start; }
.inventory-discard { grid-column: 1 / -1; padding: .55rem .65rem; border: 1px solid #d8c39e; border-radius: 6px; background: #f9efd9; }
.inventory-quantity { display: grid; grid-template-columns: minmax(5rem, .6fr) minmax(5rem, 1fr) auto; align-items: end; gap: .5rem; margin-bottom: .5rem; }
.inventory-quantity input { width: 100%; min-width: 0; accent-color: #577351; }
.inventory-quantity input[type=range] { align-self: center; }
@media (max-width: 480px) {
  .market-list .inventory-row { display: grid; grid-template-columns: auto 1fr; }
  .inventory-actions { grid-column: 1 / -1; justify-content: flex-start; }
}
</style>
