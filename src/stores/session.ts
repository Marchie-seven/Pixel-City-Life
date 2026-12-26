import { defineStore } from 'pinia'
import { markRaw, ref, shallowRef, toRaw, triggerRef } from 'vue'
import { errorText, msg, type Message } from '../types/localization'
import { DEFAULT_NAME } from '../data/content'
import {assignCareers} from '../game/systems/employment'
import {appoint} from '../game/systems/leadership'
import {targetPlace,checkArrival,openFrontier,assumeOffice,migrateTransfer} from '../game/systems/frontier'
import { createState, Valley } from '../game/engine'
import { rehouse } from '../game/systems/housing'
import { dawnNarrative, startMainQuest } from '../game/systems/narrative'
import { decodeSave, encodeSave, IndexedSaveRepository, type SavedGame, type Slot } from '../services/saves'
import type { Content, GameState, Outcome, Settings } from '../types/game'

import { attachDebugRules, detachDebugRules, developerBuild } from '../game/systems/debugRules'

const repository = new IndexedSaveRepository()
const testRepository = new IndexedSaveRepository('pixel-city-life-test', true)
const testBlocked = (): Outcome => ({ ok: false, text: msg('dev.saveIsolation') })
const defaults: Settings = { music: .36, ambient: .32, effects: .55, zoom: 1, quality: 'detailed', rail: true, tips: true }
export function appointNew(state: GameState) {
  state.rank = 1
  state.governance.appointed = true
  state.governance.points = 3
  return state
}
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
  const intro = ref(false)
  const testing = ref(false)
  const switchingTest = ref(false)
  let baseline: SavedGame | undefined
  let normal: { state: GameState; slot?: Slot; status: Message } | undefined
  const status = ref(msg('status.opening'))
  const settings = ref(getSettings())
  let timer: ReturnType<typeof setTimeout> | undefined
  let target: Slot | undefined
  let writes = Promise.resolve()
  let slotChange: Promise<Outcome> | undefined
  let normalOperation = false

  function replace(next: GameState, active?: Slot, sandbox = testing.value) {
    clearTimeout(timer)
    migrateTransfer(next)
    openFrontier(next)
    target = active
    if (sandbox) attachDebugRules(next)
    valley.value = markRaw(new Valley(next))
    state.value = valley.value.state
    epoch.value++
    if (active && !sandbox) {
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
        if (empty) { replace(appointNew(createState(undefined, undefined, undefined, GENERATOR_VERSION)), empty.slot); intro.value = true; await save() }
        else status.value = msg('status.chooseSlot')
      }
    } catch (error) { status.value = errorText(error, 'status.unavailable') }
    finally { ready.value = true }
  }
  async function persist(destination: Slot, next: GameState, sandbox = testing.value): Promise<Outcome> {
    try {
      const document = encodeSave(next, sandbox)
      const store = sandbox ? testRepository : repository
      const write = writes.then(() => store.write(destination, document))
      writes = write.catch(() => {})
      await write
      status.value = msg('status.saved')
      return { ok: true, text: sandbox ? msg('dev.testSaved') : msg('save.saved', { slot: destination }) }
    } catch { return { ok: false, text: status.value = msg('save.writeFailed') } }
  }
  async function save(): Promise<Outcome> {
    clearTimeout(timer)
    if (switchingTest.value) return testBlocked()
    if (slotChange) return await slotChange
    if (target === undefined) return { ok: false, text: status.value = msg('save.chooseSlot') }
    return await persist(target, state.value)
  }
  function arrive(){
    if(!state.value.departing || switchingTest.value)return
    const s=state.value,p=targetPlace(s)
    if(!p||!s.realm?.transfer)return
    Object.assign(s.player,{x:p.x-2.5,y:p.y+.5})
    valley.value.guide()
    checkArrival(s)
    if(s.rank===1&&!appoint(s,valley.value.transport).ok)return
    assumeOffice(s)
    valley.value.discoverRegion()
    valley.value.refresh()
    assignCareers(valley.value,true,!state.value.autoManage)
    valley.value.residents.rebuild()
    refresh()
    return save()
  }
  function dirty() {
    refresh()
    if (timer !== undefined) clearTimeout(timer)
    timer = setTimeout(() => { void save() }, 460)
  }
  async function load(destination: Slot): Promise<Outcome> {
    if (testing.value || switchingTest.value || normalOperation) return testBlocked()
    normalOperation = true
    try {
      if (target !== undefined) await save()
      const data = await repository.read(destination)
      if (!data) return { ok: false, text: msg('save.emptySelected') }
      replace(data.state, destination)
      status.value = msg('status.restored')
      return { ok: true, text: msg('save.opened', { name: data.state.name === DEFAULT_NAME ? msg('meta.valley') : data.state.name }) }
    } catch (error) { return { ok: false, text: errorText(error, 'save.loadFailed') } }
    finally { normalOperation = false }
  }
  async function writeAndOpen(destination: Slot, next: GameState): Promise<Outcome> {
    if (testing.value || switchingTest.value || normalOperation) return testBlocked()
    normalOperation = true
    try {
      if (target !== undefined && target !== destination) await save()
      clearTimeout(timer)
      slotChange = persist(destination, next)
      const outcome = await slotChange
      if (outcome.ok) replace(next, destination)
      return outcome
    } finally { slotChange = undefined; normalOperation = false }
  }
  async function create(destination: Slot, name: string, seed: string, worldType: WorldType): Promise<Outcome> {
    const next = appointNew(createState(name.trim().slice(0, 42) || DEFAULT_NAME, seed.trim().slice(0, 80) || undefined, undefined, GENERATOR_VERSION, worldType))
    const outcome = await writeAndOpen(destination, next)
    if (outcome.ok) intro.value = true
    return outcome
  }
  async function saveAs(destination: Slot): Promise<Outcome> {
    return await writeAndOpen(destination, structuredClone(state.value))
  }
  async function importSave(destination: Slot, value: unknown): Promise<Outcome> {
    try {
      const data = await repository.prepareImport(destination,toRaw(value))
      if (data.test) return testBlocked()
      return await writeAndOpen(destination, data.state)
    } catch (error) { return { ok: false, text: errorText(error, 'save.importFailed') } }
  }
  async function remove(destination: Slot): Promise<Outcome> {
    if (testing.value || switchingTest.value || normalOperation) return testBlocked()
    normalOperation = true
    if (target === destination) { clearTimeout(timer); target = undefined }
    try {
      await writes
      await repository.remove(destination)
      if (target === undefined) status.value = msg('status.chooseSlot')
      return { ok: true, text: msg('save.deleted', { slot: destination }) }
    } catch { return { ok: false, text: msg('save.deleteFailed') } }
    finally { normalOperation = false }
  }
  function exportSave(): SavedGame { return encodeSave(state.value, testing.value) }
  async function enterTest(copy: boolean): Promise<Outcome> {
    if (!developerBuild || !ready.value || testing.value || switchingTest.value || normalOperation) return testBlocked()
    switchingTest.value = true
    const snapshot = { state: structuredClone(state.value), slot: target, status: status.value }
    try {
      await writes
      const archive = copy ? encodeSave(snapshot.state, true) : await testRepository.read(1)
      if (!archive) return { ok: false, text: msg('dev.noTestSave') }
      if (copy) await testRepository.write(1, archive)
      baseline = structuredClone(archive)
      normal = snapshot
      testing.value = true
      replace(archive.state, 1, true)
      status.value = msg('dev.active')
      return { ok: true, text: status.value }
    } catch (error) { return { ok: false, text: errorText(error, 'dev.saveIsolation') } }
    finally { switchingTest.value = false }
  }
  function restoreTest(input?: SavedGame) {
    if (!developerBuild || !testing.value || switchingTest.value || !normal) return testBlocked()
    try {
      const archive = decodeSave(structuredClone(input ?? baseline))
      if (!archive.test) return testBlocked()
      const previous = state.value
      const initial = structuredClone(archive)
      replace(archive.state, 1, true)
      detachDebugRules(previous)
      baseline = initial
      dirty()
      return { ok: true, text: msg('dev.updated') }
    } catch(error) { console.warn("Scenario restore failed",error);return testBlocked() }
  }
  async function leaveTest(): Promise<Outcome> {
    if (!testing.value || switchingTest.value || !normal) return testBlocked()
    switchingTest.value = true
    clearTimeout(timer)
    try {
      const saved = await persist(1, state.value, true)
      if (!saved.ok) return saved
      const original = normal
      detachDebugRules(state.value)
      replace(original.state, original.slot, false)
      normal = undefined
      baseline = undefined
      testing.value = false
      status.value = original.status
      return { ok: true, text: msg('dev.normalRestored') }
    } finally { switchingTest.value = false }
  }
  function applyContent(content: Content): Outcome {
    if (switchingTest.value || normalOperation) return testBlocked()
    const current = state.value
    const edited = structuredClone(current)
    edited.content = structuredClone(content)
    edited.selectedCrop = content.crops.some(c => c.id === current.selectedCrop) ? current.selectedCrop : content.crops[0].id
    edited.marketStock = Object.fromEntries(Object.entries(edited.marketStock).filter(([id]) => content.items.some(item => item.id === id)))
    edited.residents = Object.fromEntries(Object.entries(edited.residents).filter(([id]) => content.npcs.some(npc => npc.id === id)))
    edited.population = content.npcs.length
    rehouse(edited)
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
      replace(edited, target, testing.value)
      dirty()
      return { ok: true, text: msg('editor.applySuccess') }
    } catch (error) { return { ok: false, text: errorText(error, 'editor.applyConflict') } }
  }
  function updateSetting<K extends keyof Settings>(key: K, value: Settings[K]) {
    settings.value[key] = value
    try { localStorage.setItem('pcl-settings', JSON.stringify(settings.value)) } catch { /* optional preferences */ }
  }
  return { arrive, valley, state, epoch, slot, ready, intro, status, settings, testing, switchingTest, enterTest, restoreTest, leaveTest, boot, refresh, dirty, save, saveAs, load, create, remove, importSave, exportSave, applyContent, updateSetting, list: () => testing.value ? testRepository.list() : repository.list() }
})
