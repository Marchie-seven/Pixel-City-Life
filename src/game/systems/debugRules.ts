import type { GameState, Outcome, Point, Resources } from '../../types/game'

export const developerBuild = import.meta.env.DEV || import.meta.env.MODE === 'developer'
export const debugSwitches = ['gold', 'energy', 'wood', 'stone', 'food', 'seeds', 'science', 'other', 'freeBuild', 'ignoreLocks', 'instantBuild', 'instantResearch', 'instantCrops', 'migration', 'governance'] as const
export type DebugSwitch = typeof debugSwitches[number]
export const debugRates = [5, 10, 50, 100] as const
export type DebugRate = typeof debugRates[number]
export interface DebugRules {
  switches: Partial<Record<DebugSwitch, boolean>>
  rate?: DebugRate
  score?: number
  paths: boolean
  collision: boolean
  metrics: boolean
  pending?: { kind: string; at: Point; remaining: number }
  constructionResult?: Outcome
  researchWaivers?: Set<string>
}
const attached = new WeakMap<object, DebugRules>()
export function attachDebugRules(state: GameState): DebugRules {
  if (!developerBuild) throw new Error('Developer build required')
  const rules: DebugRules = { switches: {}, paths: false, collision: false, metrics: false }
  attached.set(state, rules)
  return rules
}
export function debugRules(state: object) { return attached.get(state) }
export function debugEnabled(state: GameState, key: DebugSwitch) { return attached.get(state)?.switches[key] === true }
export function resetDebugRules(state: GameState) {
  const rules = debugRules(state)
  if (rules) Object.assign(rules, { switches: {}, score: undefined, rate: undefined, paths: false, collision: false, metrics: false, pending: undefined, constructionResult: undefined })
}
export function detachDebugRules(state: GameState) { attached.delete(state) }
export function unlimitedItem(state: Pick<GameState, 'bag'>, id: string) {
  const rules = debugRules(state)
  if (!rules) return false
  if (id === 'wood' || id === 'stone' || id === 'food') return rules.switches[id] === true
  if ((state as GameState).content.crops.some(crop => crop.seed === id)) return rules.switches.seeds === true
  return rules.switches.other === true
}
export function stock(state: GameState, item: string, bag: Resources = state.bag) {
  return unlimitedItem(state, item) ? 1_000_000_000 : bag[item] ?? 0
}
export function effectiveSpeed(state: GameState) {
  return state.speed ? debugRules(state)?.rate ?? state.speed : 0
}
