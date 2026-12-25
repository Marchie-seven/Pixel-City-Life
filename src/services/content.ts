import type { Content } from '../types/game'
import { contentStrings } from '../data/content-strings'
import { contentCategories, isLocale, msg, type Message } from '../types/localization'
import { ROSTER_LIMIT } from '../game/systems/population'
import { WORLD_SIZE as MAP_SIZE } from '../game/world'

export const categories = contentCategories
const arts = ['cottage', 'apartment', 'market', 'farm', 'warehouse', 'workshop', 'road', 'park', 'school', 'clinic', 'hall']
const seasons = ['Spring', 'Summer', 'Autumn', 'Winter']
const weather = ['Clear', 'Cloudy', 'Rain', 'Snow']
const metrics = ['till', 'plant', 'water', 'harvest', 'build', 'upgrade', 'trade', 'visit', 'explore', 'gather', 'events', 'population', 'gold', 'stock']

export const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
export const finite = (value: unknown, min = 0, max = 1e9): value is number => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
export const whole = (value: unknown, min = 0, max = 1e9): value is number => finite(value, min, max) && Number.isInteger(value)
const string = (input: unknown): input is string => typeof input === 'string' && input.trim().length > 0 && input.length <= 2000
const isId = (input: unknown): input is string => typeof input === 'string' && /^[a-z][a-z0-9-]{0,47}$/.test(input) && !['constructor', 'prototype'].includes(input)
const color = (value: unknown) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
const boolean = (value: unknown) => typeof value === 'boolean'
const among = (entries: string[]) => (value: unknown) => typeof value === 'string' && entries.includes(value)
const range = (min: number, max: number) => (value: unknown) => whole(value, min, max)
const optional = (fn: (value: unknown) => boolean) => (value: unknown) => value === undefined || fn(value)
const arrayOf = (fn: (value: unknown) => boolean, max = 100, min = 0) => (value: unknown) => Array.isArray(value) && value.length >= min && value.length <= max && value.every(fn)
const shape = (rules: Record<string, (value: unknown) => boolean>) => (value: unknown) => object(value) && Object.entries(rules).every(([key, test]) => test(value[key]))
const point = shape({ x: range(0, MAP_SIZE - 1), y: range(0, MAP_SIZE - 1) })
import { technology } from '../game/systems/research'

export const resourceMap = (value: unknown, signed = false) => object(value) && Object.entries(value).every(([id, amount]) => isId(id) && whole(amount, signed ? -1e8 : 0))

