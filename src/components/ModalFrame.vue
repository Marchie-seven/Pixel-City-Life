<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { X } from 'lucide-vue-next'
import { t } from '../i18n'
import LocalePicker from './LocalePicker.vue'
const props = defineProps<{ title: string; label?: string; wide?: boolean; fullMap?: boolean }>()
const emit = defineEmits<{ close: [] }>()
const frame = ref<HTMLElement>()
let before: HTMLElement | null
function keydown(event: KeyboardEvent) {
  if (event.key === 'Escape') { event.stopPropagation(); emit('close'); return }
  if (event.key !== 'Tab') return
  const focusable = [...(frame.value?.querySelectorAll<HTMLElement>('button:not([disabled]),input,textarea,select,a[href],[tabindex="0"]') ?? [])]
  if (!focusable.length) return
  const first = focusable[0], last = focusable.at(-1)!
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
  if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
}
onMounted(() => {
  before = document.activeElement as HTMLElement | null
  frame.value?.focus()
  document.addEventListener('keydown', keydown, true)
})
onUnmounted(() => { document.removeEventListener('keydown', keydown, true); before?.focus() })
</script>
<template>
  <Teleport to="body">
    <div class="modal-backdrop" @pointerdown.self="emit('close')">
      <section ref="frame" role="dialog" aria-modal="true" :aria-label="props.title" tabindex="-1" class="modal-panel" :class="{ wide, 'full-map-panel': fullMap }">
        <header class="modal-header">
          <div><div v-if="label" class="eyebrow">{{ label }}</div><h2>{{ title }}</h2></div>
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

