import type { GameState, Resources } from '../../types/game'

export interface OutputLog { produced: Resources; consumed: Resources; imports: Resources; exports: Resources }
export interface IndustryDay { direct?:number; purchases?:number; batches: number; attempts: number; income: number; expenses: number; produced: Resources; consumed: Resources }
export interface Production extends OutputLog { industries: Record<string, IndustryDay> }
export type Flow = 'production' | 'trade' | 'transfer' | 'usage'
export const emptyProduction = (): Production => ({ produced: {}, consumed: {}, imports: {}, exports: {}, industries: {} })
export function industryDay(state: GameState, source: string) {
  return state.production.industries[source] ??= { batches: 0, attempts: 0, income: 0, expenses: 0, produced: {}, consumed: {} }
}
export function allocateInventory(state: GameState, item: string, inventoryBefore: number, withdrawn: number, unitPrice = 0) {
  const sources = state.logistics?.provenance[item]
  if (!sources) return
  let recorded = Object.values(sources).reduce((total, count) => total + count, 0)
  // Untagged supplies are withdrawn before attributable manufactured stock.
  let remaining = Math.max(0, withdrawn - Math.max(0, inventoryBefore - recorded))
  for (const [id, count] of Object.entries(sources)) {
    if (!remaining) break
    const moved = Math.min(remaining, count)
    remaining -= moved
    sources[id] -= moved
    recorded -= moved
    if (!sources[id]) delete sources[id]
    if (unitPrice) {
      const row = industryDay(state, id)
      row.income = Math.min(1e9, row.income + moved * unitPrice)
    }
  }
  if (!recorded) delete state.logistics.provenance[item]
}
export function logFlow(state: GameState, item: string, value: number, flow: Flow, source?: string) {
  if (!value || flow === 'transfer') return
  const field = flow === 'trade' ? value > 0 ? 'imports' : 'exports' : value > 0 ? 'produced' : 'consumed'
  const amount = Math.abs(value)
  state.production[field][item] = Math.min(1e9, (state.production[field][item] ?? 0) + amount)
  if (source && (field === 'produced' || field === 'consumed')) {
    const line = industryDay(state, source)[field]
    line[item] = Math.min(1e9, (line[item] ?? 0) + amount)
  }
}
