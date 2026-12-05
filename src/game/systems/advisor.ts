import type { GameState } from '../../types/game'
import { label, msg, type Message } from '../../types/localization'
import { forecastTown, MIGRATION_SATISFACTION, stages } from './economy'

export type AdviceAction = 'build' | 'ledger' | 'help'
export interface Advice { text: Message; action: AdviceAction }
export const townPerks = ['none', 'warehouse', 'market', 'clinic', 'hall'] as const

export function councilReport(state: GameState) {
  const forecast = forecastTown(state)
  const { stats, blocks, housing, jobs, foodRequired, availableFood, satisfaction, arrivals, income, paid } = forecast
  const next = stages[state.stage + 1]
  const requirements = next ? [
    { key: 'population', current: state.population, goal: next.population },
    { key: 'buildings', current: stats.operating, goal: next.buildings },
    { key: 'gold', current: state.gold, goal: next.gold },
    { key: 'satisfaction', current: state.satisfaction, goal: next.satisfaction },
  ] as const : []
  const advice: Advice[] = []
  if (blocks.includes('housing')) advice.push({ text: msg('advisor.housing'), action: 'build' })
  if (blocks.includes('jobs')) advice.push({ text: msg('advisor.jobs'), action: 'build' })
  if (blocks.includes('food')) advice.push({ text: msg('advisor.food', { missing: foodRequired - availableFood }), action: 'help' })
  if (blocks.includes('satisfaction') || (next && state.satisfaction < next.satisfaction)) advice.push({
    text: msg('advisor.satisfaction', { goal: Math.max(MIGRATION_SATISFACTION, next?.satisfaction ?? 0) }), action: 'build',
  })
  if (!paid || income < stats.upkeep || (next && state.gold < next.gold)) advice.push({ text: msg('advisor.budget'), action: 'ledger' })
  const candidate = state.content.buildings.find(def => def.art === 'cottage' && def.stage <= state.stage)
  if (candidate && (state.bag.wood ?? 0) < (candidate.materials.wood ?? 0)) advice.push({ text: msg('advisor.wood', {
    building: label('buildings', candidate.id, 'name'), count: candidate.materials.wood,
  }), action: 'help' })
  if (next && stats.operating < next.buildings && blocks.length === 0) advice.push({ text: msg('advisor.buildings', { count: next.buildings - stats.operating }), action: 'build' })
  if (next && !advice.length && state.population < next.population) advice.push({ text: msg('advisor.wait', { count: arrivals }), action: 'help' })
  const unlocks = state.content.buildings.filter(def => def.stage === state.stage + 1 && (!def.technology || state.research.unlocked.includes(def.technology)))
  return { forecast, stats, housing, jobs, satisfaction, arrivals, foodRequired, availableFood, blocks, advice, requirements, unlocks }
}
