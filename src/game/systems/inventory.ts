import type { GameState, Outcome } from '../../types/game'
import { label, msg } from '../../types/localization'
import { updateBag } from './economy'

export const DISCARD_CONFIRM_AT = 20
export function discardLimit(state: GameState, id: string) {
  const item = state.content.items.find(def => def.id === id)
  if (!item || item.discardable === false) return 0
  let reserved = 0
  for (const quest of state.content.quests) {
    if (state.quests[quest.id]?.status !== 'active') continue
    for (const objective of quest.objectives) {
      if (objective.metric === 'stock' && objective.target === id) reserved = Math.max(reserved, objective.count)
    }
  }
  return Math.max(0, (state.bag[id] ?? 0) - reserved)
}
export function discardItem(state: GameState, id: string, amount: number): Outcome {
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > discardLimit(state, id)) return { ok: false, text: msg('bag.discardInvalid') }
  updateBag(state, { [id]: -amount }, 'usage', undefined, 0, true)
  return { ok: true, text: msg('bag.discarded', { count: amount, item: label('items', id, 'name') }) }
}
