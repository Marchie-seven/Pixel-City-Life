import {fishery} from '../../data/fishing'
import { isPen } from '../../data/husbandry'
import type { Building, GameState, Point } from '../../types/game'
import { entrance } from '../footprint'
import { zoneNearby, zoned, type ZoneKind } from './zones'

export function districtType(state: GameState, site: Building): ZoneKind | undefined {
  if(fishery(site.kind))return 'fishing'
  if(isPen(site.kind))return 'livestock'
  if (site.kind === 'ore-quarry') return 'mining'
  if (site.kind === 'timber-yard') return 'forestry'
  if (site.kind === 'roadworks') return
  const art = state.content.buildings.find(def => def.id === site.kind)?.art
  if (art === 'farm') return 'agriculture'
  if (art === 'market') return 'commerce'
  if (art === 'workshop' || art === 'school') return 'industry'
}
const occupationalZones: Partial<Record<string, ZoneKind>> = { herder:'livestock', farmer: 'agriculture', logger: 'forestry', miner: 'mining', merchant: 'commerce', artisan: 'industry', teacher: 'industry', researcher: 'industry' }
export const occupationDistrict = (role: string) => occupationalZones[role]
export const rawWorksite = (kind: string) => kind === 'timber-yard' || kind === 'ore-quarry'
export const workRadius = (site: Building) => (rawWorksite(site.kind) ? 9 : 23) + (site.level - 1) * 3
export function inWorkDistrict(state: GameState, site: Building | undefined, kind: ZoneKind | undefined, point: Point) {
  if (site?.workZone !== undefined) {
    const zone = state.zones.find(zone => zone.id === site.workZone)
    return !!zone && (!kind || zone.kind === kind) && zone.bounds.some(r => point.x >= r.x && point.y >= r.y && point.x < r.x + r.width && point.y < r.y + r.height)
  }
  return !kind || zoned(state, point.x, point.y, kind)
}
export function eligibleDistrict(state: GameState, site: Building, kind = districtType(state, site)) {
  const def = state.content.buildings.find(def => def.id === site.kind)
  if (!def) return false
  if (site.workZone !== undefined) return state.zones.some(zone => zone.id === site.workZone && (!kind || zone.kind === kind))
  if (!kind) return true
  if(kind==='livestock')return zoned(state,site.x,site.y,kind)
  const point = entrance(site, def), r = workRadius(site)
  return kind === 'agriculture' || kind === 'mining' || kind === 'forestry'
    ? zoneNearby(state, kind, { x: point.x - r, y: point.y - r, width: 2 * r + 1, height: 2 * r + 1 })
    : zoned(state, point.x, point.y, kind)
}
