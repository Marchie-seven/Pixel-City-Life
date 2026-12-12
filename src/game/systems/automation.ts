import type { BuildingDef, Point } from '../../types/game'
import type { Valley } from '../engine'
import { entrance, footprint } from '../footprint'
import { roadType, canStand, MAP_SIZE } from '../world'
import { homeCapacity, rehouse } from './housing'
import { findBuilding, upgradeQuote } from './economy'
import { assignCareers } from './employment'
import { zoned } from './zones'
import { privateQuote, purchase, listingPrice } from './residentEconomy'

const trainingMinutes = [240, 600, 1200]
const distance = (a: Point, b: Point) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y)

export function autonomousDay(valley: Valley) {
  const { state, residents } = valley
  if (!state.autoManage) return
  let seats = Math.min(8, 1 + Math.floor(state.population / 60))
  const people = Object.entries(state.residents)
  for (const [id, person] of people) {
    const required = trainingMinutes[person.training ?? 0]
    if (required && (person.workExperience ?? 0) >= required && state.gold >= 600 && residents.train([id]).ok) {
      person.workExperience = (person.workExperience ?? 0) - required
      if (--seats === 0) break
    }
  }

  privateHousing(valley)
  assignCareers(valley)
}

function privateHousing(valley: Valley) {
  const { state } = valley
  const owned = new Map(state.buildings.filter(b => b.owner).map(b => [b.owner!, b]))
  const occupancy = new Map<string, number>()
  for (const home of Object.values(state.homes)) occupancy.set(home, (occupancy.get(home) ?? 0) + 1)
  const listings = state.buildings.filter(b => b.forSale)
    .sort((a, b) => b.level - a.level || b.condition - a.condition)
    .map(house => ({ house, price: listingPrice(state, house), full: (occupancy.get(house.uid) ?? 0) >= homeCapacity(state, house) }))
    .filter(entry => entry.price > 0)
  const pending = state.buildings.filter(b => b.owner && b.construction).length
  const byId = new Map(state.buildings.map(b => [b.uid, b]))
  const candidates = Object.entries(state.residents).filter(([id, person]) =>
    (person.account?.savings ?? 0) > 0 && !owned.get(id)?.construction)
    .sort(([a, x], [b, y]) => Number(!!state.homes[a]) - Number(!!state.homes[b]) || (y.account?.savings ?? 0) - (x.account?.savings ?? 0))
  // Price plans once, and scan the district only once per affordable plan per day.
  const plans = state.content.buildings.filter(def => def.housing && def.stage <= state.stage
    && (!def.technology || state.research.unlocked.includes(def.technology)))
    .map(def => ({ def, quote: privateQuote(state, def.price, def.materials) }))
    .filter(p => p.quote.stocked).sort((a, b) => b.def.housing - a.def.housing)
  const tried = new Set<string>()
  for (const [id, person] of candidates) {
    const home = owned.get(id), current = byId.get(state.homes[id])
    const account = person.account!
    // Keep one day's earnings for contingencies when already housed.
    const budget = account.savings - (current ? account.lastWage : 0)
    if (home) {
      if (pending >= 3 || home.level >= 3 || home.condition < 50) continue
      const cost = upgradeQuote(findBuilding(state, home.kind)!, home.level)
      if (budget >= privateQuote(state, cost.price, cost.materials).total && valley.commissionHomeUpgrade(home, id)) return
      continue
    }
    for (const { house, price, full } of listings) {
      if (full && current !== house) continue
      if (current && (house.level < current.level || house.condition < current.condition && house.level === current.level)) continue
      if (price <= budget && valley.navigation.canReach(person, entrance(house, findBuilding(state, house.kind)!), 3)
        && purchase(state, id, house)) {
        rehouse(state)
        valley.refresh()
        return
      }
    }
    if (pending >= 3 || current && current.level > 1) continue
    for (const { def, quote } of plans) {
      if (budget < quote.total || tried.has(def.id)) continue
      tried.add(def.id)
      const lot = housingLot(valley, person, def)
      if (lot && valley.build(def.id, lot.x, lot.y, 0, true, id).ok) return
    }
  }
}

function housingLot(valley: Valley, resident: Point, def: BuildingDef) {
  const { state, world, navigation } = valley
  const { width, height } = footprint(def)
  const lots: Point[] = []
  for (const zone of state.zones) if (zone.kind === 'housing') for (const area of zone.bounds) {
    for (let x = area.x; x < area.x + area.width; x++) for (let y = area.y; y < area.y + area.height; y++) {
      if (x + width > MAP_SIZE || y + height > MAP_SIZE) continue
      // Only sort roadside candidates, not every tile of a large district.
      let adjacent = false
      for (let dx = 0; dx < width && !adjacent; dx++)
        adjacent = !!(roadType(world, state, x + dx, y - 1) || roadType(world, state, x + dx, y + height))
      for (let dy = 0; dy < height && !adjacent; dy++)
        adjacent = !!(roadType(world, state, x - 1, y + dy) || roadType(world, state, x + width, y + dy))
      if (adjacent) lots.push({ x, y })
    }
  }
  for (const lot of lots.sort((a, b) => distance(a, resident) - distance(b, resident))) {
    const { x, y } = lot
    const edges = []
    for (let dx = 0; dx < width; dx++) edges.push({ x: x + dx, y: y - 1 }, { x: x + dx, y: y + height })
    for (let dy = 0; dy < height; dy++) edges.push({ x: x - 1, y: y + dy }, { x: x + width, y: y + dy })
    if (!edges.some(p => roadType(world, state, p.x, p.y) && canStand(world, state, p.x + .5, p.y + .5)
      && navigation.canReach(resident, p))) continue
    let legal = true
    for (let dy = 0; dy < height; dy++) for (let dx = 0; dx < width; dx++) {
      if (!zoned(state, x + dx, y + dy, 'housing')) legal = false
    }
    if (legal && valley.placement(def.id, x, y, true).ok) return lot
  }
}
