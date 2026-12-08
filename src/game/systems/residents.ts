import { managedIndustries } from '../../data/regional-content'
import { industryDay, logFlow } from './production'
import { defaultContent } from '../../data/content'
import type { Building, Direction, GameState, NPCDef, Outcome, Point, Resources, Tool } from '../../types/game'
import { msg } from '../../types/localization'
import { FarmWork } from './farmWork'
import { advanceConstruction, constructionMissing, scaffoldSlots } from './construction'
import { itemDiff, workRate, WORK_REST, WORK_RULES, WORK_SHIFT } from './workRules'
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
export const activities = ['sleep', 'wake', 'commute', 'work', 'meal', 'rest', 'shop', 'social', 'free', 'return', 'deliver', 'waiting', 'waiting-zone', 'waiting-input'] as const
type Activity = typeof activities[number]
const productionZone: Partial<Record<Profession, ZoneKind>> = { farmer: 'agriculture', logger: 'forestry', miner: 'mining', builder: 'industry', merchant: 'commerce', artisan: 'industry', teacher: 'industry', researcher: 'industry' }
const workplaces: Record<Profession, string[]> = {
  farmer: ['farm'], logger: ['warehouse', 'workshop'], miner: ['warehouse', 'workshop'], builder: ['workshop'],
  hauler: ['warehouse', 'market'], merchant: ['market'], artisan: ['workshop'], teacher: ['school'], researcher: ['school'],
}
export interface WorkProgress { target: string; points: number; stretch: number; restUntil?: number }
export interface Resident extends Point {
  labor?: WorkProgress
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
  checkpoint?: number
}

const outcome = (ok: boolean, key: string): Outcome => ({ ok, text: msg('living.' + key) })
const timeOf = (state: GameState) => 1440 * state.day + state.minute
const shiftOf = (state: GameState) => state.minute < 420 ? 0 : state.minute < 660 ? 1 : state.minute < 920 ? 2 : state.minute < 1140 ? 3 : 0

export function jobSites(state: GameState, profession: Profession) {
  return state.buildings.filter(building => {
    const def = findBuilding(state, building.kind)
    return def && (profession === 'builder' ? def.art !== 'road' : !building.construction && def.jobs > 0 && workplaces[profession].includes(def.art))
  })
}
export function vacancies(state: GameState, building: Building, except?: string, role?: Profession) {
  const assigned = Object.entries(state.residents).filter(([id, person]) => id !== except && person.workplace === building.uid
    && person.profession && (person.profession === 'builder') === (role === 'builder')).length
  const def = findBuilding(state, building.kind)
  const slots = def ? role === 'builder' ? scaffoldSlots(def) : def.jobs * building.level : 0
  return Math.max(0, slots - assigned)
}

