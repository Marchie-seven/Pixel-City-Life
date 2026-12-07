import type { GameState, Point, Resources } from '../../types/game'
import { msg, type DisplayText } from '../../types/localization'
import { key, propAt, treeProp, type World } from '../world'
import { unlimitedItem } from './debugRules'
import { byCount, storageSpace, updateBag } from './economy'
import { count } from './narrative'

export const TIMBER_PER_TREE = 4
export function landCells(x: number, y: number, width: number, height: number) {
  const cells: Point[] = []
  for (let dy = 0; dy < height; dy++) for (let dx = 0; dx < width; dx++) cells.push({ x: x + dx, y: y + dy })
  return cells
}
export function clearingQuote(world: World, state: GameState, cells: Point[]) {
  const trees = state.content.items.some(item => item.id === 'wood')
  let wood = 0
  const vegetation: string[] = []
  for (const { x, y } of cells) {
    const id = key(x, y)
    const base = world.props.get(id)
    if (!base || !['pine', 'oak', 'berry', 'flowers', 'grass', 'reeds', 'stump'].includes(base.kind) || state.clearedVegetation?.[id]) continue
    vegetation.push(id)
    if (trees && treeProp(base.kind) && propAt(world, state, x, y)) wood += TIMBER_PER_TREE
  }
  return { vegetation, wood }
}
export function timberRecovery(state: GameState, wood: number, spending: Resources = {}) {
  const spent = Object.entries(spending).reduce((total, [id, amount]) => total + (unlimitedItem(state, id) ? 0 : Math.min(state.bag[id] ?? 0, amount)), 0)
  const spentWood = unlimitedItem(state, 'wood') ? 0 : Math.min(state.bag.wood ?? 0, spending.wood ?? 0)
  const kept = Math.max(0, Math.min(wood, storageSpace(state, byCount(state.bag) - spent), 1e9 - (state.bag.wood ?? 0) + spentWood))
  return { kept, discarded: wood - kept }
}
export function clearingMessage(confirmation: DisplayText, { kept, discarded }: ReturnType<typeof timberRecovery>) {
  return discarded ? msg('clearing.overflow', { confirmation, kept, discarded })
    : kept ? msg('clearing.withWood', { confirmation, wood: kept }) : confirmation
}
export function removeVegetation(state: GameState, vegetation: string[]) {
  if (!vegetation.length) return
  const cleared = state.clearedVegetation ??= {}
  for (const id of vegetation) {
    cleared[id] = true
    delete state.depleted[id]
  }
}
export function clearLand(state: GameState, quote: ReturnType<typeof clearingQuote>) {
  removeVegetation(state, quote.vegetation)
  const recovery = timberRecovery(state, quote.wood)
  if (recovery.kept) {
    updateBag(state, { wood: recovery.kept }, 'production', 'player')
    count(state, 'gather', recovery.kept, 'wood')
  }
  return recovery
}
