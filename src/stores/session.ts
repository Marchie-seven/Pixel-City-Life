import { defineStore } from 'pinia'
import { markRaw, ref, shallowRef, toRaw, triggerRef } from 'vue'
import { errorText, msg } from '../types/localization'
import { DEFAULT_NAME } from '../data/content'
import { createState, Valley } from '../game/engine'
import { dawnNarrative, startMainQuest } from '../game/systems/narrative'
import { decodeSave, encodeSave, IndexedSaveRepository, type SavedGame, type Slot } from '../services/saves'
import type { Content, GameState, Outcome, Settings } from '../types/game'

const repository = new IndexedSaveRepository()
const defaults: Settings = { music: .36, ambient: .32, effects: .55, zoom: 1, quality: 'detailed', rail: true, tips: true }
function getSettings(): Settings {
  try {
    const stored = JSON.parse(localStorage.getItem('pcl-settings') ?? '{}') as Partial<Settings>
    const values = { ...defaults }
    for (const key of ['music', 'ambient', 'effects'] as const) if (typeof stored[key] === 'number') values[key] = Math.min(1, Math.max(0, stored[key]))
    if (typeof stored.zoom === 'number') values.zoom = Math.min(1.55, Math.max(.62, stored.zoom))
    if (stored.quality === 'lite') values.quality = 'lite'
    for (const key of ['rail', 'tips'] as const) if (typeof stored[key] === 'boolean') values[key] = stored[key]
    return values
  } catch { return { ...defaults } }
}
import { GENERATOR_VERSION, type WorldType } from '../game/generation'