export class ResidentLife {
  readonly actors: Record<string, Walker> = {}
  private sources: { wood: Point[]; stone: Point[] } = { wood: [], stone: [] }
  readonly farms: FarmWork
  private shift = -1
  private claims = new Map<string, Point>()
  private targets = new Map<string, string>()
  private deliveries = new Map<string, string>()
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
      if (!site || site.condition <= 0 && !site.construction) return outcome(false, 'workplaceInvalid')
      if (!vacancies(this.state, site, id, profession)) return outcome(false, 'workplaceFull')
    }
    if (person.profession === profession && person.workplace === (profession ? uid : null)) return outcome(true, profession ? 'assigned' : 'unassigned')
    this.resetAssignment(id)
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
      const site = jobSites(this.state, profession).find(building => building.uid === uid && (building.condition > 0 || building.construction))
      if (!site) return outcome(false, 'workplaceInvalid')
      const existing = selected.filter(id => this.state.residents[id].workplace === uid && !!this.state.residents[id].profession && (profession === 'builder') === (this.state.residents[id].profession === 'builder')).length
      if (vacancies(this.state, site, undefined, profession) + existing < selected.length) return outcome(false, 'workplaceFull')
    }
    for (const id of selected) {
      const resident = this.state.residents[id]
      if (resident.profession === profession && resident.workplace === (profession ? uid : null)) continue
      this.resetAssignment(id)
      resident.profession = profession; resident.workplace = profession ? uid : null; resident.lastWork = timeOf(this.state)
      this.actors[id].goal = undefined
    }
    this.update(true)
    return outcome(true, profession ? 'assigned' : 'unassigned')
  }
  private release(id: string) {
    this.farms.release(id)
    const reserved = this.targets.get(id)
    if (reserved) this.claims.delete(reserved)
    this.targets.delete(id)
  }
  private resetAssignment(id: string) {
    this.release(id)
    this.deliveries.delete(id)
    delete this.state.residents[id].labor
    this.actors[id].checkpoint = undefined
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
      if (!actor.path.length) actor.goal = undefined
      const person = this.state.residents[id]
      if (person.workplace && !this.state.buildings.some(b => b.uid === person.workplace)) { this.resetAssignment(id); person.workplace = null; person.profession = null }
      if (!canStand(this.world, this.state, actor.x, actor.y)) {
        const point = safePosition(this.world, this.state, actor)
        actor.goal = undefined; actor.path = []; actor.step = 0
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
      const routineDue = schedule % WORK_SHIFT.needs === 0
      const jobDue = person.profession && schedule % WORK_SHIFT.dispatch === 0
      if (!force && !changed && !routineDue && !jobDue) continue
      const now = timeOf(state)
      const elapsed = force ? 0 : Math.max(0, Math.min(WORK_SHIFT.dispatch, now - (actor.checkpoint ?? now)))
      actor.checkpoint = now
      if (!force && !changed && routineDue) {
        person.hunger = Math.min(100, person.hunger + 1)
        person.fatigue = Math.min(100, Math.max(0, person.fatigue + (person.activity === 'sleep' ? -3 : person.activity === 'rest' ? -9 : person.activity === 'meal' ? -4 : person.activity === 'work' ? 2 : .5)))
        const target = state.satisfaction - person.hunger * .2 - person.fatigue * .12 + (person.profession ? 9 : 1)
        person.satisfaction = Math.min(100, Math.max(0, person.satisfaction + (target - person.satisfaction) * .06))
      }
      this.decide(npc, person, actor, index, force, elapsed)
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
  private stay(actor: Walker) {
    actor.goal = undefined; actor.path = []; actor.step = 0; actor.walking = false
  }
  private nearTarget(actor: Walker, target: Point, tiles: number) {
    return Math.abs(Math.floor(actor.x) - Math.floor(target.x)) + Math.abs(Math.floor(actor.y) - Math.floor(target.y)) <= tiles
  }
  private deliver(id: string, person: Resident, actor: Walker, fallback: Point, force: boolean) {
    const state = this.state
    const eligible = (b: Building) => b.condition > 0 && !managedIndustries.has(b.kind) && ['warehouse', 'market'].includes(findBuilding(state, b.kind)?.art ?? '')
    const savedDepot = this.deliveries.get(id)
    const depot = state.buildings.find(b => b.uid === savedDepot && eligible(b) && this.nav.canReach(actor, this.sitePoint(b), 3))
      ?? state.buildings.filter(eligible)
        .sort((a, b) => Math.abs(a.x - actor.x) + Math.abs(a.y - actor.y) - Math.abs(b.x - actor.x) - Math.abs(b.y - actor.y))
        .find(b => this.nav.canReach(actor, this.sitePoint(b), 3))
    this.deliveries.set(id, depot?.uid ?? '')
    person.activity = 'deliver'
    const target = depot ? this.sitePoint(depot) : fallback
    const arrived = this.go(actor, target, 3)
    const room = storage(state) - byCount(state.bag)
    if (arrived && room <= 0) {
      if (person.profession === 'farmer') this.farms.setIssue(id, 'storage')
    } else if (!force && arrived) {
      let free = room
      const cargo: Resources = {}
      for (const [item, amount] of Object.entries(person.cargo)) {
        const moved = Math.max(0, Math.min(amount, free, 1e9 - (state.bag[item] ?? 0)))
        if (moved) { cargo[item] = moved; free -= moved }
        if (moved === amount) delete person.cargo[item]
        else person.cargo[item] -= moved
      }
      if (byCount(cargo)) { updateBag(state, cargo, 'transfer'); this.revision++ }
      if (!byCount(person.cargo)) this.deliveries.delete(id)
    }
  }
  private decide(npc: NPCDef, person: Resident, actor: Walker, index: number, force: boolean, elapsed: number) {
    const state = this.state, minute = state.minute, id = npc.id, now = timeOf(state)
    const home = this.authored(npc, npc.home)
    const work = state.buildings.find(b => b.uid === person.workplace && (b.condition > 0 || b.construction && person.profession === 'builder'))
    const shift = minute >= WORK_SHIFT.start + (index % 3) * 20 && minute < WORK_SHIFT.end
    actor.tool = undefined
    if (minute < 360 || minute >= 1260) {
      this.release(id)
      if (person.labor) { person.labor.stretch = 0; delete person.labor.restUntil }
      person.activity = this.go(actor, home, 3) ? 'sleep' : 'return'
      return
    }
    if (minute < 420) {
      person.activity = 'wake'
      this.go(actor, home, 3)
      return
    }
    if (minute >= WORK_SHIFT.mealStart && minute < WORK_SHIFT.mealEnd) {
      this.release(id)
      person.activity = 'meal'
      if (work && shift) this.stay(actor)
      else this.go(actor, this.authored(npc, this.routine(npc)), 3)
      if (!force && person.lastMeal !== state.day) {
        if (stock(state, 'food') >= Math.max(1, Math.ceil(state.population / 3))) person.hunger = Math.max(0, person.hunger - 62)
        person.lastMeal = state.day
      }
      return
    }
    if (minute >= 1140) {
      this.release(id)
      person.activity = this.go(actor, home, 3) ? 'rest' : 'return'
      return
    }
    if (work && person.profession && shift) {
      const rule = WORK_RULES[person.profession]
      const labor = person.labor ??= { target: '', points: 0, stretch: 0 }
      if (labor.restUntil && now >= labor.restUntil && person.fatigue <= WORK_REST.recoverTo) {
        delete labor.restUntil; labor.stretch = 0
      }
      if (labor.restUntil || person.fatigue >= WORK_REST.fatigue || labor.stretch >= rule.stretch) {
        labor.restUntil ??= now + WORK_REST.minutes
        this.release(id); this.stay(actor); person.activity = 'rest'
        return
      }
      if (byCount(person.cargo) && (this.deliveries.has(id) || byCount(person.cargo) >= rule.cargo || person.profession === 'hauler')) {
        this.release(id); this.deliver(id, person, actor, home, force)
        return
      }
      this.work(id, person, actor, work, force, elapsed)
      return
    }
    this.release(id)
    if (byCount(person.cargo)) { this.deliver(id, person, actor, home, force); return }
    if (minute >= WORK_SHIFT.end) {
      const market = state.buildings.find(b => !b.construction && findBuilding(state, b.kind)?.art === 'market')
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
  private reserve<T extends Point>(id: string, pool: T[], actor: Walker, targetId: (point: T) => string, approach: number, valid: (point: T) => boolean) {
    const previous = this.targets.get(id)
    const current = previous ? this.claims.get(previous) as T | undefined : undefined
    if (current && valid(current) && this.nav.canReach(actor, current, approach)) return current
    if (previous) { this.claims.delete(previous); this.targets.delete(id) }
    let best: T | undefined, distance = Infinity
    for (const point of pool) {
      const score = Math.abs(point.x + .5 - actor.x) + Math.abs(point.y + .5 - actor.y)
      if (score >= distance || this.claims.has(targetId(point)) || !valid(point) || !this.nav.canReach(actor, point, approach)) continue
      best = point; distance = score
    }
    if (best) {
      const target = targetId(best)
      this.claims.set(target, best); this.targets.set(id, target)
    }
    return best
  }
  private idle(person: Resident, actor: Walker, state: 'waiting' | 'waiting-zone' | 'waiting-input') {
    person.activity = state
    this.stay(actor)
  }
  private work(id: string, person: Resident, actor: Walker, site: Building, force: boolean, elapsed: number) {
    const { state, world } = this, profession = person.profession!
    const def = findBuilding(state, site.kind)!
    const location = this.sitePoint(site)
    let point = location, resource: Point | undefined, handoff: Resident | undefined, approach = 3
    const managed = managedIndustries.has(site.kind) && (profession === 'artisan' || profession === 'logger' || profession === 'miner')
    const zone = site.kind === 'ore-quarry' ? 'mining' : site.kind === 'timber-yard' ? 'forestry' : productionZone[profession]
    const reach = managed ? 9 : 23
    const locallyAssigned = profession === 'builder' || (zone === 'agriculture' ? this.farms.hasFields()
      : zone === 'forestry' || zone === 'mining' ? zoneNearby(state, zone, { x: Math.floor(location.x) - reach, y: Math.floor(location.y) - reach, width: 2 * reach + 1, height: 2 * reach + 1 })
        : !zone || zoned(state, location.x, location.y, zone))
    if (!locallyAssigned) { this.release(id); this.idle(person, actor, 'waiting-zone'); return }
    if (!managed && (profession === 'logger' || profession === 'miner')) {
      const pool = this.sources[profession === 'logger' ? 'wood' : 'stone']
      resource = this.reserve(id, pool, actor, p => 'node:' + key(p.x, p.y), 1,
        p => Math.abs(p.x - location.x) + Math.abs(p.y - location.y) <= reach && zoned(state, p.x, p.y, zone) && !!propAt(world, state, p.x, p.y))
      if (resource) { point = resource; approach = 1 }
    } else if (profession === 'hauler') {
      const ids = new Map(Object.entries(state.residents).map(([id, worker]) => [worker, id]))
      const workers = [...ids.keys()]
      handoff = this.reserve(id, workers, actor, p => 'cargo:' + ids.get(p), 0,
        p => p !== person && p.profession !== 'hauler' && byCount(p.cargo) > 0 && Math.hypot(p.x - location.x, p.y - location.y) <= 14)
      if (handoff) { point = handoff; approach = 0 }
    } else if (profession === 'farmer') {
      const next = this.farms.target(id, actor)
      if (next) { point = next; approach = 0 }
      else {
        if (byCount(person.cargo)) this.deliver(id, person, actor, location, force)
        else this.idle(person, actor, 'waiting')
        return
      }
    }
    if (!managed && (profession === 'logger' || profession === 'miner') && !resource || profession === 'hauler' && !handoff) {
      if (byCount(person.cargo)) this.deliver(id, person, actor, location, force)
      else this.idle(person, actor, 'waiting')
      return
    }
    if (profession === 'builder' && !site.construction && site.condition >= 100 || profession === 'merchant' && !def.revenue || profession === 'teacher' && person.satisfaction >= 100 || !managed && profession === 'artisan' && !byCount(def.output)) {
      if (byCount(person.cargo)) this.deliver(id, person, actor, location, force)
      else this.idle(person, actor, 'waiting')
      return
    }
    const locationKey = site.uid + ':' + profession + ':' + (handoff ? this.targets.get(id) : key(point.x, point.y))
    const task = profession === 'farmer' ? locationKey + ':' + this.farms.operation(id) : locationKey
    const labor = person.labor!
    if (profession === 'farmer' && labor.target === locationKey) labor.target = task
    const wasWorking = labor.target === task && person.activity === 'work'
    if (labor.target !== task) { labor.target = task; labor.points = 0 }
    const arrived = handoff && this.nearTarget(actor, handoff, 1) || this.go(actor, point, approach)
    if (handoff && arrived) this.stay(actor)
    person.activity = arrived ? 'work' : actor.path.length ? 'commute' : 'waiting'
    if (!arrived || force) return
    if (managed) {
      if (wasWorking) labor.stretch += elapsed
      actor.tool = profession === 'miner' ? 'pick' : profession === 'logger' ? 'axe' : undefined
      return
    }
    const missing = profession === 'builder' ? site.construction ? Object.keys(constructionMissing(state, site.construction)).length : stock(state, 'wood') < 1
      : profession === 'artisan' && Object.entries(def.input).some(([item, quantity]) => stock(state, item) < quantity)
    if (missing) {
      person.activity = 'waiting-input'
      if (byCount(person.cargo)) this.deliver(id, person, actor, location, force)
      return
    }
    if (resource) actor.tool = profession === 'logger' ? 'axe' : 'pick'
    if (!wasWorking || !elapsed) return
    const contribution = Math.round(100 * workRate(person.training ?? 0, site.construction ? 100 : site.condition)) * elapsed
    if (profession === 'builder' && site.construction) {
      const status = advanceConstruction(state, site, contribution)
      if (status === 'materials') person.activity = 'waiting-input'
      else labor.stretch += elapsed
      this.revision++
      return
    }
    labor.stretch += elapsed
    const required = WORK_RULES[profession].minutes * 100
    labor.points += contribution
    if (labor.points < required) return
    labor.points -= required
    if (profession === 'farmer') {
      const before = { ...person.cargo }
      const worked = this.farms.perform(id, person, point)
      if (worked) { actor.tool = worked.tool; this.revision++ }
      for (const [item, amount] of itemDiff(person.cargo, before)) this.recordProduction(person, site, item, amount)
      if (worked && byCount(person.cargo) < WORK_RULES.farmer.cargo) {
        const next = this.farms.target(id, actor)
        if (next) { this.go(actor, next); person.activity = 'commute' }
      }
    } else if (resource) {
      const item = profession === 'logger' ? 'wood' : propAt(world, state, resource.x, resource.y)?.mineral ?? 'stone'
      if (!state.content.items.some(entry => entry.id === item)) return
      const amount = item === 'wood' ? 4 : 3
      state.depleted[key(resource.x, resource.y)] = state.day + 3
      person.cargo[item] = (person.cargo[item] ?? 0) + amount
      this.release(id)
      if (profession === 'miner') this.nav.invalidate()
      this.revision++
      this.recordProduction(person, site, item, amount)
      actor.tool = item === 'wood' ? 'axe' : 'pick'
    } else if (handoff) {
      person.cargo = { ...handoff.cargo }; handoff.cargo = {}; this.release(id)
      this.revision++
    } else if (profession === 'builder') {
      updateBag(state, { wood: -1 }); site.condition = Math.min(100, site.condition + 6)
      this.revision++
    } else if (profession === 'artisan') {
      removeResources(state, def.input, site.uid)
      industryDay(state, site.uid).attempts++; industryDay(state, site.uid).batches++
      for (const [item, amount] of Object.entries(def.output)) {
        person.cargo[item] = (person.cargo[item] ?? 0) + amount
        this.recordProduction(person, site, item, amount)
      }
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
