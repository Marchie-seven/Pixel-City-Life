<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import { Check, Download, FileUp, Plus, Trash2 } from 'lucide-vue-next'
import type { Content, Outcome } from '../types/game'
import { errorText, labelKey, locales, LocalizedError, msg, type ContentCategory, type Locale, type Message } from '../types/localization'
import { categories, object, validateContent } from '../services/content'
import { downloadJSON } from '../services/saves'
import { contentStrings, textFields } from '../data/content-strings'
import { buildingSprite } from '../game/art/sprites'
import { contentT, gold, locale, t, text } from '../i18n'

const props = defineProps<{ content: Content }>()
const emit = defineEmits<{ apply: [content: Content]; result: [value: Outcome] }>()
const draft = shallowRef<Content>(structuredClone(props.content))
const category = ref<ContentCategory>('buildings')
const selected = ref(draft.value.buildings[0]?.id ?? '')
const json = ref('')
const translationJson = ref('')
const editingTranslations = ref(false)
const editingLocale = ref<Locale>(locale.value as Locale)
const errors = ref<Message[]>([])
const file = ref<HTMLInputElement>()
const staging = ref(false)
const rows = computed(() => draft.value[category.value])
const selectedRow = computed(() => rows.value.find(entry => entry.id === selected.value))
function jsonObject(value: string) {
  try {
    const data: unknown = JSON.parse(value)
    return object(data) ? data : undefined
  } catch { return undefined }
}
const parsed = computed(() => jsonObject(json.value))
const translated = computed(() => jsonObject(translationJson.value))
const selectedBuilding = computed(() => {
  const b = draft.value.buildings.find(b => b.id === selected.value)
  return category.value === 'buildings' && b ? buildingSprite(b.art, b.width, b.height, 1, b.id).toDataURL() : ''
})
function loadTranslations() {
  const fields = textFields(category.value, selectedRow.value)
  const overrides = draft.value.translations?.[editingLocale.value]
  translationJson.value = JSON.stringify(Object.fromEntries(Object.keys(fields).flatMap(path => {
    const value = overrides?.[labelKey(category.value, selected.value, path)]
    return value === undefined ? [] : [[path, value]]
  })), null, 2)
}
function loadRow() {
  json.value = selectedRow.value ? JSON.stringify(selectedRow.value, null, 2) : ''
  if (!selectedRow.value) editingTranslations.value = false
  loadTranslations()
}
watch(category, () => { selected.value = rows.value[0]?.id ?? ''; loadRow() })
watch(selected, loadRow, { immediate: true })
watch(editingLocale, loadTranslations)

