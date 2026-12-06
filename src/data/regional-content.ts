import type { BuildingDef, Content, CropDef, ItemDef } from '../types/game'

import { withMinerals } from './minerals'

const goods: ItemDef[] = [
  { id: 'wheat-seed', name: 'Wheat seed', description: 'Plant in spring or summer. Needs three watered days.', buy: 18, sell: 6, art: 'seeds' },
  { id: 'wheat', name: 'Wheat', description: 'Milled into flour after harvest.', buy: 23, sell: 11, art: 'bean' },
  { id: 'flour', name: 'Flour', description: 'Milled wheat for baking.', buy: 36, sell: 18, art: 'food' },
  { id: 'bread', name: 'Bread', description: 'A baked good for the local or regional market.', buy: 63, sell: 32, art: 'food', energy: 32 },
  { id: 'ore', name: 'Iron ore', description: 'Raw material for the foundry.', buy: 28, sell: 13, art: 'stone' },
  { id: 'metal', name: 'Refined metal', description: 'Materials for civic construction and trade.', buy: 67, sell: 35, art: 'brick' },
]
const wheat: CropDef = { id: 'wheat', name: 'Wheat', seed: 'wheat-seed', product: 'wheat', color: '#d7b75a', days: 3, seasons: ['Spring', 'Summer'], yield: 4 }
const facility = (def: Partial<BuildingDef> & Pick<BuildingDef, 'id' | 'name' | 'description'>): BuildingDef => ({
  art: 'workshop', width: 2, height: 2, stage: 1, technology: 'industry', price: 900, materials: { wood: 12, stone: 8 },
  upkeep: 12, revenue: 0, housing: 0, jobs: 3, amenity: 0, output: {}, input: {}, ...def,
})
export const industryFacilities = [
  facility({ id: 'grain-mill', name: 'Grain Mill', description: 'Delivers flour after receiving three wheat by road.', stage: 0, technology: 'agriculture', price: 650, input: { wheat: 3 }, output: { flour: 2 } }),
  facility({ id: 'bakery', name: 'Village Bakery', description: 'Bakes bread from flour and wood fuel.', input: { flour: 2, wood: 1 }, output: { bread: 3 } }),
  facility({ id: 'timber-yard', name: 'Timber Yard', description: 'Harvests nearby trees and ships timber to the depot.', art: 'warehouse', technology: 'construction', input: {}, output: { wood: 4 } }),
  facility({ id: 'ore-quarry', name: 'Ore Quarry', description: 'Extracts deposits in nearby planned mining districts and ships the recovered minerals by road.', input: {}, output: { ore: 3 } }),
  facility({ id: 'smelter', name: 'Smelter', description: 'Refines iron, copper and gold ores and fires quartz using wood or coal.', stage: 2, technology: 'energy', price: 1850, materials: { brick: 8, stone: 20 }, input: { ore: 3, wood: 2 }, output: { metal: 2 } }),
  facility({ id: 'civic-depot', name: 'Civic Logistics Office', description: 'Upgrade regional shipping throughput and storage. Requires the town mayor and 35 prosperity.', art: 'warehouse', stage: 2, technology: 'commerce', price: 1600, materials: { stone: 18, metal: 4 }, prosperity: 35, office: 2, jobs: 5, housing: 0, amenity: 3 }),
]
export const managedIndustries = new Set(['grain-mill', 'bakery', 'timber-yard', 'ore-quarry', 'smelter'])
export function withRegionalContent(content: Content): Content {
  const add = <T extends { id: string }>(from: T[], entries: T[]) => [...from, ...entries.filter(entry => !from.some(current => current.id === entry.id))]
  return withMinerals({ ...content, items: add(content.items, goods), crops: add(content.crops, [wheat]), buildings: add(content.buildings, industryFacilities) })
}
