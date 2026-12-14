import { addResearch, technology } from './research'
import type { Effect, GameState, Metric, Objective, Outcome, QuestDef, Requirement } from '../../types/game'
import { label, msg, type DisplayText } from '../../types/localization'
import { hash, noise } from '../world'
import { growthRate } from './fieldClimate'
import { climateWaters, seasonOf } from './calendar'
import { cityStats, money, updateBag } from './economy'
import { addResidents, removeResidents } from './population'
import { breakthrough, populationLimit } from './stageProgress'
import { rehouse } from './housing'
import { addGovernance } from './governance'
import { recordNotice } from './notices'
import { debugEnabled, debugRules, stock } from './debugRules'

const outcome = (ok: boolean, text: DisplayText): Outcome => ({ ok, text })
export const metricKey = (metric: string, target?: string) => metric + (target ? ':' + target : '')
export function count(state: GameState, metric: Metric, value = 1, target?: string) {
  const total = metricKey(metric)
  state.counters[total] = (state.counters[total] ?? 0) + value
  if (target) {
    const specific = metricKey(metric, target)
    state.counters[specific] = (state.counters[specific] ?? 0) + value
  }
}
export function meets(state: GameState, rule?: Requirement) {
  if (!rule) return true
  return state.day >= (rule.day ?? 0)
    && state.stage >= (rule.stage ?? 0)
    && state.population >= (rule.population ?? 0)
    && state.gold >= (rule.minGold ?? 0)
    && (!rule.flag || state.flags.includes(rule.flag))
    && (!rule.weather || state.weather === rule.weather)
    && (!rule.season || seasonOf(state.day) === rule.season)
    && (!rule.building || state.buildings.some(building => !building.construction && building.kind === rule.building))
    && (!rule.crop || Object.values(state.plots).some(plot => !!plot.crop))
}
export function canApply(state: GameState, effects: Effect[]) {
  const gold = effects.reduce((total, effect) => total + (effect.gold ?? 0), 0)
  const energy = effects.reduce((total, effect) => total + (effect.energy ?? 0), 0)
  const assets: Record<string, number> = {}
  for (const effect of effects) for (const [id, change] of Object.entries(effect.items ?? {})) assets[id] = (assets[id] ?? 0) + change
  return (debugEnabled(state, 'gold') || state.gold + gold >= 0) && (debugEnabled(state, 'energy') || state.player.energy + energy >= 0)
    && Object.entries(assets).every(([id, change]) => stock(state, id) + change >= 0)
}
export function applyEffects(state: GameState, effects: Effect[], duration = 2) {
  const beforePopulation = state.population
  const items: Record<string, number> = {}
  let gold = 0
  for (const effect of effects) {
    gold += effect.gold ?? 0
    for (const [id, change] of Object.entries(effect.items ?? {})) items[id] = (items[id] ?? 0) + change
    if (effect.energy && (effect.energy > 0 || !debugEnabled(state, 'energy'))) state.player.energy = Math.max(0, Math.min(100, state.player.energy + effect.energy))
    if (effect.friendship) for (const [id, amount] of Object.entries(effect.friendship)) state.friendships[id] = Math.max(0, Math.min(100, (state.friendships[id] ?? 0) + amount))
    if (effect.satisfaction) state.satisfaction = Math.max(0, Math.min(100, state.satisfaction + effect.satisfaction))
    if (effect.population) {
      if (effect.population > 0) addResidents(state, Math.min(effect.population, Math.max(0, Math.min(cityStats(state).housing, populationLimit(state)) - state.population)))
      else removeResidents(state, Math.min(-effect.population, Math.max(0, state.population - 1)))
      rehouse(state)
    }
    if (effect.flag && !state.flags.includes(effect.flag)) state.flags.push(effect.flag)
    if (effect.weather) { state.weather = effect.weather; climateWaters(state) }
    if (effect.water && state.weather !== 'Snow') for (const plot of Object.values(state.plots)) plot.watered = true
    if (effect.harvest) for (const plot of Object.values(state.plots)) if (plot.watered && plot.crop) {
      const crop = state.content.crops.find(c => c.id === plot.crop)
      if (crop && growthRate(crop, state.day) > 0 && state.weather !== 'Snow') plot.growth = Math.min(crop.days, plot.growth + effect.harvest)
    }
    if (effect.condition) {
      const building = effect.condition < 0 ? state.buildings.find(b => b.condition > 40) : state.buildings.find(b => !b.construction && b.condition < 100)
      const protectedTown = effect.condition < 0 && state.buildings.some(b => b.kind === 'fire-station' && b.condition > 0)
      if (building) building.condition = Math.max(20, Math.min(100, building.condition + (protectedTown ? Math.ceil(effect.condition / 2) : effect.condition)))
    }
    if (effect.price) state.priceEffects.push({ multiplier: effect.price, expires: state.day + duration })
  }
  money(state, gold)
  for (const [id, amount] of Object.entries(items)) updateBag(state, { [id]: amount }, amount > 0 ? 'transfer' : 'usage')
  if (state.population > beforePopulation) recordNotice(state, 'migration', { amount: state.population - beforePopulation })
}
export function dailyQuest(state: GameState) {
  const choices = state.content.quests.filter(q => q.type === 'daily' && meets(state, q.requires))
  return choices[(state.day - 1) % choices.length]
}
export function available(state: GameState, quest: QuestDef) {
  return !state.quests[quest.id] && meets(state, quest.requires)
    && (!quest.after || state.quests[quest.after]?.status === 'complete')
    && (quest.type !== 'daily' || dailyQuest(state)?.id === quest.id)
}
export function accept(state: GameState, id: string): Outcome {
  const quest = state.content.quests.find(entry => entry.id === id)
  if (!quest || !available(state, quest)) return outcome(false, msg('feedback.questUnavailable'))
  state.quests[id] = { status: 'active', start: quest.type === 'daily' ? { ...state.counters } : {}, day: state.day }
  return outcome(true, msg('feedback.questAccepted', { name: label('quests', quest.id, 'name') }))
}
export function startMainQuest(state: GameState) {
  const quest = state.content.quests.find(def => def.type === 'main' && available(state, def))
  if (quest && !state.content.quests.some(def => def.type === 'main' && state.quests[def.id]?.status === 'active')) accept(state, quest.id)
}
export function progress(state: GameState, quest: QuestDef, objective: Objective) {
  if (objective.metric === 'population') return state.population
  if (objective.metric === 'gold') return state.gold
  if (objective.metric === 'stock') return state.bag[objective.target ?? 'food'] ?? 0
  const k = metricKey(objective.metric, objective.target)
  return Math.max(0, (state.counters[k] ?? 0) - (state.quests[quest.id]?.start[k] ?? 0))
}
export function readyToSubmit(state: GameState, quest: QuestDef) {
  return state.quests[quest.id]?.status === 'active' && quest.objectives.every(obj => progress(state, quest, obj) >= obj.count)
}
export function announceReadyQuests(state: GameState) {
  for (const quest of state.content.quests) {
    if (!readyToSubmit(state, quest)) continue
    const key = 'ready:' + quest.id
    if (state.counters[key] === state.quests[quest.id].day) continue
    state.counters[key] = state.quests[quest.id].day
    recordNotice(state, 'ready', { subject: quest.id })
  }
}
export function needsStudy(state: GameState) {
  const gate = breakthrough(state).next
  if (!gate?.met.population || gate.met.science || state.research.queue.includes(gate.technology)) return false
  const goal = technology(gate.technology)!
  const cost = goal.requires.reduce<number>((sum, id) => sum + (state.research.unlocked.includes(id) || state.research.queue.includes(id) ? 0 : technology(id)!.cost), goal.cost)
  return state.research.points < cost
}
export function claim(state: GameState, id: string, giver?: string, force = false): Outcome {
  const quest = state.content.quests.find(entry => entry.id === id)
  if (!quest || !(force && debugRules(state) && state.quests[id]?.status === 'active') && !readyToSubmit(state, quest)) return outcome(false, msg('feedback.questObjectives'))
  if (quest.giver && quest.giver !== giver) return outcome(false, msg('quest.returnTo', { name: label('npcs', quest.giver, 'name') }))
  if (!canApply(state, quest.reward)) return outcome(false, msg('feedback.questSupplies'))
  state.quests[id].status = 'complete'
  state.reputation++
  addGovernance(state, quest.type === 'main' ? 2 : 1)
  if (quest.type === 'main') addResearch(state, 3)
  // A settlement can spend its finite early research before unlocking its first school.
  if (quest.type === 'daily' && needsStudy(state)) addResearch(state, 1)
  applyEffects(state, quest.reward)
  startMainQuest(state)
  if (state.trackedQuest === id) {
    state.trackedQuest = state.content.quests.find(def => def.type === 'main' && state.quests[def.id]?.status === 'active')?.id ?? null
  }
  recordNotice(state, 'quest', { subject: id })
  return outcome(true, msg('feedback.questCompleted', { name: label('quests', quest.id, 'name') }))
}
export function refreshDailyQuest(state: GameState) {
  for (const quest of state.content.quests) if (quest.type === 'daily') delete state.quests[quest.id]
  const daily = dailyQuest(state)
  if (daily) accept(state, daily.id)
  startMainQuest(state)
  if (state.trackedQuest && state.quests[state.trackedQuest]?.status !== 'active') state.trackedQuest = null
}
export function dawnNarrative(state: GameState) {
  refreshDailyQuest(state)
  state.activeEvents = state.activeEvents.filter(event => event.expires > state.day)
  state.priceEffects = state.priceEffects.filter(effect => effect.expires > state.day)
  if (state.day < 2) return
  const eligible = state.content.events.filter(event => meets(state, event.requires)
    && !(event.id === 'storm' && seasonOf(state.day) === 'Winter')
    && (event.id !== 'investment' || !state.flags.includes('trade-contract'))
    && !state.activeEvents.some(active => active.id === event.id)
    && !state.eventLog.some(log => log.id === event.id && log.day > state.day - 10))
  const seed = hash(state.seed)
  const selected = eligible.filter(event => noise(state.day, hash(event.id), seed) < event.chance)
    .sort((a, b) => noise(state.day, hash(a.id) + 33, seed) - noise(state.day, hash(b.id) + 33, seed))[0]
  if (selected) triggerEvent(state, selected.id)
}
export function triggerEvent(state: GameState, id: string): Outcome {
  const event = state.content.events.find(entry => entry.id === id)
  if (!event || state.activeEvents.some(active => active.id === id && active.expires > state.day)) return outcome(false, msg('feedback.eventExpired'))
  state.activeEvents = state.activeEvents.filter(active => active.id !== id)
  recordNotice(state, 'event', { subject: id })
  state.activeEvents.push({ id, day: state.day, expires: state.day + event.duration })
  state.eventLog.push({ day: state.day, id, text: event.name })
  state.eventLog = state.eventLog.slice(-60)
  if (event.start && canApply(state, event.start)) applyEffects(state, event.start, event.duration)
  return outcome(true, label('events', id, 'name'))
}
export function selectEvent(state: GameState, id: string, index: number): Outcome {
  const active = state.activeEvents.find(event => event.id === id && event.choice === undefined && event.expires > state.day)
  const event = state.content.events.find(event => event.id === id)
  const option = event?.choices[index]
  if (!active || !option) return outcome(false, msg('feedback.eventExpired'))
  if (option.effects && !canApply(state, option.effects)) return outcome(false, msg('feedback.eventSupplies'))
  active.choice = index
  applyEffects(state, option.effects ?? [], event.duration)
  count(state, 'events')
  state.eventLog.push({ day: state.day, id, text: option.reply })
  return outcome(true, label('events', id, 'choices.' + index + '.reply', option.reply))
}
