<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { t } from '../i18n'
import { artIcon, tools } from '../game/art/icons'
import type { Tool } from '../types/game'
const props = defineProps<{ tool: Tool }>()
const emit = defineEmits<{ pick: [value: Tool]; close: [] }>()
const current = ref<HTMLButtonElement>()
const entries = computed(() => tools.map((tool, index) => {
  const angle = (index / tools.length - .25) * Math.PI * 2
  return { ...tool, x: 50 + Math.cos(angle) * 35.5, y: 50 + Math.sin(angle) * 35.5 }
}))
onMounted(() => { void nextTick(() => current.value?.focus()) })
</script>
<template>
  <div class="wheel-shade" @pointerdown.self="emit('close')">
    <div class="tool-wheel" role="dialog" :aria-label="t('living.tools')">
      <button ref="current" class="wheel-center" @click="emit('close')"><img :src="artIcon(tool)" alt="" /><strong>{{ t('tool.' + tool) }}</strong><small>Esc</small></button>
      <button v-for="entry in entries" :key="entry.id" class="wheel-spoke" :class="{ selected: entry.id === props.tool }" :aria-pressed="entry.id === props.tool" :aria-label="t('tool.' + entry.id)" :style="{ left: entry.x + '%', top: entry.y + '%' }" @click="emit('pick', entry.id)">
        <img :src="artIcon(entry.id)" alt="" /><span>{{ t('tool.' + entry.id) }}</span><kbd>{{ entry.key }}</kbd>
      </button>
    </div>
  </div>
</template>