export function validateContent(input: unknown): { data?: Content; issues: Message[] } {
  const issues: Message[] = []
  if (!object(input)) return { issues: [msg('editor.object')] }
  const ids: Record<string, Set<string>> = {}
  for (const category of categories) {
    const entries = input[category]
    ids[category] = new Set()
    if (!Array.isArray(entries) || entries.length > (category === 'npcs' ? ROSTER_LIMIT : 240)) { issues.push(msg(category === 'npcs' ? 'phase.rosterLimit' : 'editor.array', { category: msg('editor.' + category), count: ROSTER_LIMIT })); continue }
    for (const [index, entry] of entries.entries()) {
      if (!object(entry) || !isId(entry.id) || ids[category].has(entry.id)) issues.push(msg('editor.entryId', { category: msg('editor.' + category), index }))
      else ids[category].add(entry.id)
    }
  }
  if (issues.length) return { issues }
  const reference = (category: string) => (value: unknown) => typeof value === 'string' && ids[category].has(value)
  const resources = (category: string, signed = false) => (value: unknown) => resourceMap(value, signed) && Object.keys(value as object).every(reference(category))
  const requirement = shape({
    day: optional(range(1, 99999)), stage: optional(range(0, 4)), population: optional(range(0, 10000)),
    minGold: optional(range(0, 100000000)), flag: optional(isId), building: optional(reference('buildings')),
    weather: optional(among(weather)), season: optional(among(seasons)), crop: optional(boolean),
  })
  const effectFields = {
    gold: optional(range(-100000, 100000)), items: optional(resources('items', true)), friendship: optional(resources('npcs', true)),
    satisfaction: optional(range(-100, 100)), population: optional(range(-100, 100)), energy: optional(range(-100, 100)),
    flag: optional(isId), weather: optional(among(weather)), water: optional(boolean), harvest: optional(range(0, 365)),
    condition: optional(range(-100, 100)), price: optional(value => finite(value, .25, 3)),
  }
  const effect = (value: unknown) => shape(effectFields)(value) && Object.keys(value as object).every(key => Object.hasOwn(effectFields, key))
  const choice = shape({ text: string, reply: string, effects: optional(arrayOf(effect, 16)) })
  const objective = (value: unknown) => {
    if (!shape({ metric: among(metrics), count: range(1, 10000000), text: string, target: optional(isId) })(value)) return false
    if (object(value) && value.guide !== undefined) {
      const guide = value.guide
      if (!object(guide)) return false
      if (guide.kind === 'npc' || guide.kind === 'building') {
        if (!reference(guide.kind === 'npc' ? 'npcs' : 'buildings')(guide.id)) return false
      } else if (!['area', 'resource'].includes(String(guide.kind)) || !point(guide)) return false
    }
    const { metric, target } = value as { metric: string; target?: string }
    if (!target) return true
    const category = { plant: 'crops', harvest: 'crops', build: 'buildings', upgrade: 'buildings', visit: 'npcs', trade: 'items', stock: 'items', gather: 'items' }[metric]
    return !!category && reference(category)(target)
  }
  const rules = {
    buildings: { operation: optional(v=>v==='recipe'), minTraining: optional(range(0,3)), requiresRoad: optional(boolean), batchMinutes: optional(range(5,1440)), name: string, description: string, art: among(arts), width: range(1, 5), height: range(1, 5), stage: range(0, 4), price: range(1, 1000000), materials: resources('items'), upkeep: range(0, 100000), revenue: range(0, 100000), housing: range(0, 200), jobs: range(0, 200), amenity: range(0, 100), output: resources('items'), input: resources('items'), walkable: optional(boolean), technology: optional(value => !!technology(value)), prosperity: optional(range(0, 100)), office: optional(range(0, 5)) },
    items: { name: string, description: string, buy: range(0, 100000), sell: range(0, 100000), art: isId, energy: optional(range(1, 100)), discardable: optional(boolean) },
    crops: { name: string, seed: reference('items'), product: reference('items'), days: range(1, 28), seasons: arrayOf(among(seasons), 4, 1), yield: range(1, 100), color },
    npcs: { name: string, job: string, personality: string, bio: string, color, home: point, route: arrayOf(point, 16, 1), story: reference('stories') },
    stories: { lines: arrayOf(string, 12, 1), choices: arrayOf(choice, 8, 1), followUp: optional(shape({ flag: isId, line: string })) },
    quests: { name: string, description: string, type: among(['main', 'side', 'daily']), giver: optional(reference('npcs')), objectives: arrayOf(objective, 12, 1), reward: arrayOf(effect, 16), requires: optional(requirement), after: optional(reference('quests')) },
    events: { name: string, description: string, chance: (value: unknown) => finite(value, 0, 1), duration: range(1, 28), requires: optional(requirement), start: optional(arrayOf(effect, 16)), choices: arrayOf(choice, 8, 1) },
  }
  for (const category of categories) for (const row of input[category] as Record<string, unknown>[]) {
    for (const [field, test] of Object.entries(rules[category])) if (!test(row[field])) issues.push(msg('editor.field', { category: msg('editor.' + category), id: String(row.id), field }))
    if (category === 'items' && typeof row.buy === 'number' && row.buy > 0 && typeof row.sell === 'number' && row.sell >= row.buy) issues.push(msg('editor.price', { id: String(row.id) }))
  }
  const data = input as unknown as Content
  if (!issues.length) {
    for (const id of ['wood', 'stone', 'food', 'brick', 'berry']) if (!ids.items.has(id)) issues.push(msg('editor.requiredResource', { id }))
    for (const id of ['cottage', 'market']) if (!ids.buildings.has(id)) issues.push(msg('editor.requiredBuilding', { id }))
    const market = data.buildings.find(b => b.id === 'market')
    if (market && (market.art !== 'market' || market.width !== 2 || market.height !== 2)) issues.push(msg('editor.marketFootprint'))
    const cottage = data.buildings.find(b => b.id === 'cottage')
    if (cottage && (cottage.art !== 'cottage' || cottage.width !== 2 || cottage.height !== 2)) issues.push(msg('editor.cottageFootprint'))
    if (!data.crops.length) issues.push(msg('editor.requireCrop'))
    const parents = new Map(data.quests.map(quest => [quest.id, quest.after]))
    for (const quest of data.quests) {
      const visited = new Set([quest.id])
      let next = quest.after
      while (next && !visited.has(next)) { visited.add(next); next = parents.get(next) }
      if (next) { issues.push(msg('editor.circular', { id: quest.id })); break }
    }
  }
  if (!issues.length && input.translations !== undefined) {
    if (!object(input.translations)) issues.push(msg('editor.translationObject'))
    else {
      const source = contentStrings(data)
      for (const [locale, translations] of Object.entries(input.translations)) {
        if (!isLocale(locale) || !object(translations)) {
          issues.push(msg('editor.translationLocale', { locale }))
          continue
        }
        for (const [path, translation] of Object.entries(translations)) {
          if (!source.has(path) || !string(translation)) issues.push(msg('editor.translationField', { locale, path }))
        }
      }
    }
  }
  return issues.length ? { issues } : { data, issues }
}
