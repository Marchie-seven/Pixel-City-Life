<script setup lang="ts">
import { computed, ref } from 'vue'
import { t } from '../i18n'
const props = defineProps<{ nodes: readonly { id: string; requires: readonly string[] }[]; revision: number; rowHeight?: number }>()
const zoom = ref(1)
const viewport = ref<HTMLElement>()
let drag: { x: number; y: number; left: number; top: number } | undefined
const layout = computed(() => {
  const levels = new Map<string, number>()
  const rows: number[] = []
  return props.nodes.map(node => {
    const level = node.requires.reduce((max, id) => Math.max(max, (levels.get(id) ?? 0) + 1), 0)
    levels.set(node.id, level)
    const row = rows[level] ?? 0
    rows[level] = row + 1
    return { ...node, x: 25 + level * 236, y: 20 + row * (props.rowHeight ?? 190) }
  })
})
const size = computed(() => ({ width: Math.max(510, ...layout.value.map(node => node.x + 216)), height: Math.max(260, ...layout.value.map(node => node.y + (props.rowHeight ?? 190) - 7)) }))
const edges = computed(() => layout.value.flatMap(node => node.requires.flatMap(id => {
  const prior = layout.value.find(entry => entry.id === id)
  return prior ? [{ id: id + node.id, path: 'M ' + (prior.x + 196) + ' ' + (prior.y + 34) + ' C ' + (prior.x + 216) + ' ' + (prior.y + 34) + ', ' + (node.x - 20) + ' ' + (node.y + 34) + ', ' + node.x + ' ' + (node.y + 34) }] : []
})))
function resize(amount: number) { zoom.value = Math.max(.7, Math.min(1.5, Math.round((zoom.value + amount) * 100) / 100)) }
function down(e: PointerEvent) {
  if (!viewport.value || e.button !== 0 || (e.target as Element).closest('article, button, select')) return
  drag = { x: e.clientX, y: e.clientY, left: viewport.value.scrollLeft, top: viewport.value.scrollTop }
  viewport.value.setPointerCapture(e.pointerId)
}
function move(e: PointerEvent) {
  if (drag && viewport.value) { viewport.value.scrollLeft = drag.left - e.clientX + drag.x; viewport.value.scrollTop = drag.top - e.clientY + drag.y }
}
</script>
<template>
  <div class="tree-controls button-row">
    <button class="button" :aria-label="t('living.zoomOut')" @click="resize(-.15)">−</button>
    <button class="button" :aria-label="t('living.zoomIn')" @click="resize(.15)">+</button>
    <button class="button" @click="zoom = 1; viewport?.scrollTo(0,0)">{{ t('alpha.resetGraph') }}</button>
    <small>{{ t('alpha.graphHint') }}</small>
  </div>
  <div ref="viewport" class="dependency-viewport" @pointerdown="down" @pointermove="move" @pointerup="drag = undefined" @pointercancel="drag = undefined">
    <div class="dependency-scaled" :style="{ width: size.width * zoom + 'px', height: size.height * zoom + 'px' }">
      <div class="dependency-layout" :style="{ width: size.width + 'px', height: size.height + 'px', transform: 'scale(' + zoom + ')' }">
        <svg :width="size.width" :height="size.height" aria-hidden="true"><path v-for="edge of edges" :key="edge.id" :d="edge.path" /></svg>
        <div v-for="node of layout" :key="node.id" class="dependency-node" :style="{left: node.x + 'px', top: node.y + 'px'}">
          <slot :id="node.id" :revision="revision" />
        </div>
      </div>
    </div>
  </div>
</template>
