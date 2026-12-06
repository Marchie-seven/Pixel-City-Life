import type { Building, BuildingDef, GameState, Resources } from '../../types/game'
import { stock } from './debugRules'

export interface Recipe { input: Resources; output: Resources }
const products = [
  { mineral: 'ore', count: 3, product: 'metal', yield: 2 },
  { mineral: 'copper-ore', count: 3, product: 'copper', yield: 2 },
  { mineral: 'gold-ore', count: 3, product: 'gold-ingot', yield: 1 },
  { mineral: 'quartz', count: 3, product: 'glass', yield: 2 },
]
export function foundryRecipes() {
  return products.flatMap(row => ['coal', 'wood'].map(fuel => ({
    input: { [row.mineral]: row.count, [fuel]: fuel === 'coal' ? 1 : 2 },
    output: { [row.product]: row.yield },
  })))
}
const alternatives = foundryRecipes()
export function productionRecipe(state: GameState, building: Building, def: BuildingDef): Recipe {
  if (def.id !== 'smelter') return def
  const bin = state.logistics.reserves[building.uid] ?? {}
  const viable = alternatives.filter(recipe => Object.keys(recipe.output).every(id => state.content.items.some(item => item.id === id)))
  return viable.find(recipe => Object.entries(recipe.input).every(([id, amount]) => (bin[id] ?? 0) >= amount))
    ?? viable.find(recipe => Object.entries(recipe.input).every(([id, amount]) => (bin[id] ?? 0) + stock(state, id) >= amount))
    ?? def
}
