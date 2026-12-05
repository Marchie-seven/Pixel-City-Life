import { defaultContent } from '../../data/content'
import type { Building, Direction, GameState, NPCDef, Outcome, Point, Resources, Tool } from '../../types/game'
import { msg } from '../../types/localization'
import { villagePoint } from '../generation'
import type { Navigation } from '../pathfinding'
import { buildingAt, canStand, getTile, inBounds, key, propAt, safePosition, solidProp, type World } from '../world'
import { seasonOf } from './calendar'
import { addResearch } from './research'
import { debugEnabled, stock } from './debugRules'
import { byCount, findBuilding, money, removeResources, storage, updateBag } from './economy'

export const professions = ['farmer', 'logger', 'miner', 'builder', 'hauler', 'merchant', 'artisan', 'teacher', 'researcher'] as const
export type Profession = typeof professions[number]
export const activities = ['sleep', 'wake', 'commute', 'work', 'meal', 'rest', 'shop', 'social', 'free', 'return', 'deliver', 'waiting'] as const
type Activity = typeof activities[number]
const workplaces: Record<Profession, string[]> = {
  farmer: ['farm'], logger: ['warehouse', 'workshop'], miner: ['warehouse', 'workshop'], builder: ['workshop'],
  hauler: ['warehouse', 'market'], merchant: ['market'], artisan: ['workshop'], teacher: ['school'], researcher: ['school'],
}
export interface Resident extends Point {
  direction: Direction
  profession: Profession | null
  workplace: string | null
  activity: Activity
  hunger: number
  fatigue: number
  satisfaction: number
  cargo: Resources
  lastWork: number
  lastMeal: number
  lastShop: number
}
export interface Walker extends Point {
  direction: Direction; walking: boolean; path: Point[]; step: number; schedule: number
  goal?: string
  tool?: Tool
}

const outcome = (ok: boolean, key: string): Outcome => ({ ok, text: msg('living.' + key) })
const timeOf = (state: GameState) => 1440 * state.day + state.minute
const shiftOf = (state: GameState) => state.minute < 420 ? 0 : state.minute < 660 ? 1 : state.minute < 920 ? 2 : state.minute < 1140 ? 3 : 0

export function jobSites(state: GameState, profession: Profession) {
  return state.buildings.filter(building => {
    const def = findBuilding(state, building.kind)
    return def && def.jobs > 0 && workplaces[profession].includes(def.art)
  })
}
export function vacancies(state: GameState, building: Building, except?: string) {
  const assigned = Object.entries(state.residents).filter(([id, person]) => id !== except && person.workplace === building.uid && person.profession).length
  return Math.max(0, (findBuilding(state, building.kind)?.jobs ?? 0) * building.level - assigned)
}

