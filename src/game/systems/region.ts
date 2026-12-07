import type { GameState, Outcome } from '../../types/game'
import { label, msg } from '../../types/localization'
import { costCheck, money, storageSpace, updateBag } from './economy'
import { addResearch } from './research'
import { recordNotice } from './notices'
import { hash } from '../world'
import { activePolicy } from './governance'
import { debugEnabled, stock } from './debugRules'

export const settlements = [
  { id: 'alder', x: 22, y: 29, population: 27, level: 1, offers: 'wood', needs: 'stone', buy: 14, sell: 16 },
  { id: 'basalt', x: 76, y: 32, population: 63, level: 2, offers: 'stone', needs: 'food', buy: 16, sell: 18 },
  { id: 'southbank', x: 47, y: 74, population: 107, level: 3, offers: 'food', needs: 'lumber', buy: 19, sell: 38 },
  { id: 'maltford', x: 20, y: 61, population: 82, level: 3, offers: 'wheat', needs: 'bread', buy: 17, sell: 40, unlock: { rank: 2, stage: 1, technology: 'commerce' } },
  { id: 'bellhaven', x: 79, y: 71, population: 157, level: 4, offers: 'ore', needs: 'metal', buy: 22, sell: 44, unlock: { rank: 3, stage: 2, technology: 'industry' } },
] as const
export type Settlement = typeof settlements[number]['id']
type Cooperation = 'aid' | 'festival' | 'study'
export interface Partnership {
  relation: number; shipments: number; day: number; received: number; sent: number
  aid: number; festival: number; study: number
  contract?: { period: number; delivered: boolean }
}
export type RegionState = Partial<Record<Settlement, Partnership>>
export const regionState = (state: GameState, id: Settlement): Partnership => state.region[id] ?? {
  relation: 0, shipments: 0, day: state.day, received: 0, sent: 0, aid: 0, festival: 0, study: 0,
}
const result = (ok: boolean, key: string): Outcome => ({ ok, text: msg('living.' + key) })
export function featuredTown(state: GameState) {
  return state.day % 6 === 3 ? settlements[hash(state.seed + ':' + state.day) % settlements.length].id : undefined
}
export function dawnRegion(state: GameState) {
  const town = featuredTown(state)
  if (town) recordNotice(state, 'regional', { subject: town, amount: 1 })
}
export function regionTerms(state: GameState, id: Settlement) {
  const town = settlements.find(entry => entry.id === id)!
  const partnership = regionState(state, id)
  const active = partnership.day === state.day
  const improved = state.buildings.some(b => b.kind === 'trade-center' && b.condition > 0)
  const festival = featuredTown(state) === id
  const civic = state.buildings.some(b => b.kind === 'civic-depot' && b.condition > 0)
  const locked = !debugEnabled(state, 'ignoreLocks') && 'unlock' in town && (state.rank < town.unlock.rank || state.stage < town.unlock.stage || !state.research.unlocked.includes(town.unlock.technology))
  const volume = locked ? 0 : (improved ? 35 : 20) + (civic ? 10 : 0) + (activePolicy(state, 'regional') ? 10 : 0)
  return {
    importCost: town.buy - Number(improved), exportPrice: town.sell + Number(improved) + (festival ? 3 : 0),
    festival, locked, gate: 'unlock' in town ? town.unlock : undefined,
    importLimit: Math.max(0, volume - (active ? partnership.received : 0)),
    exportLimit: Math.max(0, volume - (active ? partnership.sent : 0)),
  }
}
export function regionalTrade(state: GameState, id: Settlement, direction: 'import' | 'export', quantity: number): Outcome {
  const town = settlements.find(entry => entry.id === id)
  if (!town || (direction !== 'import' && direction !== 'export') || !Number.isSafeInteger(quantity) || quantity < 1) return result(false, 'regionInvalid')
  const importing = direction === 'import', terms = regionTerms(state, id)
  if (terms.locked) return result(false, 'regionGate')
  const item = importing ? town.offers : town.needs
  if (!state.content.items.some(def => def.id === item)) return result(false, 'regionInvalid')
  const price = (importing ? terms.importCost : terms.exportPrice) * quantity
  if (quantity > (importing ? terms.importLimit : terms.exportLimit)) return result(false, 'regionLimit')
  if (importing) {
    if (quantity > Math.min(storageSpace(state), 1e9 - (state.bag[item] ?? 0))) return { ok: false, text: msg('feedback.storageFull') }
    if (state.gold < price && !debugEnabled(state, 'gold')) return { ok: false, text: msg('feedback.notEnoughGold') }
  } else {
    if (stock(state, item) < quantity) return { ok: false, text: msg('feedback.notEnoughToSell') }
    if (state.gold > 1_000_000_000 - price) return result(false, 'treasuryFull')
  }
  const progress = regionState(state, id)
  if (progress.day !== state.day) { progress.day = state.day; progress.received = 0; progress.sent = 0 }
  updateBag(state, { [item]: importing ? quantity : -quantity }, 'trade', undefined, importing ? 0 : terms.exportPrice)
  money(state, importing ? -price : price)
  if (importing) progress.received += quantity
  else progress.sent += quantity
  // Standing is earned per crate of five units, independent of how the order was split.
  const milestones = Math.floor((progress.received + progress.sent) / 5) - Math.floor((progress.received + progress.sent - quantity) / 5)
  progress.shipments = Math.min(1000000, progress.shipments + quantity)
  progress.relation = Math.min(100, progress.relation + milestones)
  state.region[id] = progress
  return { ok: true, text: msg('living.regionDone', { item: label('items', item, 'name'), quantity }) }
}
export function deliveryQuote(state: GameState, id: Settlement) {
  const town = settlements.find(entry => entry.id === id)
  if (!town) return
  const period = Math.floor((state.day - 1) / 5)
  const quantity = 4 + hash(state.seed + id + period) % 4
  const partnership = regionState(state, id)
  const status = partnership.contract?.period === period ? (partnership.contract.delivered ? 'done' : 'active') : 'offered'
  return { period, quantity, reward: (town.sell + 6) * quantity, item: town.needs, status }
}
export function delivery(state: GameState, id: Settlement, deliver: boolean): Outcome {
  const quote = deliveryQuote(state, id)
  if (!quote || state.rank < 1 || regionTerms(state, id).locked) return result(false, 'regionGate')
  const partnership = regionState(state, id)
  if (deliver) {
    if (quote.status !== 'active') return result(false, 'contractUnavailable')
    if (stock(state, quote.item) < quote.quantity) return { ok: false, text: msg('feedback.notEnoughToSell') }
    if (state.gold > 1_000_000_000 - quote.reward) return result(false, 'treasuryFull')
    updateBag(state, { [quote.item]: -quote.quantity }, 'trade', undefined, quote.reward / quote.quantity)
    money(state, quote.reward)
    partnership.shipments = Math.min(1000000, partnership.shipments + quote.quantity)
    partnership.relation = Math.min(100, partnership.relation + 3)
    recordNotice(state, 'regional', { subject: id, amount: 2 })
  } else if (quote.status !== 'offered') return result(false, 'contractUnavailable')
  partnership.contract = { period: quote.period, delivered: deliver }
  state.region[id] = partnership
  return result(true, deliver ? 'contractComplete' : 'contractAccepted')
}
export function cooperate(state: GameState, id: Settlement, action: Cooperation) {
  if (!settlements.some(town => town.id === id) || !['aid', 'festival', 'study'].includes(action)) return result(false, 'regionInvalid')
  const partnership = regionState(state, id)
  const cost = action === 'aid' ? { rank: 1, gold: 0, food: 5, delay: 4, relation: 0 }
    : action === 'festival' ? { rank: 2, gold: 180, food: 8, delay: 8, relation: 10 }
    : { rank: 3, gold: 140, food: 0, delay: 6, relation: 15 }
  if (regionTerms(state, id).locked || state.rank < cost.rank || partnership.relation < cost.relation) return result(false, 'regionGate')
  if (partnership[action] && state.day - partnership[action] < cost.delay) return result(false, 'regionCooldown')
  const check = costCheck(state, cost.gold, cost.food ? { food: cost.food } : {})
  if (!check.ok) return check
  money(state, -cost.gold)
  if (cost.food) updateBag(state, { food: -cost.food })
  partnership[action] = state.day
  partnership.relation = Math.min(100, partnership.relation + (action === 'aid' ? 6 : 10))
  state.region[id] = partnership
  if (action === 'festival') state.satisfaction = Math.min(100, state.satisfaction + 6)
  if (action === 'study') addResearch(state, 5)
  recordNotice(state, 'regional', { subject: id })
  return result(true, 'regionCooperated')
}
