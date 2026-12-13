import type { GameState } from '../../types/game'
import { activePolicy, type Policy } from './governance'
import { hasTechnology, type Technology } from './research'

export const STAGE_LIMITS = [50, 200, 500, 1000, 2000] as const
export const requirements: readonly { technology: Technology; policy: Policy; quest: string }[] = [
  { technology: 'agriculture', policy: 'irrigation', quest: 'basket' },
  { technology: 'construction', policy: 'trade', quest: 'crossing' },
  { technology: 'education', policy: 'paving', quest: 'charter' },
  { technology: 'services', policy: 'welfare', quest: 'district-charter' },
]
export const populationLimit = (state: GameState) => STAGE_LIMITS[state.stage] ?? STAGE_LIMITS[0]
export function breakthrough(state: GameState) {
  const cap = populationLimit(state)
  const required = requirements[state.stage]
  if (!required) return { cap }
  const quest = state.content.quests.find(q => q.id === required.quest && q.type === 'main')
    ?? state.content.quests.find(q => q.type === 'main' && q.id === 'charter')
  const met = { population: state.population >= cap, science: hasTechnology(state, required.technology),
    policy: activePolicy(state, required.policy), quest: !!quest && state.quests[quest.id]?.status === 'complete' }
  return { cap, next: { ...required, quest: quest?.id, met, eligible: Object.values(met).every(Boolean),
    capacity: STAGE_LIMITS[state.stage + 1], governance: 3 } }
}
