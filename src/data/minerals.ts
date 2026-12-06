import type { Content, ItemDef } from '../types/game'
export const minerals = ['coal', 'ore', 'copper-ore', 'gold-ore', 'quartz'] as const
export type Mineral = typeof minerals[number]
export const mineralColors: Record<Mineral, string> = {
  coal: '#3d4650', ore: '#b37565', 'copper-ore': '#d39b6d', 'gold-ore': '#eed17a', quartz: '#e7dde8',
}
const goods: ItemDef[] = [
  { id: 'coal', name: 'Coal', description: 'A concentrated fuel for the smelter.', buy: 24, sell: 10, art: 'stone' },
  { id: 'copper-ore', name: 'Copper ore', description: 'Smelt in the foundry with coal or wood fuel.', buy: 31, sell: 15, art: 'stone' },
  { id: 'gold-ore', name: 'Gold ore', description: 'Refine in the foundry to make high-value bullion.', buy: 48, sell: 23, art: 'stone' },
  { id: 'quartz', name: 'Quartz', description: 'Fired in the foundry to make glass.', buy: 25, sell: 12, art: 'stone' },
  { id: 'copper', name: 'Copper ingot', description: 'Refined in the foundry for trade.', buy: 72, sell: 40, art: 'brick' },
  { id: 'gold-ingot', name: 'Gold ingot', description: 'A valuable export from the foundry.', buy: 108, sell: 67, art: 'brick' },
  { id: 'glass', name: 'Glass', description: 'A finished good made by firing quartz.', buy: 53, sell: 31, art: 'brick' },
]
export function withMinerals(content: Content): Content {
  return { ...content, items: [...content.items, ...goods.filter(item => !content.items.some(old => old.id === item.id))] }
}
