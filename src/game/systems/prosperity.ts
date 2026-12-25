import type { GameState } from '../../types/game'
import { debugRules } from './debugRules'
import { cityStats } from './economy'
import type { Transport } from './transport'

export function prosperity(state: GameState, transport?: Transport) {
  const stats = cityStats(state)
  const flow = Object.values(state.production.produced).reduce((a, b) => a + b, 0)
    + Object.values(state.ledger.at(-1)?.production?.produced ?? {}).reduce((a, b) => a + b, 0)
  const routes = transport?.connections()
  const links = routes ? routes.filter(route => route.route).length : state.governance.roadLinks
  const network = state.buildings.filter(b => !b.construction && b.condition > 0 && (b.kind !== 'rail' || b.under) && state.content.buildings.find(d => d.id === b.kind)?.art === 'road').length
  const balance = state.ledger.at(-1)
  const foodUnit = Math.max(3, state.population / 2)
  const metrics = [
    { id: 'people', value: Math.min(15, state.population / 2 + stats.employment / 15), limit: 15 },
    { id: 'buildings', value: Math.min(15, stats.operating * 1.2 + stats.amenities / 4), limit: 15 },
    { id: 'industry', value: Math.min(15, flow / 3), limit: 15 },
    { id: 'budget', value: Math.max(0, Math.min(15, ((balance?.income ?? state.dayIncome) - (balance?.expenses ?? state.dayExpenses)) / 30 + state.gold / 1100)), limit: 15 },
    { id: 'supplies', value: Math.min(10, (state.bag.food ?? 0) / foodUnit), limit: 10 },
    { id: 'roads', value: Math.min(15, network / 2 + links * 2), limit: 15 },
    { id: 'science', value: Math.min(10, state.research.unlocked.length * 1.25), limit: 10 },
    { id: 'policy', value: Math.min(5, state.governance.active.length * 2), limit: 5 },
  ].map(metric => ({ ...metric, value: Math.floor(metric.value) }))
  const score = metrics.reduce((sum, metric) => sum + metric.value, 0)
  const weakest = metrics.filter(m => m.value < m.limit).sort((a, b) => a.value / a.limit - b.value / b.limit).slice(0, 2)
  return { score: debugRules(state)?.score ?? score, actual: score, metrics, weakest, links, network, fullSupply: 10 * foodUnit }
}
