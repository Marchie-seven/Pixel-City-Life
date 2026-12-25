import type { GameState, Resources } from '../types/game'
import { policies } from '../game/systems/governance'
import { emptyProduction, type Production } from '../game/systems/production'
import { initialLogistics, type Logistics } from '../game/systems/transport'
import { object, resourceMap, whole } from './content'
import { WORLD_SIZE as MAP_SIZE } from '../game/world'

export function validProduction(value: unknown) {
  return object(value) && ['produced', 'consumed', 'imports', 'exports'].every(key => resourceMap(value[key]))
    && object(value.industries) && Object.entries(value.industries).length <= MAP_SIZE ** 2
    && Object.values(value.industries).every(row => object(row) && (row.direct===undefined||whole(row.direct)) && ['batches', 'attempts', 'income', 'expenses'].every(key => whole(row[key]))
      && resourceMap(row.produced) && resourceMap(row.consumed))
}
export function regionalSave(state: Record<string, unknown>, legacy: boolean, items: Set<string>) {
  const production = legacy ? state.production ?? emptyProduction() : state.production
  const logistics = legacy ? state.logistics ?? initialLogistics() : state.logistics
  const governance = legacy ? state.governance ?? { points: 0, active: [], roadLinks: 0, appointed: false } : state.governance
  if (!validProduction(production) || !object(logistics) || !object(governance)) return
  const goods = (value: unknown): value is Resources => object(value) && resourceMap(value) && Object.keys(value).every(id => items.has(id))
  if (!whole(governance.points, 0, 10000) || !whole(governance.roadLinks, 0, MAP_SIZE ** 2) || typeof governance.appointed !== 'boolean'
    || !Array.isArray(governance.active) || new Set(governance.active).size !== governance.active.length
    || !governance.active.every(id => policies.some(p => p.id === id))) return
  const provenance = logistics.provenance ?? {}
  if (!object(provenance) || !Object.entries(provenance).every(([id, record]) => items.has(id) && object(record) && Object.values(record).every(amount => whole(amount)))) return
  if (!whole(logistics.sequence, 1) || !object(logistics.reserves) || Object.keys(logistics.reserves).length > MAP_SIZE ** 2
    || !Object.values(logistics.reserves).every(goods) || !Array.isArray(logistics.shipments) || logistics.shipments.length > 12
    || !logistics.shipments.every(s => object(s) && whole(s.id, 1) && typeof s.source === 'string' && typeof s.depot === 'string'
      && ['supply', 'delivery'].includes(String(s.phase)) && goods(s.goods) && whole(s.started, 0, Number.MAX_SAFE_INTEGER) && whole(s.duration, 1, 100000)
      && Array.isArray(s.path) && s.path.length > 0 && s.path.length <= MAP_SIZE ** 2
      && s.path.every(p => object(p) && whole(p.x, 0, MAP_SIZE - 1) && whole(p.y, 0, MAP_SIZE - 1)))) return
  const rowIds = logistics.shipments.map(row => row.id)
  if (new Set(rowIds).size !== rowIds.length || rowIds.some(id => id >= Number(logistics.sequence))) return
  return { production: production as Production, logistics: { ...logistics, provenance } as unknown as Logistics, governance: governance as GameState['governance'] }
}
