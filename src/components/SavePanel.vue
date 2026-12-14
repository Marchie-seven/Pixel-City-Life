<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from 'vue'
import { saveDate, settlementName, t, text } from '../i18n'
import { errorText, LocalizedError, msg } from '../types/localization'
import { dayOfSeason, seasonOf, yearOf } from '../game/systems/calendar'
import WorldPreview from './WorldPreview.vue'
import { worldTypes, type WorldType } from '../game/generation'
import { Download, FileUp, FolderOpen, Save, Sprout, Trash2 } from 'lucide-vue-next'
import { useSession } from '../stores/session'
import { downloadJSON, SLOTS, type Slot, type SlotInfo } from '../services/saves'
import type { Outcome } from '../types/game'

const emit = defineEmits<{ result: [value: Outcome]; close: [] }>()
const game = useSession()
const entries = ref<SlotInfo[]>(SLOTS.map(slot => ({ slot })))
const selected = ref<Slot>(game.slot)
const name = ref('')
const fallback = freshSeed()
const seed = ref(fallback)
const worldType = ref<WorldType>('random')
const previewSeed = computed(() => seed.value.trim() || fallback)
const busy = ref(false)
const file = ref<HTMLInputElement>()
const confirm = ref<'new' | 'delete' | 'import' | 'copy'>()
const incoming = shallowRef<unknown>()
async function reload() {
  try { entries.value = await game.list() }
  catch { emit('result', { ok: false, text: msg('save.listFailed') }) }
}
onMounted(reload)
function select(slot: Slot) { selected.value = slot; confirm.value = undefined; incoming.value = undefined }
async function execute(action: 'load' | 'new' | 'delete' | 'import' | 'save' | 'copy') {
  if (busy.value) return
  if (action === 'new' || action === 'import' || action === 'delete' || action === 'copy') {
    const occupied = entries.value.find(slot => slot.slot === selected.value)
    if ((occupied?.name || occupied?.error || action === 'delete') && confirm.value !== action) { confirm.value = action; return }
  }
  busy.value = true
  confirm.value = undefined
  const destination = selected.value
  let response: Outcome
  if (action === 'load') response = await game.load(destination)
  else if (action === 'new') response = await game.create(destination, name.value, previewSeed.value, worldType.value)
  else if (action === 'import') response = await game.importSave(destination, incoming.value)
  else if (action === 'delete') response = await game.remove(destination)
  else if (action === 'copy') response = await game.saveAs(destination)
  else response = await game.save()
  busy.value = false
  emit('result', response)
  if (response.ok && ['load', 'new', 'import'].includes(action)) emit('close')
  else await reload()
}
async function readFile(event: Event) {
  const input = event.target as HTMLInputElement
  const upload = input.files?.[0]
  input.value = ''
  if (!upload) return
  try {
    if (upload.size > 8_000_000) throw new LocalizedError(msg('save.tooLarge'))
    incoming.value = JSON.parse(await upload.text())
    await execute('import')
  } catch (error) { emit('result', { ok: false, text: errorText(error, 'save.readFileFailed') }) }
}
function freshSeed() {
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), byte => byte.toString(16).padStart(2, '0')).join('')
}
</script>
<template>
  <div class="menu-saves">
    <div class="slot-list">
      <button v-for="entry in entries" :key="entry.slot" class="slot-row" :class="{ selected: selected === entry.slot }" :disabled="busy" @click="select(entry.slot)">
        <span class="slot-index">0{{ entry.slot }}</span>
        <span><strong>{{ entry.name ? settlementName(entry.name) : t(entry.error ? 'save.unreadable' : 'save.empty') }}</strong><small>{{ entry.error ? text(entry.error) : entry.day && entry.savedAt !== undefined ? t('menu.date', { year: yearOf(entry.day), season: t('season.' + seasonOf(entry.day)), day: dayOfSeason(entry.day) }) + ' · ' + saveDate(entry.savedAt) : t('save.available') }}</small></span>
        <span v-if="entry.slot === game.slot && entry.name" class="soft-tag">{{ t('save.current') }}</span>
      </button>
    </div>
    <div class="button-row save-actions">
      <button class="button" :disabled="busy || !entries.find(entry => entry.slot === selected)?.name" @click="execute('load')"><FolderOpen :size="16" /> {{ t('save.continue') }}</button>
      <button class="button" :disabled="busy" @click="execute('save')"><Save :size="16" /> {{ t('save.manual') }}</button>
      <button v-if="selected !== game.slot || !entries.find(entry => entry.slot === selected)?.name" class="button" :disabled="busy" @click="execute('copy')"><Save :size="16" /> {{ t('save.copy') }}</button>
      <button class="button" :disabled="busy" @click="downloadJSON('pixel-city-life-save.json', game.exportSave())"><Download :size="16" /> {{ t('save.export') }}</button>
      <button class="button" :disabled="busy" @click="file?.click()"><FileUp :size="16" /> {{ t('save.import') }}</button>
      <button class="button danger" :disabled="busy || !entries.find(entry => entry.slot === selected && (entry.name || entry.error))" @click="execute('delete')"><Trash2 :size="16" /> {{ t('save.delete') }}</button>
      <input ref="file" type="file" accept=".json,application/json" hidden @change="readFile" />
    </div>
    <form class="new-game" @submit.prevent="execute('new')">
      <div><h3>{{ t('save.start') }}</h3><p>{{ t('save.newSlot', { slot: selected }) }}</p></div>
      <div class="form-grid">
        <label>{{ t('save.name') }}<input v-model="name" maxlength="42" :placeholder="t('meta.valley')" /></label>
        <label>{{ t('save.seed') }}<span class="input-row"><input v-model="seed" maxlength="80"  :placeholder="fallback" /><button class="button" type="button" @click="seed = freshSeed()">{{ t('save.random') }}</button></span></label>
      </div>
      <label>{{ t('living.worldType') }}<select v-model="worldType"><option v-for="type of worldTypes" :key="type" :value="type">{{ t('living.type.' + type) }}</option></select></label>
      <WorldPreview :seed="previewSeed" :type="worldType" />
      <button class="button primary" :disabled="busy"><Sprout :size="16" /> {{ t('save.new') }}</button>
    </form>
    <div v-if="confirm" class="notice">
      <strong>{{ t(confirm === 'delete' ? 'save.confirmDelete' : 'save.confirmReplace', { slot: selected }) }}</strong>
      <div class="button-row"><button class="button danger" :disabled="busy" @click="execute(confirm)">{{ t('ui.confirm') }}</button><button class="button" @click="confirm = undefined">{{ t('ui.cancel') }}</button></div>
    </div>
  </div>
</template>

