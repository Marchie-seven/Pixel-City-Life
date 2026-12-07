import { managedIndustries } from '../../data/regional-content'
import { industryDay, logFlow } from './production'
import { defaultContent } from '../../data/content'
import type { Building, Direction, GameState, NPCDef, Outcome, Point, Resources, Tool } from '../../types/game'
import { msg } from '../../types/localization'
import { FARM_WORK, FarmWork, farmWorkMinutes } from './farmWork'
import { entrance } from '../footprint'
import { zoned, zoneNearby, type ZoneKind } from './zones'
import { villagePoint } from '../generation'
import type { Navigation } from '../pathfinding'
import { canStand, key, propAt, safePosition, treeProp, type World } from '../world'
import { addResearch } from './research'
import { debugEnabled, stock } from './debugRules'
import { buildCostCheck, byCount, findBuilding, money, removeResources, storage, updateBag } from './economy'

export const professions = ['farmer', 'logger', 'miner', 'builder', 'hauler', 'merchant', 'artisan', 'teacher', 'researcher'] as const
export type Profession = typeof professions[number]
export const activities = ['sleep', 'wake', 'commute', 'work', 'meal', 'rest', 'shop', 'social', 'free', 'return', 'deliver', 'waiting', 'waiting-zone'] as const
type Activity = typeof activities[number]
const productionZone: Partial<Record<Profession, ZoneKind>> = { farmer: 'agriculture', logger: 'forestry', miner: 'mining', builder: 'industry', merchant: 'commerce', artisan: 'industry', teacher: 'industry', researcher: 'industry' }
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
  training?: number
  produced?: Resources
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
  readonly farms: FarmWork
  private shift = -1
  revision = 0
  constructor(private state: GameState, private world: World, private nav: Navigation, previous: Record<string, Walker> = {}) {
    this.farms = new FarmWork(state, world, nav)
    for (const prop of world.props.values()) {
      if (prop.kind === 'rock') this.sources.stone.push(prop)
      if (treeProp(prop.kind)) this.sources.wood.push(prop)
    }
    this.shift = shiftOf(state)
    for (const npc of state.content.npcs) {
      const routine = this.authored(npc, this.routine(npc))
      const stored = Object.hasOwn(state.residents, npc.id) ? state.residents[npc.id] : undefined
      const { x, y } = safePosition(world, state, stored ?? routine)
      const defaultSite = state.worldVersion >= 2 && (npc.id === 'mira' ? state.buildings.find(b => b.uid === 'cooperative') : npc.id === 'nora' ? state.buildings.find(b => b.uid === 'supply') : undefined)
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
    this.farms.release(id)
    person.profession = profession
    person.workplace = profession ? uid : null
    person.lastWork = timeOf(this.state)
    this.actors[id].goal = undefined
    this.update(true)
    return outcome(true, profession ? 'assigned' : 'unassigned')
  }
  assignBatch(ids: string[], profession: Profession | null, uid: string | null) {
    const selected = [...new Set(ids)]
    if (!selected.length || selected.some(id => !Object.hasOwn(this.actors, id))) return outcome(false, 'residentMissing')
    if (profession) {
      const site = jobSites(this.state, profession).find(building => building.uid === uid && building.condition > 0)
      if (!site) return outcome(false, 'workplaceInvalid')
      const existing = selected.filter(id => this.state.residents[id].workplace === uid && this.state.residents[id].profession).length
      if (vacancies(this.state, site) + existing < selected.length) return outcome(false, 'workplaceFull')
    }
    for (const id of selected) {
      const resident = this.state.residents[id]
      this.farms.release(id)
      resident.profession = profession; resident.workplace = profession ? uid : null; resident.lastWork = timeOf(this.state)
      this.actors[id].goal = undefined
    }
    this.update(true)
    return outcome(true, profession ? 'assigned' : 'unassigned')
  }
  train(ids: string[]) {
    const people = [...new Set(ids)].filter(id => Object.hasOwn(this.actors, id)).map(id => this.state.residents[id]).filter(person => (person.training ?? 0) < 3)
    if (!people.length) return { ok: false, text: msg('alpha.planEmpty') }
    const cost = people.length * 60
    const check = buildCostCheck(this.state, cost, {})
    if (!check.ok) return check
    if (!debugEnabled(this.state, 'freeBuild')) money(this.state, -cost)
    for (const person of people) person.training = (person.training ?? 0) + 1
    return { ok: true, text: msg('alpha.trained', { count: people.length }) }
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
      const schedule = state.minute + index * 7
      const routineDue = schedule % 15 === 0
      const farmDue = person.profession === 'farmer' && schedule % FARM_WORK.dispatchMinutes === 0
      if (!force && !changed && !routineDue && !farmDue) continue
      if (!force && !changed && routineDue) {
        person.hunger = Math.min(100, person.hunger + 1)
        person.fatigue = Math.min(100, Math.max(0, person.fatigue + (person.activity === 'sleep' ? -3 : person.activity === 'rest' ? -2 : person.activity === 'work' ? 2 : .5)))
        const target = state.satisfaction - person.hunger * .2 - person.fatigue * .12 + (person.profession ? 9 : 1)
        person.satisfaction = Math.min(100, Math.max(0, person.satisfaction + (target - person.satisfaction) * .06))
      }
      if (!force && person.profession !== 'farmer' && person.activity === 'waiting' && state.minute % 60 < 15 && !actor.walking) {
        this.go(actor, this.authored(npc, this.routine(npc)), 3)
        continue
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
    return entrance(building, def)
  }
  private deliver(id: string, person: Resident, actor: Walker, fallback: Point, force: boolean) {
    const state = this.state
    const depot = state.buildings.find(b => findBuilding(state, b.kind)?.art === 'warehouse' && b.condition > 0)
      ?? state.buildings.find(b => findBuilding(state, b.kind)?.art === 'market' && b.condition > 0)
    person.activity = 'deliver'
    const arrived = this.go(actor, depot ? this.sitePoint(depot) : fallback, 3)
    if (arrived && byCount(state.bag) + byCount(person.cargo) > storage(state)) {
      if (person.profession === 'farmer') this.farms.setIssue(id, 'storage')
    } else if (!force && arrived) {
      updateBag(state, person.cargo, 'transfer')
      person.cargo = {}
    }
  }
  private decide(npc: NPCDef, person: Resident, actor: Walker, index: number, force: boolean) {
    const state = this.state, minute = state.minute
    const home = this.authored(npc, npc.home)
    const work = state.buildings.find(b => b.uid === person.workplace && b.condition > 0)
    const workShift = minute >= 480 + (index % 3) * 20 && minute < 1050
    if (person.profession !== 'farmer' || !work || !workShift || minute >= 720 && minute < 780 || person.fatigue > 80 || byCount(person.cargo)) this.farms.release(npc.id)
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
      this.deliver(npc.id, person, actor, home, force)
      return
    }
    if (work && person.profession && workShift) {
      this.work(npc.id, person, actor, work, force)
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
  private work(id: string, person: Resident, actor: Walker, site: Building, force: boolean) {
    const { state, world } = this, profession = person.profession!
    const def = findBuilding(state, site.kind)!
    const elapsed = timeOf(state) - person.lastWork
    let point = this.sitePoint(site), resource: Point | undefined
    let handoff: Resident | undefined
    const zone = site.kind === 'ore-quarry' ? 'mining' : site.kind === 'timber-yard' ? 'forestry' : productionZone[profession]
    const reach = managedIndustries.has(site.kind) ? 9 : 23
    const locallyAssigned = zone === 'agriculture' ? this.farms.hasFields()
      : zone === 'forestry' || zone === 'mining' ? zoneNearby(state, zone, { x: Math.floor(point.x) - reach, y: Math.floor(point.y) - reach, width: 2 * reach + 1, height: 2 * reach + 1 })
        : !zone || zoned(state, point.x, point.y, zone)
    if (!locallyAssigned) { person.activity = 'waiting-zone'; this.go(actor, point, 3); return }
    if (!managedIndustries.has(site.kind) && (profession === 'logger' || profession === 'miner')) {
      const material = profession === 'logger' ? 'wood' : 'stone'
      const nearby = this.sources[material].filter(p => Math.abs(p.x - point.x) + Math.abs(p.y - point.y) <= 23 && zoned(state, p.x, p.y, zone) && propAt(world, state, p.x, p.y))
        .sort((a, b) => Math.hypot(a.x + .5 - actor.x, a.y + .5 - actor.y) - Math.hypot(b.x + .5 - actor.x, b.y + .5 - actor.y))
      resource = nearby.find(p => this.nav.canReach(actor, p, 1))
      if (!resource) { person.activity = 'waiting'; this.go(actor, point, 3); return }
      point = resource
    } else if (profession === 'hauler') {
      handoff = Object.values(state.residents).find(worker => worker !== person && worker.profession !== 'hauler' && byCount(worker.cargo) && Math.hypot(worker.x - point.x, worker.y - point.y) <= 14)
      if (handoff) point = handoff
    } else if (profession === 'farmer') {
      const farm = this.farms.target(id, actor)
      if (!farm) { person.activity = 'waiting'; actor.path = []; actor.step = 0; actor.goal = undefined; return }
      point = farm
    }
    const arrived = this.go(actor, point, profession === 'farmer' ? 0 : resource ? 1 : 3)
    person.activity = arrived ? 'work' : actor.path.length ? 'commute' : 'waiting'
    if (managedIndustries.has(site.kind) && (profession === 'artisan' || profession === 'logger' || profession === 'miner')) {
      actor.tool = profession === 'miner' ? 'pick' : profession === 'logger' ? 'axe' : undefined
      return
    }
    const training = person.training ?? 0
    const interval = profession === 'farmer' ? farmWorkMinutes(training, site.condition)
      : Math.ceil(Math.ceil(135 / (1 + training * .15)) / Math.max(.4, site.condition / 100))
    if (!arrived || force || elapsed < interval) return
    if (profession === 'farmer') {
      const worked = this.farms.perform(id, person, point)
      if (worked) { actor.tool = worked.tool; this.revision++ }
      if (worked?.tool === 'sickle' || worked?.wood) {
        for (const [item, amount] of Object.entries(person.cargo)) this.recordProduction(person, site, item, amount)
      }
      if (worked && !byCount(person.cargo)) {
        const next = this.farms.target(id, actor)
        if (next) this.go(actor, next)
      }
    } else if (resource && propAt(world, state, resource.x, resource.y)) {
      const deposit = propAt(world, state, resource.x, resource.y)
      const item = profession === 'logger' ? 'wood' : deposit?.mineral ?? 'stone'
      if (!state.content.items.some(entry => entry.id === item)) return
      state.depleted[key(resource.x, resource.y)] = state.day + 3
      person.cargo[item] = item === 'wood' ? 4 : 3
      if (profession === 'miner') this.nav.invalidate()
      this.revision++
      this.recordProduction(person, site, item, person.cargo[item])
      actor.tool = item === 'wood' ? 'axe' : 'pick'
    } else if (profession === 'hauler') {
      if (handoff && byCount(handoff.cargo) && Math.hypot(handoff.x - actor.x, handoff.y - actor.y) <= 2) { person.cargo = handoff.cargo; handoff.cargo = {} }
      else person.activity = 'waiting'
    } else if (profession === 'builder') {
      if (site.condition < 100 && stock(state, 'wood') > 0) { updateBag(state, { wood: -1 }); site.condition = Math.min(100, site.condition + 6) }
      else person.activity = 'waiting'
    } else if (profession === 'artisan') {
      if (byCount(def.output) && Object.entries(def.input).every(([id, count]) => stock(state, id) >= count)) {
        removeResources(state, def.input, site.uid); person.cargo = { ...def.output }
        industryDay(state, site.uid).attempts++; industryDay(state, site.uid).batches++
        for (const [id, amount] of Object.entries(person.cargo)) this.recordProduction(person, site, id, amount)
      }
      else person.activity = 'waiting'
    } else if (profession === 'merchant') money(state, Math.min(5, Math.floor(def.revenue / 20)))
    else if (profession === 'teacher') person.satisfaction = Math.min(100, person.satisfaction + 2)
    else if (profession === 'researcher') { addResearch(state, 1); actor.tool = 'hand' }
    person.lastWork = timeOf(state)
  }
  private recordProduction(person: Resident, site: Building, item: string, amount: number) {
    const totals = person.produced ??= {}
    totals[item] = Math.min(1e9, (totals[item] ?? 0) + amount)
    logFlow(this.state, item, amount, 'production', site.uid)
  }
}