export class ResidentLife {
  readonly actors: Record<string, Walker> = {}
  private sources: { wood: Point[]; stone: Point[] } = { wood: [], stone: [] }
  private ownedBeds = new Set<string>()
  private shift = -1
  revision = 0
  constructor(private state: GameState, private world: World, private nav: Navigation, previous: Record<string, Walker> = {}) {
    for (const prop of world.props.values()) {
      if (prop.kind === 'rock') this.sources.stone.push(prop)
      if (prop.kind === 'pine' || prop.kind === 'oak') this.sources.wood.push(prop)
    }
    for (let y = 65; y <= 68; y++) for (let x = 58; x <= 62; x++) {
      const point = villagePoint(state.seed, state.worldVersion, { x, y })
      this.ownedBeds.add(key(point.x, point.y))
    }
    this.shift = shiftOf(state)
    for (const npc of state.content.npcs) {
      const routine = this.authored(npc, this.routine(npc))
      const stored = Object.hasOwn(state.residents, npc.id) ? state.residents[npc.id] : undefined
      const { x, y } = safePosition(world, state, stored ?? routine)
      const defaultSite = state.worldVersion === 2 && (npc.id === 'mira' ? state.buildings.find(b => b.uid === 'cooperative') : npc.id === 'nora' ? state.buildings.find(b => b.uid === 'supply') : undefined)
      const person: Resident = stored ?? { x, y, direction: 'down', profession: defaultSite ? (npc.id === 'mira' ? 'farmer' : 'merchant') : null, workplace: defaultSite ? defaultSite.uid : null,
        activity: 'free', hunger: 18, fatigue: 14, satisfaction: state.satisfaction,
        cargo: {}, lastMeal: 0, lastShop: 0, lastWork: timeOf(state) }
      person.x = x; person.y = y
      state.residents[npc.id] = person
      this.actors[npc.id] = previous[npc.id] ?? { x, y, direction: person.direction, walking: false, path: [], step: 0, schedule: shiftOf(state) }
    }
    this.update(true)
  }
  home(id: string) {
    const npc = this.state.content.npcs.find(entry => entry.id === id)
    return npc ? this.authored(npc, npc.home) : undefined
  }
  assign(id: string, profession: Profession | null, uid: string | null) {
    const person = Object.hasOwn(this.state.residents, id) && this.state.residents[id]
    if (!person || !this.actors[id]) return outcome(false, 'residentMissing')
    if (profession && (!professions.includes(profession) || !uid)) return outcome(false, 'workplaceInvalid')
    if (profession) {
      const site = jobSites(this.state, profession).find(entry => entry.uid === uid)
      if (!site || site.condition <= 0) return outcome(false, 'workplaceInvalid')
      if (!vacancies(this.state, site, id)) return outcome(false, 'workplaceFull')
    }
    person.profession = profession
    person.workplace = profession ? uid : null
    person.lastWork = timeOf(this.state)
    this.actors[id].goal = undefined
    this.update(true)
    return outcome(true, profession ? 'assigned' : 'unassigned')
  }
  rebuild() {
    for (const [id, actor] of Object.entries(this.actors)) {
      actor.goal = undefined
      const person = this.state.residents[id]
      if (person.workplace && !this.state.buildings.some(b => b.uid === person.workplace)) { person.workplace = null; person.profession = null }
      if (!canStand(this.world, this.state, actor.x, actor.y)) {
        const point = safePosition(this.world, this.state, actor)
        Object.assign(actor, point); Object.assign(this.state.residents[id], point)
      }
    }
    this.update(true)
  }
  update(force = false) {
    const state = this.state, next = shiftOf(state), changed = this.shift !== next
    this.shift = next
    for (let index = 0; index < state.content.npcs.length; index++) {
      const npc = state.content.npcs[index], person = state.residents[npc.id], actor = this.actors[npc.id]
      actor.schedule = next
      if (!force && !changed && (state.minute + index * 7) % 15 !== 0) continue
      if (!force && !changed) {
        person.hunger = Math.min(100, person.hunger + 1)
        person.fatigue = Math.min(100, Math.max(0, person.fatigue + (person.activity === 'sleep' ? -3 : person.activity === 'rest' ? -2 : person.activity === 'work' ? 2 : .5)))
        const target = state.satisfaction - person.hunger * .2 - person.fatigue * .12 + (person.profession ? 9 : 1)
        person.satisfaction = Math.min(100, Math.max(0, person.satisfaction + (target - person.satisfaction) * .06))
      }
      this.decide(npc, person, actor, index, force)
    }
  }
  walk(delta: number) {
    for (const [id, actor] of Object.entries(this.actors)) {
      const target = actor.path[actor.step]
      actor.walking = !!target
      if (!target) continue
      const dx = target.x - actor.x, dy = target.y - actor.y
      const distance = Math.hypot(dx, dy), speed = .0019 * delta
      const ratio = distance <= speed ? 1 : speed / distance
      const x = actor.x + dx * ratio, y = actor.y + dy * ratio
      if (!canStand(this.world, this.state, x, y)) { actor.path = []; actor.goal = undefined; actor.walking = false; continue }
      if (distance > .02) actor.direction = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up')
      actor.x = x; actor.y = y
      if (ratio === 1) actor.step++
      const person = this.state.residents[id]
      person.x = x; person.y = y; person.direction = actor.direction
    }
  }
  private authored(npc: NPCDef, point: Point) {
    const base = defaultContent.npcs.find(entry => entry.id === npc.id)
    const authored = base && [base.home, ...base.route].some(p => p.x === point.x && p.y === point.y)
    const value = authored ? villagePoint(this.state.seed, this.state.worldVersion, point) : point
    return { x: value.x + .5, y: value.y + .5 }
  }
  private routine(npc: NPCDef) {
    return this.shift > 0 ? npc.route[(this.shift - 1) % npc.route.length] ?? npc.home : npc.home
  }
  private go(actor: Walker, point: Point, approach = 0) {
    const id = Math.floor(point.x) + ',' + Math.floor(point.y) + '/' + approach
    if (actor.goal !== id) {
      actor.goal = id
      actor.path = this.nav.route(actor, point, approach)
      actor.step = 0
    }
    return actor.path.length > 0 && actor.step >= actor.path.length
  }
  private sitePoint(building: Building) {
    const def = findBuilding(this.state, building.kind)!
    return { x: building.x + Math.floor(def.width / 2) + .5, y: building.y + def.height - .5 }
  }
  private deliver(person: Resident, actor: Walker, fallback: Point, force: boolean) {
    const state = this.state
    const depot = state.buildings.find(b => findBuilding(state, b.kind)?.art === 'warehouse' && b.condition > 0)
      ?? state.buildings.find(b => findBuilding(state, b.kind)?.art === 'market' && b.condition > 0)
    person.activity = 'deliver'
    const arrived = this.go(actor, depot ? this.sitePoint(depot) : fallback, 3)
    if (!force && arrived && byCount(state.bag) + byCount(person.cargo) <= storage(state)) {
      updateBag(state, person.cargo)
      person.cargo = {}
    }
  }
  private decide(npc: NPCDef, person: Resident, actor: Walker, index: number, force: boolean) {
    const state = this.state, minute = state.minute
    const home = this.authored(npc, npc.home)
    const work = state.buildings.find(b => b.uid === person.workplace && b.condition > 0)
    actor.tool = undefined
    if (minute < 360 || minute >= 1260) {
      person.activity = this.go(actor, home, 3) ? 'sleep' : 'return'
      return
    }
    if (minute < 420) {
      person.activity = 'wake'
      this.go(actor, home, 3)
      return
    }
    if (minute >= 720 && minute < 780) {
      person.activity = 'meal'
      this.go(actor, this.authored(npc, this.routine(npc)), 3)
      if (!force && person.lastMeal !== state.day) {
        // The daily town ration already accounts for meals.
        if (stock(state, 'food') >= Math.max(1, Math.ceil(state.population / 3))) person.hunger = Math.max(0, person.hunger - 62)
        person.lastMeal = state.day
      }
      return
    }
    if (person.fatigue > 80 || minute >= 1140) {
      person.activity = this.go(actor, home, 3) ? 'rest' : 'return'
      return
    }
    if (byCount(person.cargo)) {
      this.deliver(person, actor, home, force)
      return
    }
    if (work && person.profession && minute >= 480 + (index % 3) * 20 && minute < 1050) {
      this.work(person, actor, work, force)
      return
    }
    if (minute >= 1050) {
      const market = state.buildings.find(b => findBuilding(state, b.kind)?.art === 'market')
      person.activity = market && index % 2 === 0 ? 'shop' : 'social'
      const arrived = this.go(actor, market && person.activity === 'shop' ? this.sitePoint(market) : this.authored(npc, this.routine(npc)), 3)
      if (!force && arrived && person.activity === 'shop' && person.lastShop !== state.day) {
        if (stock(state, 'berry') > 0) { updateBag(state, { berry: -1 }); money(state, 3); person.hunger = Math.max(0, person.hunger - 8) }
        person.lastShop = state.day
      }
      return
    }
    person.activity = 'free'
    this.go(actor, this.authored(npc, this.routine(npc)), 3)
  }
  private work(person: Resident, actor: Walker, site: Building, force: boolean) {
    const { state, world } = this, profession = person.profession!
    const def = findBuilding(state, site.kind)!
    const elapsed = timeOf(state) - person.lastWork
    let point = this.sitePoint(site), resource: Point | undefined
    let handoff: Resident | undefined
    if (profession === 'logger' || profession === 'miner') {
      const material = profession === 'logger' ? 'wood' : 'stone'
      const nearby = this.sources[material].filter(p => Math.abs(p.x - point.x) + Math.abs(p.y - point.y) <= 23 && propAt(world, state, p.x, p.y))
        .sort((a, b) => Math.hypot(a.x + .5 - actor.x, a.y + .5 - actor.y) - Math.hypot(b.x + .5 - actor.x, b.y + .5 - actor.y))
      resource = nearby.slice(0, 8).find(p => this.nav.route(actor, p, 1).length)
      if (!resource) { person.activity = 'waiting'; this.go(actor, point, 3); return }
      point = resource
    } else if (profession === 'hauler') {
      handoff = Object.values(state.residents).find(worker => worker !== person && worker.profession !== 'hauler' && byCount(worker.cargo) && Math.hypot(worker.x - point.x, worker.y - point.y) <= 14)
      if (handoff) point = handoff
    } else if (profession === 'farmer') {
      const farm = this.farmTarget(site)
      if (!farm) { person.activity = 'waiting'; this.go(actor, point, 3); return }
      point = farm
    }
    const arrived = this.go(actor, point, resource ? 1 : 3)
    person.activity = arrived ? 'work' : actor.path.length ? 'commute' : 'waiting'
    const interval = profession === 'farmer' ? 45 : 135
    if (!arrived || force || elapsed < Math.ceil(interval / Math.max(.4, site.condition / 100))) return
    if (profession === 'farmer') {
      actor.tool = this.farm(person, point)
      if (actor.tool) this.revision++
    }
    else if (resource && propAt(world, state, resource.x, resource.y)) {
      const item = profession === 'logger' ? 'wood' : 'stone'
      if (!state.content.items.some(entry => entry.id === item)) return
      state.depleted[key(resource.x, resource.y)] = state.day + 3
      person.cargo[item] = item === 'wood' ? 4 : 3
      this.nav.invalidate()
      this.revision++
      actor.tool = item === 'wood' ? 'axe' : 'pick'
    } else if (profession === 'hauler') {
      if (handoff && byCount(handoff.cargo) && Math.hypot(handoff.x - actor.x, handoff.y - actor.y) <= 2) { person.cargo = handoff.cargo; handoff.cargo = {} }
      else person.activity = 'waiting'
    } else if (profession === 'builder') {
      if (site.condition < 100 && stock(state, 'wood') > 0) { updateBag(state, { wood: -1 }); site.condition = Math.min(100, site.condition + 6) }
      else person.activity = 'waiting'
    } else if (profession === 'artisan') {
      if (byCount(def.output) && Object.entries(def.input).every(([id, count]) => stock(state, id) >= count)) { removeResources(state, def.input); person.cargo = { ...def.output } }
      else person.activity = 'waiting'
    } else if (profession === 'merchant') money(state, Math.min(5, Math.floor(def.revenue / 20)))
    else if (profession === 'teacher') person.satisfaction = Math.min(100, person.satisfaction + 2)
    else if (profession === 'researcher') { addResearch(state, 1); actor.tool = 'hand' }
    person.lastWork = timeOf(state)
  }
  private farmTarget(site: Building) {
    const { state, world } = this
    const area: Point[] = []
    for (let y = site.y - 1; y <= site.y + 4; y++) for (let x = site.x - 2; x <= site.x + 4; x++) {
      const id = key(x, y)
      if (!inBounds(x, y) || this.ownedBeds.has(id) || buildingAt(state, x, y) || !['grass', 'soil', 'forest'].includes(getTile(world, x, y))) continue
      const prop = propAt(world, state, x, y)
      if (!prop || !solidProp(prop.kind)) area.push({ x, y })
    }
    const beds = area.slice(0, 6)
    const soil = (p: Point) => state.plots[key(p.x, p.y)]
    const crop = (p: Point) => state.content.crops.find(c => c.id === soil(p)?.crop)
    const ready = beds.find(p => { const c = crop(p); return c && soil(p).growth >= c.days })
    const thirsty = beds.find(p => soil(p)?.crop && !soil(p).watered)
    const seed = state.content.crops.some(c => c.seasons.includes(seasonOf(state.day)) && stock(state, c.seed) > 0)
    return ready ?? thirsty ?? (seed ? beds.find(p => !soil(p)?.crop) : undefined)
  }
  private farm(person: Resident, point: Point): Tool | undefined {
    const state = this.state, id = key(point.x, point.y), plot = state.plots[id]
    if (!plot) {
      state.plots[id] = { ...point, growth: 0, watered: state.weather === 'Rain', planted: state.day }
      return 'hoe'
    }
    if (!plot.crop) {
      const crop = state.content.crops.find(c => c.seasons.includes(seasonOf(state.day)) && stock(state, c.seed) > 0)
      if (!crop) return
      updateBag(state, { [crop.seed]: -1 })
      plot.crop = crop.id; plot.growth = debugEnabled(state, 'instantCrops') ? crop.days : 0; plot.planted = state.day
      return 'seeds'
    }
    const crop = state.content.crops.find(c => c.id === plot.crop)
    if (crop && plot.growth >= crop.days) {
      person.cargo[crop.product] = crop.yield
      delete plot.crop
      plot.growth = 0
      return 'sickle'
    }
    if (!plot.watered) { plot.watered = true; return 'water' }
  }
}

