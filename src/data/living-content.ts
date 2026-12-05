import type { BuildingDef, Content, ItemDef } from '../types/game'

const items: ItemDef[] = [
  { id: 'lumber', name: 'Cut lumber', description: 'Prepared timber for advanced construction.', buy: 0, sell: 22, art: 'wood' },
  { id: 'hardware', name: 'Forged fittings', description: 'Durable fasteners produced from stone and fuel.', buy: 0, sell: 42, art: 'stone' },
]
const facilities: BuildingDef[] = [
  { id: 'well', name: 'Stone Well', description: 'Waters nearby beds before midnight growth.', art: 'park', width: 1, height: 1, stage: 0, technology: 'agriculture', price: 420, materials: { stone: 14, wood: 4 }, upkeep: 6, revenue: 0, housing: 0, jobs: 0, amenity: 1, input: {}, output: {} },
  { id: 'stone-house', name: 'Stone House', description: 'Solid masonry housing for six residents.', art: 'cottage', width: 2, height: 2, stage: 1, technology: 'construction', price: 620, materials: { stone: 18, wood: 8 }, upkeep: 9, revenue: 0, housing: 6, jobs: 0, amenity: 2, input: {}, output: {} },
  { id: 'sawmill', name: 'Sawmill', description: 'A staffed mill cuts wood into lumber for trade and construction.', art: 'workshop', width: 3, height: 2, stage: 1, technology: 'industry', price: 1150, materials: { wood: 22, stone: 16 }, upkeep: 24, revenue: 0, housing: 0, jobs: 4, amenity: 0, input: { wood: 3 }, output: { lumber: 2 } },
  { id: 'forge', name: 'Foundry', description: 'A staffed furnace shapes stone and timber fuel into fittings.', art: 'workshop', width: 3, height: 2, stage: 2, technology: 'energy', price: 1550, materials: { lumber: 8, stone: 24 }, upkeep: 28, revenue: 0, housing: 0, jobs: 4, amenity: 0, input: { wood: 2, stone: 3 }, output: { hardware: 2 } },
  { id: 'stone-road', name: 'Paved Road', description: 'A durable, fast route for residents and deliveries.', art: 'road', width: 1, height: 1, stage: 0, technology: 'transport', price: 45, materials: { stone: 2 }, upkeep: 0, revenue: 0, housing: 0, jobs: 0, amenity: 0, input: {}, output: {}, walkable: true },
  { id: 'transport-depot', name: 'Transport Depot', description: 'A depot for haulers. Holds an additional 220 units per level.', art: 'warehouse', width: 3, height: 2, stage: 1, technology: 'transport', price: 980, materials: { wood: 14, stone: 16 }, upkeep: 19, revenue: 18, housing: 0, jobs: 5, amenity: 0, input: {}, output: {} },
  { id: 'trade-center', name: 'Trade House', description: 'Improves regional offers and adds merchant positions.', art: 'market', width: 3, height: 2, stage: 2, technology: 'commerce', price: 1480, materials: { lumber: 6, stone: 18 }, upkeep: 30, revenue: 90, housing: 0, jobs: 5, amenity: 3, input: {}, output: {} },
  { id: 'library', name: 'Library', description: 'Produces research points daily and employs teachers and researchers.', art: 'school', width: 2, height: 2, stage: 1, technology: 'education', price: 960, materials: { wood: 18, stone: 12 }, upkeep: 17, revenue: 12, housing: 0, jobs: 4, amenity: 5, input: {}, output: {} },
  { id: 'windmill', name: 'Windmill', description: 'Reduces daily operating costs by 12 gold per level when maintained.', art: 'farm', width: 2, height: 2, stage: 2, technology: 'energy', price: 1520, materials: { lumber: 8, stone: 20 }, upkeep: 5, revenue: 0, housing: 0, jobs: 0, amenity: 2, input: {}, output: {} },
  { id: 'fire-station', name: 'Fire Station', description: 'Reduces damage from incidents and improves public satisfaction.', art: 'clinic', width: 2, height: 2, stage: 2, technology: 'services', price: 1380, materials: { lumber: 5, stone: 17 }, upkeep: 21, revenue: 0, housing: 0, jobs: 3, amenity: 8, input: {}, output: {} },
]
// Legacy/custom packs keep edits to identifiers they already own.
export function withLivingContent(content: Content): Content {
  const merge = <T extends { id: string }>(existing: T[], extra: T[]) => [...existing, ...extra.filter(def => !existing.some(current => current.id === def.id))]
  return { ...content, buildings: merge(content.buildings, facilities), items: merge(content.items, items) }
}
