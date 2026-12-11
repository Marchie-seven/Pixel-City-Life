import type { Building, Point } from '../../types/game'
import type { Valley } from '../engine'
import { entrance, footprint } from '../footprint'
import { roadType, canStand, MAP_SIZE, START } from '../world'
import { villagePoint } from '../generation'
import { findBuilding, upgradeQuote } from './economy'
import { assignCareers } from './employment'
import { zoned, zoneNearby } from './zones'
import { privateQuote } from './residentEconomy'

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
  // Limit daily commissions to keep the builders employed on open projects and conserve stock.
  if (state.buildings.filter(b => b.owner && b.construction).length >= 3) return
  const candidates = Object.entries(state.residents).filter(([, person]) => person.profession && (person.account?.savings ?? 0) > 0)
    .sort(([a, x], [b, y]) => Number(!!state.homes[a]) - Number(!!state.homes[b]) || (y.account?.savings ?? 0) - (x.account?.savings ?? 0))
  for (const [id, person] of candidates) {
    const home = owned.get(id)
    if (home) {
      if (home.construction || home.level >= 3) continue
      const def = findBuilding(state, home.kind)!
      const quote = upgradeQuote(def, home.level), budget = privateQuote(state, quote.price, quote.materials)
      if (budget.stocked && person.account!.savings >= budget.total && valley.commissionHomeUpgrade(home, id)) return
      continue
    }
    const plans = state.content.buildings.filter(def => def.housing > 0 && def.stage <= state.stage
      && (!def.technology || state.research.unlocked.includes(def.technology)))
      .filter(def => {
        const quote = privateQuote(state, def.price, def.materials)
        return quote.stocked && person.account!.savings >= quote.total
      }).sort((a, b) => b.housing - a.housing)
    if (!plans.length) continue
    const lot = housingLot(valley, person, plans)
    if (lot && valley.build(lot.kind, lot.x, lot.y, 0, true, id).ok) return
  }
}

function housingLot(valley: Valley, resident: Point, blueprints: Valley['state']['content']['buildings']) {
  const { state, world, navigation } = valley
  const center = villagePoint(state.seed, state.worldVersion, START)
  const nearby: Point[] = []
  for (let y = Math.floor(center.y) - 24; y <= Math.floor(center.y) + 24; y++) {
    for (let x = Math.floor(center.x) - 24; x <= Math.floor(center.x) + 24; x++) nearby.push({ x, y })
  }
  const residential = state.zones.filter(zone => zone.kind === 'housing').flatMap(zone => zone.bounds)
  const planned = residential.flatMap(area => Array.from({ length: area.width * area.height }, (_, i) => ({
    x: area.x + i % area.width, y: area.y + Math.floor(i / area.width),
  })))
  for (const [candidates, priority, roadRequired] of [[planned, true, true], [planned, true, false], [nearby, false, true], [nearby, false, false]] as const) {
    const locations = candidates.slice().sort((a, b) => distance(resident, a) - distance(resident, b))
    for (const def of blueprints) for (const point of locations) {
      const { x, y } = point, size = footprint(def)
      if (x < 1 || y < 1 || x + size.width >= MAP_SIZE || y + size.height >= MAP_SIZE) continue
      const door = { x: x + Math.floor(size.width / 2) + .5, y: y + size.height + .5 }
      if (roadRequired && !roadType(world, state, Math.floor(door.x), Math.floor(door.y)) && !roadType(world, state, x - 1, y)) continue
      if (priority ? !zoneNearby(state, 'housing', { ...point, ...size }) : zoned(state, x, y) && !zoned(state, x, y, 'housing')) continue
      let legal = true
      for (let dy = 0; dy < size.height; dy++) for (let dx = 0; dx < size.width; dx++) {
        const housing = zoned(state, x + dx, y + dy, 'housing')
        if (priority ? !housing : zoned(state, x + dx, y + dy) && !housing) legal = false
      }
      if (legal && canStand(world, state, door.x, door.y) && navigation.canReach(resident, door) && valley.placement(def.id, x, y, true, 0, true).ok) return { ...point, kind: def.id }
    }
  }
}