export const useSession = defineStore('valley', () => {
  const valley = shallowRef(markRaw(new Valley(createState())))
  const state = shallowRef(valley.value.state)
  const epoch = ref(0)
  const slot = ref<Slot>(1)
  const ready = ref(false)
  const status = ref(msg('status.opening'))
  const settings = ref(getSettings())
  let timer: ReturnType<typeof setTimeout> | undefined
  let target: Slot | undefined
  let writes = Promise.resolve()
  let slotChange: Promise<Outcome> | undefined

  function replace(next: GameState, active?: Slot) {
    clearTimeout(timer)
    target = active
    valley.value = markRaw(new Valley(next))
    state.value = valley.value.state
    epoch.value++
    if (active) {
      slot.value = active
      try { localStorage.setItem('pcl-slot', String(active)) } catch { /* game still runs */ }
    }
  }
  function refresh() { triggerRef(state) }
  async function boot() {
    try {
      const preferred = Number(localStorage.getItem('pcl-slot')) as Slot
      const available = await repository.list()
      const saved = available.find(entry => entry.slot === preferred && entry.name) ?? available.find(entry => entry.name)
      if (saved) {
        const existing = await repository.read(saved.slot)
        if (existing) {
          replace(existing.state, saved.slot)
          status.value = msg('status.restored')
        }
      } else {
        const empty = available.find(entry => !entry.error && !entry.name)
        if (empty) { replace(createState(), empty.slot); await save() }
        else status.value = msg('status.chooseSlot')
      }
    } catch (error) { status.value = errorText(error, 'status.unavailable') }
    finally { ready.value = true }
  }
  async function persist(destination: Slot, next: GameState): Promise<Outcome> {
    try {
      const document = encodeSave(next)
      const write = writes.then(() => repository.write(destination, document))
      writes = write.catch(() => {})
      await write
      status.value = msg('status.saved')
      return { ok: true, text: msg('save.saved', { slot: destination }) }
    } catch { return { ok: false, text: status.value = msg('save.writeFailed') } }
  }
  async function save(): Promise<Outcome> {
    clearTimeout(timer)
    if (slotChange) return await slotChange
    if (target === undefined) return { ok: false, text: status.value = msg('save.chooseSlot') }
    return await persist(target, state.value)
  }
  function dirty() {
    refresh()
    if (timer !== undefined) clearTimeout(timer)
    timer = setTimeout(() => { void save() }, 460)
  }
  async function load(destination: Slot): Promise<Outcome> {
    try {
      if (target !== undefined) await save()
      const data = await repository.read(destination)
      if (!data) return { ok: false, text: msg('save.emptySelected') }
      replace(data.state, destination)
      status.value = msg('status.restored')
      return { ok: true, text: msg('save.opened', { name: data.state.name === DEFAULT_NAME ? msg('meta.valley') : data.state.name }) }
    } catch (error) { return { ok: false, text: errorText(error, 'save.loadFailed') } }
  }
  async function writeAndOpen(destination: Slot, next: GameState): Promise<Outcome> {
    if (target !== undefined && target !== destination) await save()
    clearTimeout(timer)
    slotChange = persist(destination, next)
    try {
      const outcome = await slotChange
      if (outcome.ok) replace(next, destination)
      return outcome
    } finally { slotChange = undefined }
  }
  async function create(destination: Slot, name: string, seed: string, worldType: WorldType): Promise<Outcome> {
    return await writeAndOpen(destination, createState(name.trim().slice(0, 42) || DEFAULT_NAME, seed.trim().slice(0, 80) || undefined, undefined, GENERATOR_VERSION, worldType))
  }
  async function saveAs(destination: Slot): Promise<Outcome> {
    return await writeAndOpen(destination, structuredClone(state.value))
  }
  async function importSave(destination: Slot, value: unknown): Promise<Outcome> {
    try {
      const data = decodeSave(toRaw(value))
      return await writeAndOpen(destination, data.state)
    } catch (error) { return { ok: false, text: errorText(error, 'save.importFailed') } }
  }
  async function remove(destination: Slot): Promise<Outcome> {
    if (target === destination) { clearTimeout(timer); target = undefined }
    try {
      await writes
      await repository.remove(destination)
      if (target === undefined) status.value = msg('status.chooseSlot')
      return { ok: true, text: msg('save.deleted', { slot: destination }) }
    } catch { return { ok: false, text: msg('save.deleteFailed') } }
  }
  function exportSave(): SavedGame { return encodeSave(state.value) }
  function applyContent(content: Content): Outcome {
    const current = state.value
    const edited = structuredClone(current)
    edited.content = structuredClone(content)
    edited.selectedCrop = content.crops.some(c => c.id === current.selectedCrop) ? current.selectedCrop : content.crops[0].id
    edited.marketStock = Object.fromEntries(Object.entries(edited.marketStock).filter(([id]) => content.items.some(item => item.id === id)))
    edited.residents = Object.fromEntries(Object.entries(edited.residents).filter(([id]) => content.npcs.some(npc => npc.id === id)))
    edited.quests = Object.fromEntries(Object.entries(edited.quests).filter(([id]) => content.quests.some(q => q.id === id)))
    if (edited.trackedQuest && !content.quests.some(quest => quest.id === edited.trackedQuest)) edited.trackedQuest = null
    edited.activeEvents = edited.activeEvents.filter(active => {
      const definition = content.events.find(event => event.id === active.id)
      return definition && (active.choice === undefined || active.choice < definition.choices.length)
    })
    try {
      decodeSave(encodeSave(edited))
      startMainQuest(edited)
      if (edited.day === 1 && !Object.keys(edited.quests).some(id => content.quests.some(q => q.id === id && q.type === 'daily'))) dawnNarrative(edited)
      replace(edited, target)
      dirty()
      return { ok: true, text: msg('editor.applySuccess') }
    } catch (error) { return { ok: false, text: errorText(error, 'editor.applyConflict') } }
  }
  function updateSetting<K extends keyof Settings>(key: K, value: Settings[K]) {
    settings.value[key] = value
    try { localStorage.setItem('pcl-settings', JSON.stringify(settings.value)) } catch { /* optional preferences */ }
  }
  return { valley, state, epoch, slot, ready, status, settings, boot, refresh, dirty, save, saveAs, load, create, remove, importSave, exportSave, applyContent, updateSetting, list: () => repository.list() }
})
