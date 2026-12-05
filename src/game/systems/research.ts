import type { GameState, Outcome } from '../../types/game'
import { msg } from '../../types/localization'
import { recordNotice } from './notices'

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
  if (research.points < def.cost) return result(false, 'researchPointsLow')
  research.points -= def.cost
  research.queue.push(id)
  return result(true, 'researchQueued')
}
export function cancelResearch(state: GameState, id: Technology) {
  const research = state.research
  const index = research.queue.indexOf(id), def = technology(id)
  if (index < 0 || !def) return result(false, 'researchUnavailable')
  research.queue.splice(index, 1)
  if (index > 0 || !research.elapsed) addResearch(state, def.cost)
  if (index === 0) research.elapsed = 0
  return result(true, 'researchCanceled')
}
export function researchMinute(state: GameState) {
  const active = technology(state.research.queue[0])
  if (!active || !state.speed || ++state.research.elapsed < active.minutes) return
  state.research.elapsed = 0
  state.research.queue.shift()
  state.research.unlocked.push(active.id)
  recordNotice(state, 'research', { subject: active.id })
}
export function scholarIncome(state: GameState) {
  const points = state.buildings.reduce((total, b) => b.condition > 0 ? total + (b.kind === 'library' ? 2 * b.level : b.kind === 'school' ? b.level : 0) : total, 0)
  addResearch(state, points)
}
