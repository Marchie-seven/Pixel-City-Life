import type { Building, Point } from '../../types/game'
import type { Valley } from '../engine'
import { entrance, footprint } from '../footprint'
import { roadType, canStand, MAP_SIZE, START } from '../world'
import { villagePoint } from '../generation'
import { buildCostCheck, findBuilding, forecastTown } from './economy'
import { jobSites, workSlots, type Profession } from './residents'
import { zoned } from './zones'
import { eligibleDistrict } from './worksites'

const roles: Profession[] = ['farmer', 'logger', 'miner', 'artisan', 'hauler', 'merchant', 'teacher', 'researcher']
const minMinutes = [240, 600, 1200]
const distance = (a: Point, b: Point) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y)

export function autonomousDay(valley: Valley) {
  const { state, residents } = valley
  if (!state.autoManage) return
  let trainingPlaces = Math.min(8, 1 + Math.floor(state.population / 60))
  for (const [id, person] of Object.entries(state.residents)) {
    const required = minMinutes[person.training ?? 0]
    if (required && (person.workExperience ?? 0) >= required && state.gold >= 600 && residents.train([id]).ok) {
      person.workExperience = (person.workExperience ?? 0) - required
      if (--trainingPlaces === 0) break
    }
  }
  const free = Object.entries(state.residents).filter(([, person]) => !person.manualJob && (!person.profession ||
    person.profession === 'builder' && !state.buildings.some(b => b.uid === person.workplace && (b.construction || b.kind === 'builders-guild'))))
  const guildAvailable = Object.values(state.residents).some(person => person.profession === 'builder'
    && state.buildings.some(b => b.uid === person.workplace && b.kind === 'builders-guild' && !b.construction && b.condition > 0))
  if (!free.length && !guildAvailable) return
  // Reassign automatic crews that have finished, without clearing any manual job.
  for (const [id, person] of free) if (person.profession) residents.automaticAssign(id, null, null)
  const sites = state.buildings.filter(b => b.construction)
  if (!sites.some(b => (findBuilding(state, b.kind)?.housing ?? 0) > 0)) {
    const forecast = forecastTown(state)
    const unmetHousing = forecast.stats.housing < state.population || forecast.blocks.length === 1 && forecast.blocks[0] === 'housing'
    if (unmetHousing) {
      const lot = housingLot(valley)
      if (lot && valley.build(lot.kind, lot.x, lot.y, 0, true).ok) sites.push(state.buildings.at(-1)!)
    }
  }
  const used = new Map<string, number>()
  for (const person of Object.values(state.residents)) if (person.workplace && person.profession) {
    const key = person.workplace + (person.profession === 'builder' ? ':crew' : '')
    used.set(key, (used.get(key) ?? 0) + 1)
  }
  const openings: { site: Building; role: Profession; location: Point; remaining: number }[] = []
  function offer(site: Building, role: Profession) {
    const key = site.uid + (role === 'builder' ? ':crew' : '')
    const remaining = workSlots(state, site, role) - (used.get(key) ?? 0)
    if (remaining > 0) openings.push({ site, role, remaining, location: entrance(site, findBuilding(state, site.kind)!) })
  }
  for (const site of sites) offer(site, 'builder')
  for (const site of state.buildings) if (site.kind === 'builders-guild' && !site.construction && site.condition > 0) offer(site, 'builder')
  for (const role of roles) for (const site of jobSites(state, role)) if (site.condition > 0 && eligibleDistrict(state, site)) offer(site, role)
  for (const [id, person] of free) {
    let best: typeof openings[number] | undefined, score = Infinity
    for (const job of openings) {
      const value = distance(person, job.location) + (job.role === 'builder' ? 0 : 256)
      if (!job.remaining || value >= score || !valley.navigation.canReach(person, job.location, 3)) continue
      best = job
      score = value
    }
    if (!best) continue
    residents.automaticAssign(id, best.role, best.site.uid)
    // Roles offered by the same building share one vacancy pool.
    for (const job of openings) if (job.site === best.site && (job.role === 'builder') === (best.role === 'builder')) job.remaining--
  }
  residents.update(true)
}

function housingLot(valley: Valley) {
  const { state, world, navigation } = valley
  const center = villagePoint(state.seed, state.worldVersion, START)
  const origin = state.player
  const blueprints = state.content.buildings.filter(def => def.housing > 0 && def.stage <= state.stage && (!def.technology || state.research.unlocked.includes(def.technology))
    && buildCostCheck(state, def.price, def.materials).ok).sort((a, b) => b.housing - a.housing)
  const zones = state.zones.filter(zone => zone.kind === 'housing')
  const candidates: Point[] = []
  for (let distance = 3; distance <= 24; distance++) {
    const x = Math.floor(center.x), y = Math.floor(center.y)
    for (let dy = -distance; dy <= distance; dy++) for (const side of [-1, 1]) candidates.push({ x: x + side * distance, y: y + dy })
    for (let dx = -distance + 1; dx < distance; dx++) for (const side of [-1, 1]) candidates.push({ x: x + dx, y: y + side * distance })
  }
  for (const zone of zones) for (const r of zone.bounds) for (let y = r.y; y < r.y + r.height; y++) for (let x = r.x; x < r.x + r.width; x++) {
    if (distance(center, { x, y }) > 22) candidates.push({ x, y })
  }
  for (const [planned, roadRequired] of [[true, true], [true, false], [false, true], [false, false]]) for (const def of blueprints) for (const point of candidates) {
    const { x, y } = point
    if (x < 1 || y < 1 || x + def.width >= MAP_SIZE || y + def.height >= MAP_SIZE) continue
    const door = { x: x + Math.floor(def.width / 2) + .5, y: y + def.height + .5 }
    if (roadRequired && !roadType(world, state, Math.floor(door.x), Math.floor(door.y)) && !roadType(world, state, x - 1, y)) continue
    const size = footprint(def)
    let allowed = true
    for (let dy = 0; dy < size.height; dy++) for (let dx = 0; dx < size.width; dx++) {
      const housing = zoned(state, x + dx, y + dy, 'housing')
      if (planned ? !housing : zoned(state, x + dx, y + dy) && !housing) allowed = false
    }
    if (allowed && canStand(world, state, door.x, door.y) && navigation.canReach(origin, door) && valley.placement(def.id, x, y, false, 0, true).ok) {
      return { ...point, kind: def.id }
    }
  }
}
