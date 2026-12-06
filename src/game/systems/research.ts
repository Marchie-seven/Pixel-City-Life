import type { GameState, Outcome } from '../../types/game'
import { msg } from '../../types/localization'
import { recordNotice } from './notices'
import { activePolicy } from './governance'
import { debugEnabled, debugRules } from './debugRules'

export const technologies = [
  { id: 'agriculture', icon: 'hoe', cost: 3, minutes: 180, requires: [] },
  { id: 'construction', icon: 'wood', cost: 4, minutes: 220, requires: [] },
  { id: 'industry', icon: 'pick', cost: 5, minutes: 300, requires: ['construction'] },
  { id: 'transport', icon: 'stone', cost: 4, minutes: 235, requires: ['construction'] },
  { id: 'commerce', icon: 'brick', cost: 5, minutes: 260, requires: ['transport'] },
  { id: 'education', icon: 'seeds', cost: 3, minutes: 180, requires: [] },
  { id: 'energy', icon: 'axe', cost: 6, minutes: 340, requires: ['industry'] },
  { id: 'services', icon: 'water', cost: 5, minutes: 260, requires: ['education'] },
] as const
export type Technology = typeof technologies[number]['id']
export interface Research {
  points: number
  unlocked: Technology[]
  queue: Technology[]
  elapsed: number
}
export const initialResearch = (): Research => ({ points: 7, unlocked: [], queue: [], elapsed: 0 })
const result = (ok: boolean, key: string): Outcome => ({ ok, text: msg('living.' + key) })
export const technology = (id: unknown) => technologies.find(entry => entry.id === id)
export const hasTechnology = (state: GameState, id: Technology) => state.research.unlocked.includes(id)
export function addResearch(state: GameState, amount: number) { state.research.points = Math.min(10000, state.research.points + amount) }
export function queueResearch(state: GameState, id: Technology) {
  const def = technology(id)
  const research = state.research
  if (!def || research.unlocked.includes(id) || research.queue.includes(id)) return result(false, 'researchUnavailable')
  if (!def.requires.every(prerequisite => research.unlocked.includes(prerequisite))) return result(false, 'researchPrerequisite')
  if (research.queue.length >= 3) return result(false, 'researchQueueFull')
  if (!debugEnabled(state, 'science') && research.points < def.cost) return result(false, 'researchPointsLow')
  if (!debugEnabled(state, 'science')) research.points -= def.cost
  if (debugEnabled(state, 'instantResearch')) grantTechnology(state, id)
  else {
    research.queue.push(id)
    const rules = debugRules(state)
    if (rules && debugEnabled(state, 'science')) (rules.researchWaivers ??= new Set()).add(id)
  }
  return result(true, 'researchQueued')
}
export function cancelResearch(state: GameState, id: Technology) {
  const research = state.research
  const index = research.queue.indexOf(id), def = technology(id)
  if (index < 0 || !def) return result(false, 'researchUnavailable')
  research.queue.splice(index, 1)
  const waived = debugRules(state)?.researchWaivers?.delete(id)
  if (!waived && (index > 0 || !research.elapsed)) addResearch(state, def.cost)
  if (index === 0) research.elapsed = 0
  return result(true, 'researchCanceled')
}
export function grantTechnology(state: GameState, id: Technology): boolean {
  const def = technology(id)
  if (!def || hasTechnology(state, id)) return false
  for (const prerequisite of def.requires) grantTechnology(state, prerequisite)
  const queued = state.research.queue.indexOf(id)
  if (queued === 0) state.research.elapsed = 0
  if (queued >= 0) state.research.queue.splice(queued, 1)
  debugRules(state)?.researchWaivers?.delete(id)
  state.research.unlocked.push(id)
  recordNotice(state, 'research', { subject: id })
  return true
}
export function researchMinute(state: GameState) {
  const active = technology(state.research.queue[0])
  if (!active || !state.speed) return
  if (debugEnabled(state, 'instantResearch') || ++state.research.elapsed >= active.minutes) grantTechnology(state, active.id)
}
export function scholarIncome(state: GameState) {
  const points = state.buildings.reduce((total, b) => b.condition > 0 ? total + (b.kind === 'library' ? 2 * b.level : b.kind === 'school' ? b.level : 0) : total, 0)
  addResearch(state, points + (activePolicy(state, 'schools') ? 2 : 0))
}
