import type { GameState, Outcome } from '../../types/game'
import { msg } from '../../types/localization'
import { debugEnabled } from './debugRules'

export const policies = [
  { id: 'irrigation', cost: 2, rank: 1, prosperity: 0, requires: [], upkeep: 8 },
  { id: 'trade', cost: 3, rank: 1, prosperity: 12, requires: [], upkeep: 5 },
  { id: 'paving', cost: 4, rank: 2, prosperity: 25, requires: ['trade'], upkeep: 12 },
  { id: 'schools', cost: 4, rank: 2, prosperity: 25, requires: [], upkeep: 22 },
  { id: 'industry', cost: 5, rank: 3, prosperity: 42, requires: ['paving'], upkeep: 20 },
  { id: 'welfare', cost: 5, rank: 3, prosperity: 40, requires: ['schools'], upkeep: 25 },
  { id: 'regional', cost: 7, rank: 4, prosperity: 55, requires: ['industry', 'welfare'], upkeep: 26 },
] as const
export type Policy = typeof policies[number]['id']
export const activePolicy = (state: GameState, id: Policy) => state.governance.active.includes(id)
export function addGovernance(state: GameState, amount: number) { state.governance.points = Math.max(0, Math.min(10000, state.governance.points + amount)) }
export const policyUpkeep = (state: GameState) => policies.filter(p => activePolicy(state, p.id)).reduce((total, p) => total + p.upkeep, 0)
export function policyLocked(state: GameState, policy: typeof policies[number], prosperity: number, toggle = false) {
  return !debugEnabled(state, 'ignoreLocks') && (state.rank < policy.rank || prosperity < policy.prosperity || policy.requires.some(id => !activePolicy(state, id)))
    || !toggle && !debugEnabled(state, 'governance') && state.governance.points < policy.cost
}
export function setPolicy(state: GameState, id: Policy, prosperity: number): Outcome {
  const policy = policies.find(def => def.id === id)
  if (!policy) return { ok: false, text: msg('alpha.policyLocked') }
  if (activePolicy(state, id)) {
    const remove = new Set<Policy>([id])
    for (const def of policies) if (def.requires.some(prerequisite => remove.has(prerequisite))) remove.add(def.id)
    state.governance.active = state.governance.active.filter(entry => !remove.has(entry))
    return { ok: true, text: msg('alpha.policyCanceled') }
  }
  if (policyLocked(state, policy, prosperity)) return { ok: false, text: msg('alpha.policyLocked') }
  if (!debugEnabled(state, 'governance')) addGovernance(state, -policy.cost)
  state.governance.active.push(id)
  return { ok: true, text: msg('alpha.policyApplied') }
}
