import type { Building, GameState, Point, Resources } from '../../types/game'
import { workshopStock } from './construction'
import { entrance, footprint } from '../footprint'
import { eligibleDistrict, rawWorksite } from './worksites'
import { productionRecipe } from './mineralRecipes'
import { managedIndustries } from '../../data/regional-content'
import { inBounds, isBlocked, key, roadType, type World } from '../world'
import { activePolicy } from './governance'
import { byCount, findBuilding, storage, updateBag } from './economy'
import { industryDay, logFlow } from './production'
import { stock, unlimitedItem } from './debugRules'
import { creditLabor } from './residentEconomy'
import type { Resident } from './residents'

const neighbors = [[1, 0], [-1, 0], [0, -1], [0, 1]]
const MAX_TRIPS = 12
export interface Shipment { id: number; source: string; depot: string; phase: 'supply' | 'delivery'; goods: Resources; path: Point[]; started: number; duration: number }
export interface Logistics { shipments: Shipment[]; reserves: Record<string, Resources>; provenance: Record<string, Resources>; sequence: number }
export const initialLogistics = (): Logistics => ({ shipments: [], reserves: {}, provenance: {}, sequence: 1 })
const time = (state: GameState) => (state.day - 1) * 1440 + state.minute
const roadLevel = (world: World, state: GameState, x: number, y: number) => {
  const road = roadType(world, state, x, y)
  return road === 'brick' || road === 'lit' || road === 'paved' ? 2 : road ? 1 : 0
}
function doorway(world: World, state: GameState, building: Building) {
  const def = findBuilding(state, building.kind)
  if (!def) return []
  const { width, height } = footprint(def, building.orientation)
  if (building.orientation) {
    const p = entrance(building, def)
    const x = Math.floor(p.x) + (building.orientation === 1 ? -1 : building.orientation === 3 ? 1 : 0)
    const y = Math.floor(p.y) - Number(building.orientation === 2)
    return inBounds(x, y) && !isBlocked(world, state, x, y) ? [{ x, y }] : []
  }
  const cells: Point[] = []
  for (let y = building.y - 1; y <= building.y + height; y++) for (let x = building.x - 1; x <= building.x + width; x++) {
    if ((x === building.x - 1 || x === building.x + width || y === building.y - 1 || y === building.y + height)
      && inBounds(x, y) && !isBlocked(world, state, x, y)) cells.push({ x, y })
  }
  return cells
}
function entrances(world: World, state: GameState, building: Building) {
  const entries = new Map<string, Point>()
  for (const point of doorway(world, state, building)) {
    if (roadLevel(world, state, point.x, point.y)) entries.set(key(point.x, point.y), point)
    for (const [dx, dy] of neighbors) {
      const x = point.x + dx, y = point.y + dy
      if (inBounds(x, y) && roadLevel(world, state, x, y)) entries.set(key(x, y), { x, y })
    }
  }
  return [...entries.values()]
}
type Connection = { path: Point[]; duration: number; depot: string; efficiency: number }
const isDepot = (state: GameState, b: Building) => {
  const def = findBuilding(state, b.kind)
  return b.condition > 0 && (def?.art === 'market' || def?.art === 'warehouse' && !managedIndustries.has(def.id))
}
export class Transport {
  revision = 0
  private cached = new Map<string, Connection | null>()
  private depotEntrances?: Map<string,string>
  private snapshot = ''
  constructor(readonly state: GameState, readonly world: World) {}
  private synchronize() {
    const topology = this.state.buildings.map(b => b.uid + ':' + b.kind + ':' + b.x + ':' + b.y + ':' + (b.orientation ?? 0) + ':' + Number(b.condition > 0) + ':' + (b.under?.kind ?? '') + ':' + (b.bridge ? b.bridge.axis + b.bridge.length : '')).join('/')
      + '/' + (activePolicy(this.state, 'paving') ? 'p' : '') + '/' + Number(this.state.research.unlocked.includes('transport'))
    if (topology !== this.snapshot) { this.snapshot = topology; this.cached.clear(); this.depotEntrances = undefined }
  }
  connections() {
    this.synchronize()
    return this.state.buildings.filter(b => !b.construction && !b.kind.startsWith('town-rail-') && b.kind !== 'rail' && !isDepot(this.state, b) && findBuilding(this.state, b.kind)?.art !== 'road')
      .map(b => ({ building: b, route: this.cachedRoute(b) }))
  }
  private cachedRoute(building: Building) {
    if (this.cached.has(building.uid)) return this.cached.get(building.uid)
    const path = this.plan(building)
    this.cached.set(building.uid, path)
    return path
  }
  private plan(building: Building): Connection | null {
    const { state, world } = this
    const paths = new Map<string, { point: Point; parent?: string }>()
    const queue: Point[] = []
    // Reuse the same depot perimeter until roads, entrances or depot availability change.
    const ownDepot = isDepot(state, building)
    let end = ownDepot ? undefined : this.depotEntrances
    if (!end) {
      end = new Map<string, string>()
      for (const depot of state.buildings) if (depot.uid !== building.uid && isDepot(state, depot)) {
        for (const p of entrances(world, state, depot)) end.set(key(p.x, p.y), depot.uid)
      }
      if (!ownDepot) this.depotEntrances = end
    }
    if (!end.size) return null
    for (const p of entrances(world, state, building)) { paths.set(key(p.x, p.y), { point: p }); queue.push(p) }
    for (const point of queue) {
      const id = key(point.x, point.y), depot = end.get(id)
      if (depot) {
        const path: Point[] = []
        for (let node = paths.get(id); node; node = node.parent ? paths.get(node.parent) : undefined) path.push(node.point)
        path.reverse()
        const paved = path.filter(p => roadLevel(world, state, p.x, p.y) === 2).length
        const speed = (activePolicy(state, 'paving') ? .75 : 1) * (state.research.unlocked.includes('transport') ? .86 : 1)
        const duration = Math.max(25, Math.round((30 + (path.length - paved) * 5 + paved * 2) * speed))
        return { path, duration, depot, efficiency: Math.max(.25, Math.min(1, 70 / duration)) }
      }
      for (const [dx, dy] of neighbors) {
        const x = point.x + dx, y = point.y + dy, id = key(x, y)
        if (paths.has(id) || !inBounds(x, y) || !roadLevel(world, state, x, y)) continue
        const next = { x, y }
        paths.set(id, { point: next, parent: key(point.x, point.y) }); queue.push(next)
      }
    }
    return null
  }
  private dispatch(building: Building, route: Connection, phase: Shipment['phase'], goods: Resources) {
    this.state.logistics.shipments.push({
      id: this.state.logistics.sequence++, source: building.uid, depot: route.depot, phase, goods,
      path: phase === 'supply' ? route.path.slice().reverse() : route.path, started: time(this.state), duration: route.duration,
    })
  }
  private finish() {
    const { state, world } = this
    state.logistics.shipments = state.logistics.shipments.filter(shipment => {
      if (time(state) - shipment.started < shipment.duration) return true
      const operational = state.buildings.some(b => b.uid === shipment.depot && isDepot(state, b))
        && state.buildings.some(b => b.uid === shipment.source && b.condition > 0)
        && shipment.path.every(p => roadLevel(world, state, p.x, p.y))
      if (!operational && shipment.phase === 'delivery') {
        const source = state.buildings.find(b => b.uid === shipment.source)
        if (source) {
          this.synchronize()
          const alternate = this.cachedRoute(source)
          if (alternate) Object.assign(shipment, { depot: alternate.depot, path: alternate.path, started: time(state), duration: alternate.duration })
          return true
        }
      }
      if (shipment.phase === 'supply' && operational) {
        const bin = state.logistics.reserves[shipment.source] ??= {}
        for (const [id, count] of Object.entries(shipment.goods)) bin[id] = (bin[id] ?? 0) + count
      } else {
        // Loaded carts can return to the shared warehouse after a route is cut.
        const reserved = shipment.phase === 'supply'
        if (!reserved && byCount(state.bag) + byCount(shipment.goods) > storage(state)) return true
        updateBag(state, shipment.goods, 'transfer')
        if (shipment.phase === 'delivery') for (const [id, amount] of Object.entries(shipment.goods)) {
          const entries = state.logistics.provenance[id] ??= {}
          entries[shipment.source] = Math.min(1e9, (entries[shipment.source] ?? 0) + amount)
        }
      }
      return false
    })
  }
  productionBlocker(building: Building) {
    const { state } = this
    const def = findBuilding(state, building.kind)
    if (!def || !managedIndustries.has(building.kind)) return
    this.synchronize()
    if (!this.cachedRoute(building)) return 'roads'
    const shipment = state.logistics.shipments.find(entry => entry.source === building.uid)
    if (shipment) return shipment.phase === 'supply' ? 'incoming' : 'shipping'
    const bin = state.logistics.reserves[building.uid] ?? {}
    const recipe = productionRecipe(state, building, def)
    if (Object.entries(recipe.input).some(([id, count]) => stock(state, id) < count - (bin[id] ?? 0))) return 'materials'
  }
  step(force = false) {
    this.finish()
    const { state } = this
    if (!force && state.minute % 120 !== 0) return
    this.synchronize()
    const busy = new Set(state.logistics.shipments.map(s => s.source))
    const workers = new Map<string, Resident[]>()
    for (const person of Object.values(state.residents)) if (person.workplace && person.profession === 'artisan' && person.activity === 'work') {
      const staff = workers.get(person.workplace) ?? []
      staff.push(person); workers.set(person.workplace, staff)
    }
    for (const building of state.buildings) {
      if (building.suspended || !managedIndustries.has(building.kind) || !building.condition || busy.has(building.uid) || state.logistics.shipments.length >= MAX_TRIPS) continue
      const def = findBuilding(state, building.kind)
      if (!def || !byCount(def.output)) continue
      const raw = rawWorksite(building.kind)
      if (!raw && !eligibleDistrict(state, building, 'industry')) continue
      const staff = workers.get(building.uid) ?? []
      const record = industryDay(state, building.uid)
      if (force || state.minute >= 480 && state.minute < 1080) record.attempts++
      const route = this.cachedRoute(building)
      if (!route) continue
      const bin = state.logistics.reserves[building.uid] ?? {}
      if (raw) {
        if (!byCount(bin)) continue
        record.batches++
        this.dispatch(building, route, 'delivery', bin)
        delete state.logistics.reserves[building.uid]
        continue
      }
      if (!staff.length) continue
      const recipe = productionRecipe(state, building, def)
      if (Object.entries(recipe.input).some(([id, count]) => (bin[id] ?? 0) < count)) {
        const needed = Object.fromEntries(Object.entries(recipe.input).map(([id, amount]): [string, number] => [id, Math.max(0, amount - (bin[id] ?? 0))]).filter(([, count]) => count > 0))
        if (Object.entries(needed).some(([id, count]) => workshopStock(state, id) < count)) continue
        updateBag(state, Object.fromEntries(Object.entries(needed).map(([id, n]) => [id, -n])), 'transfer')
        this.dispatch(building, route, 'supply', needed)
        continue
      }
      const products = recipe.output
      for (const person of staff) if (person.labor?.managedMinutes) {
        creditLabor(person, person.labor.managedMinutes)
        person.labor.managedMinutes = 0
      }
      for (const [id, amount] of Object.entries(recipe.input)) {
        bin[id] -= amount
        if (!unlimitedItem(state, id)) logFlow(state, id, -amount, 'production', building.uid)
      }
      const training = staff.reduce((sum, person) => sum + (person.training ?? 0), 0) / staff.length
      const multiplier = building.level * (activePolicy(state, 'industry') ? 1.35 : 1) * (1 + training * .15) * route.efficiency * building.condition / 100
      const output = Object.fromEntries(Object.entries(products).map(([id, quantity]) => [id, Math.max(1, Math.floor(quantity * multiplier))]))
      for (const [id, amount] of Object.entries(output)) {
        logFlow(state, id, amount, 'production', building.uid)
        const lead = staff[0]
        if (lead) { const totals = lead.produced ??= {}; totals[id] = Math.min(1e9, (totals[id] ?? 0) + amount) }
      }
      record.batches++
      this.dispatch(building, route, 'delivery', output)
    }
  }
  refund(uid: string) {
    const bin = this.state.logistics.reserves[uid]
    if (bin) updateBag(this.state, bin, 'transfer')
    delete this.state.logistics.reserves[uid]
  }
}
export function shipmentLocation(shipment: Shipment, state: GameState) {
  const progress = Math.max(0, Math.min(1, (time(state) + state.clockCarry / 235 - shipment.started) / shipment.duration))
  const step = progress * Math.max(0, shipment.path.length - 1)
  const start = shipment.path[Math.floor(step)], next = shipment.path[Math.ceil(step)]
  if (!start || !next) return
  return { x: start.x + .5 + (next.x - start.x) * (step % 1), y: start.y + .5 + (next.y - start.y) * (step % 1), direction: Math.sign(next.x - start.x) }
}
