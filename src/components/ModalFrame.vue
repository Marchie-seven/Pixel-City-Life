<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { ArrowLeft, X } from 'lucide-vue-next'
import { t } from '../i18n'
import LocalePicker from './LocalePicker.vue'
const props = defineProps<{ title: string; label?: string; wide?: boolean; fullMap?: boolean; active: boolean; parent?: string }>()
const emit = defineEmits<{ close: []; back: [] }>()
const frame = ref<HTMLElement>()
let opener: HTMLElement | undefined
let focused: HTMLElement | undefined

function keydown(event: KeyboardEvent) {
  if (!props.active || event.key !== 'Tab') return
  const focusable = [...(frame.value?.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled]),a[href],[tabindex="0"]') ?? [])]
    .filter(element => element.getClientRects().length && !element.closest('[inert]'))
  if (!focusable.length) { event.preventDefault(); return }
  const first = focusable[0], last = focusable.at(-1)!
  if (event.shiftKey && (document.activeElement === first || document.activeElement === frame.value)) { event.preventDefault(); last.focus() }
  if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
}
async function restoreFocus() {
  await nextTick()
  if (props.active) (focused?.isConnected && focused.getClientRects().length ? focused : frame.value)?.focus({ preventScroll: true })
}
watch(() => props.active, active => {
  if (active) void restoreFocus()
  else if (frame.value?.contains(document.activeElement)) focused = document.activeElement as HTMLElement
})
onMounted(() => {
  opener = document.activeElement as HTMLElement | undefined
  void restoreFocus()
  document.addEventListener('keydown', keydown, true)
})
onUnmounted(() => {
  document.removeEventListener('keydown', keydown, true)
  if (props.active && opener?.getClientRects().length) opener.focus({ preventScroll: true })
})
</script>
<template>
  <Teleport to="body">
    <div v-show="active" class="modal-backdrop" :inert="!active" @pointerdown.self="emit('close')">
      <section ref="frame" role="dialog" aria-modal="true" :aria-label="title" tabindex="-1" class="modal-panel" :class="{ wide, 'full-map-panel': fullMap }">
        <header class="modal-header">
          <div class="modal-heading">
            <button v-if="parent" class="modal-back button" :aria-label="t('dev.backTo', { parent })" @click="emit('back')"><ArrowLeft :size="16" /> {{ t('dev.back') }}</button>
            <div v-if="label" class="eyebrow">{{ label }}</div><h2>{{ title }}</h2>
          </div>
          <div class="modal-actions">
            <LocalePicker />
            <button class="icon-button" :title="t('ui.close')" :aria-label="t('ui.close')" @click="emit('close')"><X :size="19" /></button>
          </div>
        </header>
        <div class="modal-scroll"><slot /></div>
      </section>
    </div>
  </Teleport>
</template>