function preview(path: string) {
  const base = textFields(category.value, parsed.value)[path]
  if (typeof base !== 'string') return ''
  const override = editingTranslations.value ? translated.value?.[path] : undefined
  if (typeof override === 'string') return override
  return contentT(draft.value, category.value, selected.value, path, base, editingTranslations.value ? editingLocale.value : undefined)
}
const previewDescription = computed(() => preview('description') || preview('bio') || preview('lines.0'))
function newEntry() {
  const base = selectedRow.value ?? rows.value[0]
  selected.value = ''
  editingTranslations.value = false
  void Promise.resolve().then(() => { json.value = JSON.stringify({ ...base, id: 'new-entry' }, null, 2) })
}
function stage(next: Content) {
  draft.value = next
  staging.value = true
  errors.value = validateContent(next).issues
}
function setRows(nextRows: unknown[], newId?: string) {
  const next = { ...draft.value, [category.value]: nextRows }
  if (next.translations && selected.value) {
    const prefix = category.value + '.' + selected.value + '.'
    const source = contentStrings(next)
    next.translations = Object.fromEntries(Object.entries(next.translations).map(([language, values]) => [
      language, Object.fromEntries(Object.entries(values).flatMap(([path, value]) => {
        if (!path.startsWith(prefix)) return [[path, value]]
        if (!newId) return []
        const newKey = labelKey(category.value, newId, path.slice(prefix.length))
        return source.has(newKey) ? [[newKey, value]] : []
      })),
    ]))
  }
  stage(next)
}
function update() {
  const entry = parsed.value
  if (!entry || typeof entry.id !== 'string') { errors.value = [msg('editor.needId')]; return }
  const id = entry.id
  if (rows.value.some(row => row.id === id && id !== selected.value)) { errors.value = [msg('editor.duplicate')]; return }
  const next = selectedRow.value ? rows.value.map(row => row.id === selected.value ? entry : row) : [...rows.value, entry]
  setRows(next, id)
  selected.value = id
}
function updateTranslations() {
  const values = translated.value
  if (!values || !Object.values(values).every(value => typeof value === 'string')) { errors.value = [msg('editor.translationInput')]; return }
  const language = editingLocale.value
  const prefix = category.value + '.' + selected.value + '.'
  const existing = Object.entries(draft.value.translations?.[language] ?? {}).filter(([key]) => !key.startsWith(prefix))
  const updates = Object.entries(values).map(([path, name]) => [prefix + path, name as string])
  stage({ ...draft.value, translations: { ...draft.value.translations, [language]: Object.fromEntries([...existing, ...updates]) } })
}
function remove() {
  if (!selected.value) return
  setRows(rows.value.filter(row => row.id !== selected.value))
  selected.value = rows.value[0]?.id ?? ''
}
function apply() {
  const validated = validateContent(draft.value)
  errors.value = validated.issues
  if (validated.data) { emit('apply', validated.data); staging.value = false }
}
async function importFile(event: Event) {
  const input = event.target as HTMLInputElement
  const upload = input.files?.[0]
  input.value = ''
  if (!upload) return
  try {
    if (upload.size > 3_000_000) throw new LocalizedError(msg('editor.tooLarge'))
    const result = validateContent(JSON.parse(await upload.text()))
    errors.value = result.issues
    if (result.data) {
      draft.value = result.data
      selected.value = rows.value[0]?.id ?? ''
      loadRow()
      staging.value = true
    }
  } catch (error) { errors.value = [errorText(error, 'editor.invalidJson')] }
}
</script>
<template>
  <div class="editor">
    <div class="button-row editor-tabs"><button v-for="type in categories" :key="type" class="button" :class="{ primary: category === type }" @click="category = type">{{ t('editor.' + type) }}</button></div>
    <div class="editor-grid">
      <div>
        <label>{{ t('editor.entry') }}<select v-model="selected"><option value="">{{ t('editor.new') }}</option><option v-for="row in rows" :key="row.id" :value="row.id">{{ contentT(draft, category, row.id, 'name') || row.id }}</option></select></label>
        <button class="button" @click="newEntry"><Plus :size="15" /> {{ t('editor.add') }}</button>
        <button v-if="selected" class="button danger" @click="remove"><Trash2 :size="15" /> {{ t('editor.remove') }}</button>
        <button v-if="selected" class="button" :aria-pressed="editingTranslations" @click="editingTranslations = !editingTranslations">{{ t('editor.translationMode') }}</button>
        <div v-if="parsed" class="editor-preview">
          <img v-if="selectedBuilding" :src="selectedBuilding" alt="" />
          <strong>{{ preview('name') || parsed.id }}</strong>
          <p>{{ previewDescription }}</p>
          <small v-if="typeof parsed.price === 'number'">{{ t('editor.previewPrice', { price: gold(parsed.price), width: parsed.width, height: parsed.height }) }}</small>
        </div>
      </div>
      <div v-if="editingTranslations" class="editor-translation">
        <label>{{ t('locale.label') }}<select v-model="editingLocale"><option v-for="language in locales" :key="language" :value="language">{{ t('locale.' + language) }}</option></select></label>
        <p>{{ t('editor.translationHelp') }}</p>
        <label>{{ t('editor.translationJson') }}<textarea v-model="translationJson" spellcheck="false" /></label>
      </div>
      <label v-else>{{ t('editor.entryJson') }}<textarea v-model="json" spellcheck="false" /></label>
    </div>
    <ul v-if="errors.length" class="validation"><li v-for="(error, index) in errors.slice(0, 12)" :key="index">{{ text(error) }}</li></ul>
    <div v-else-if="staging" class="notice">{{ t('editor.valid') }}</div>
    <div class="button-row">
      <button v-if="editingTranslations" class="button" @click="updateTranslations">{{ t('editor.stageTranslations') }}</button>
      <button v-else class="button" @click="update">{{ t('editor.stage') }}</button>
      <button class="button primary" @click="apply"><Check :size="16" /> {{ t('editor.apply') }}</button>
      <button class="button" @click="file?.click()"><FileUp :size="16" /> {{ t('editor.import') }}</button>
      <button class="button" @click="downloadJSON('pixel-city-life-content.json', draft)"><Download :size="16" /> {{ t('editor.export') }}</button>
      <input ref="file" type="file" accept=".json,application/json" hidden @change="importFile" />
    </div>
  </div>
</template>

