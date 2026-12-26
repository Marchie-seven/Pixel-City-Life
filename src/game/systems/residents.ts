import {capacity,operation,recipeOrder} from './operations'
import {offer,candidate,assess} from './staffing'
import {fishCatch,landing} from './fishing'
import { tagStock, hasRations } from './supply'
import { livingRate, type Living } from './consumption'
import { needsCare,tend } from './animals'

import { hiringPlan,rate,claimKey } from './payroll'
import { WAGE_MINUTES } from './career'
import { managedIndustries } from '../../data/regional-content'
import { industryDay, logFlow } from './production'
import { defaultContent } from '../../data/content'
import type { Building, Direction, GameState, NPCDef, Outcome, Point, Resources, Tool } from '../../types/game'
import { msg } from '../../types/localization'
import { FarmWork } from './farmWork'
import { banks } from './bridges'
import { advanceConstruction, constructionMissing, scaffoldSlots, workshopStock } from './construction'
import { itemDiff, workRate, WORK_REST, WORK_RULES, WORK_SHIFT } from './workRules'
import { entrance } from '../footprint'
import { zoned, zoneNearby } from './zones'
import { villagePoint } from '../generation'
import type { Navigation } from '../pathfinding'
import { MAP_SIZE, canStand, getTile, hash, key, propAt, roadType, safePosition, START, treeProp, type World } from '../world'
import { eligibleDistrict, inWorkDistrict, occupationDistrict, rawWorksite, workRadius } from './worksites'
import { creditLabor, post, reserve, newAccount, type PersonalAccount } from './residentEconomy'
import type { CareerHistory } from './career'
import { isNewcomer } from './population'
import { addResearch } from './research'
import { debugEnabled, stock } from './debugRules'
import { buildCostCheck, byCount, findBuilding, money, removeResources, storage, updateBag } from './economy'

export const professions = ['farmer', 'logger', 'miner', 'builder', 'road-worker', 'hauler', 'merchant', 'artisan', 'teacher', 'researcher', 'herder', 'fisher', 'doctor'] as const
export type Profession = typeof professions[number]
export const activities = ['sleep', 'wake', 'commute', 'work', 'meal', 'rest', 'shop', 'social', 'free', 'return', 'deliver', 'waiting', 'waiting-zone', 'waiting-input'] as const
type Activity = typeof activities[number]
const workplaces: Record<Profession, string[]> = {
  doctor: ['clinic'], fisher: ['farm'], herder: ['farm'], farmer: ['farm'], logger: ['warehouse', 'workshop'], miner: ['warehouse', 'workshop'], builder: ['workshop'], 'road-worker': [],
  hauler: ['warehouse', 'market'], merchant: ['market'], artisan: ['workshop'], teacher: ['school'], researcher: ['school'],
}
export interface WorkProgress { target: string; points: number; stretch: number; managedMinutes?: number; restUntil?: number }
import {jurisdiction,type Posting} from './districtLabor'
export interface Resident extends Point {
  origin?:string
  posting?:Posting
  visit?:Point & {until:number;back?:string;line?:number}
  householdSize?: number
  journey?:{line:number;from:string;aboard:boolean;leisure?:boolean;returning?:boolean;since?:number}
  traveledDay?:number
  seasonalFarm?:string
  goodsSource?:string
  catchSource?:string
  cast?:Point
  life?: Living; shopping?:number
  idleDays?:number
  previousJobs?:{day:number;role:Profession}[]
  paidShift?:number
  account?: PersonalAccount
  career?: CareerHistory
  manualJob?: boolean
  workExperience?: number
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
  cell?:number
  road?:ReturnType<typeof roadType>
  checked?:number
  revision?:number
  direction: Direction; walking: boolean; path: Point[]; step: number; schedule: number
  npc: NPCDef
  sector: number
  topology?: number
  goal?: string
  tool?: Tool
  checkpoint?: number
}

const outcome = (ok: boolean, key: string): Outcome => ({ ok, text: msg('living.' + key) })
const timeOf = (state: GameState) => 1440 * state.day + state.minute
const shiftOf = (state: GameState) => state.minute < 420 ? 0 : state.minute < 660 ? 1 : state.minute < 920 ? 2 : state.minute < 1140 ? 3 : 0

export const constructionRole = (role?: Profession | null) => role === 'builder' || role === 'road-worker'

export function jobSites(state: GameState, profession: Profession) {
  return state.buildings.filter(building => {
    const def = findBuilding(state, building.kind)
    const exclusive: Partial<Record<string, Profession>> = { 'town-depot': 'hauler', 'compact-town-depot':'hauler','compact-town-v2-town-depot':'hauler', 'builders-guild': 'builder', 'ore-quarry': 'miner', 'timber-yard': 'logger', roadworks: 'road-worker' }
    if (profession === 'builder' && building.construction && def && def.art !== 'road') return true
    if(profession==='doctor')return !building.construction && building.kind.endsWith('town-infirmary') && !!def?.jobs
    const config=operation(def)
    if(config&&profession!=='builder')return !building.construction&&profession===config.role
    if(profession==='fisher'||profession==='herder')return false
    if (!def || exclusive[building.kind] && exclusive[building.kind] !== profession) return false
    if (profession === 'road-worker') return building.kind === 'roadworks' && !building.construction || def.art === 'road' && !!building.construction
    return (profession === 'builder' ? def.art !== 'road' : !building.construction && def.jobs > 0 && workplaces[profession].includes(def.art))
  })
}
export function workSlots(state: GameState, building: Building, role?: Profession) {
  const def = findBuilding(state, building.kind)
  if(def&&!constructionRole(role))return capacity(def,building.level)
  return def ? constructionRole(role) && !['builders-guild', 'roadworks'].includes(building.kind) ? scaffoldSlots(def) : def.jobs * building.level : 0
}
export function vacancies(state: GameState, building: Building, except?: string, role?: Profession) {
  const assigned = Object.entries(state.residents).filter(([id, person]) => id !== except && person.workplace === building.uid
    && person.profession && constructionRole(person.profession) === constructionRole(role)).length
  return Math.max(0, workSlots(state, building, role) - assigned)
}

export class ResidentLife {
  readonly actors: Record<string, Walker> = {}
  private roster?: NPCDef[]
  private scheduleBuckets: number[][] = []
  private walking = new Set<Walker>()
  private readonly sectorColumns:number
  private sectors = new Map<number, Set<NPCDef>>()
  private buildings = new Map<string, Building>()
  private workIndex?: Building[]
  private buildingCount = -1
  private routeBudget = Infinity
  private resourceBins = new Map<string, Point[]>()
  readonly gatheringIssues = new Map<string, 'unavailable' | 'unreachable'>()
  private homes?: GameState['homes']
  private homesById = new Map<string, Building>()
  readonly farms: FarmWork
  private shift = -1
  private guildCrews = new Map<string, string>()
  private claims = new Map<string, Point>()
  private targets = new Map<string, string>()
  private consignments = new WeakMap<Resident, object>()
  private deliveries = new Map<string, string>()
  revision = 0
  constructor(readonly state: GameState, readonly world: World, readonly nav: Navigation) {
    this.sectorColumns=Math.ceil((world.size??MAP_SIZE)/8)
    this.farms = new FarmWork(state, world, nav)
    for (const prop of world.props.values()) {
      const item = prop.kind === 'rock' ? 'stone' : treeProp(prop.kind) ? 'wood' : undefined
      if (!item) continue
      const sector = item + ':' + key(prop.x >> 3, prop.y >> 3)
      const points = this.resourceBins.get(sector) ?? []
      points.push(prop); this.resourceBins.set(sector, points)
    }
    this.shift = shiftOf(state)
    this.syncRoster()
  }
  syncRoster() {
    const { state, world } = this
    if (this.roster === state.content.npcs && this.homes === state.homes) return
    if (this.roster !== state.content.npcs) {
      const ids = new Set(state.content.npcs.map(npc => npc.id))
      for (const id of Object.keys(this.actors)) if (!ids.has(id)) {
        this.release(id)
        this.deliveries.delete(id)
        this.guildCrews.delete(id)
        this.gatheringIssues.delete(id)
        const actor = this.actors[id]
        this.walking.delete(actor)
        this.sectors.get(actor.sector)?.delete(actor.npc)
        delete this.actors[id]
      }
    }
    const previousHomes = this.homes
    if (this.roster !== state.content.npcs) {
      this.scheduleBuckets = Array.from({ length: WORK_SHIFT.needs }, () => [])
      state.content.npcs.forEach((_, index) => this.scheduleBuckets[(index * 7) % WORK_SHIFT.needs].push(index))
    }
    this.roster = state.content.npcs
    this.homes = state.homes
    const addresses = new Set(Object.values(state.homes))
    this.homesById = new Map(state.buildings.filter(building => addresses.has(building.uid)).map(building => [building.uid, building]))
    const occupied = new Set(Object.values(this.actors).map(actor => key(Math.floor(actor.x), Math.floor(actor.y))))
    // Spread the founding population over the built streets exactly once.
    const foundingRoads:Point[]=[]
    if(state.village && !Object.keys(state.residents).length){
      const seen=new Set<string>()
      for(const b of state.buildings){
        if(findBuilding(state,b.kind)?.art!=='road')continue
        for(const [x,y] of [[b.x,b.y],[b.x+1,b.y],[b.x,b.y-1],[b.x,b.y+1]]){
          const id=key(x,y)
          if(seen.has(id)||state.plots[id]||!canStand(world,state,x+.5,y+.5))continue
          seen.add(id)
          foundingRoads.push({x,y})
        }
      }
    }
    const households=new Map(Object.values(state.realm?.households??{}).flatMap(ids=>ids.map(id=>[id,ids.length] as const)))
    for (const npc of this.roster) {
      const existing = this.actors[npc.id]
      if (existing) {
        if (previousHomes?.[npc.id] !== state.homes[npc.id]) existing.goal = undefined
        continue
      }
      const stored = Object.hasOwn(state.residents, npc.id) ? state.residents[npc.id] : undefined
      const { x, y } = stored ? stored.journey?.aboard ? stored : safePosition(world, state, stored)
        : isNewcomer(npc.id) ? this.arrival(npc.id, occupied, foundingRoads) : safePosition(world, state, this.authored(npc, this.routine(npc)))
      const defaultSite = state.worldVersion >= 2 && (npc.id === 'mira' ? state.buildings.find(b => b.uid === 'cooperative') : npc.id === 'nora' ? state.buildings.find(b => b.uid === 'supply') : undefined)
      const newcomer = isNewcomer(npc.id), variation = newcomer ? hash(npc.id) : 0
      const person: Resident = stored ?? { x, y, direction: 'down', profession: defaultSite ? (npc.id === 'mira' ? 'farmer' : 'merchant') : null, workplace: defaultSite ? defaultSite.uid : null,
        activity: 'free', hunger: 18 + variation % 16, fatigue: 14 + (variation >>> 8) % 12,
        satisfaction: Math.max(0, Math.min(100, state.satisfaction + (newcomer ? (variation >>> 16) % 13 - 6 : 0))),
        cargo: {}, lastMeal: 0, lastShop: 0, lastWork: timeOf(state), ...(isNewcomer(npc.id) ? { training: 0 } : {}) }
      if (!stored && state.worldVersion >= 2 && !newcomer) {
        const station = npc.id === 'theo' || npc.id === 'oren' ? 'village-guild' : npc.id === 'finn' ? 'village-roads' : undefined
        if (station && state.buildings.some(site => site.uid === station)) {
          person.profession = station === 'village-roads' ? 'road-worker' : 'builder'
          person.workplace = station
        }
      }
      occupied.add(key(Math.floor(x), Math.floor(y)))
      if(state.realm&&!stored&&newcomer)person.origin=state.realm.office
      if(households.has(npc.id))person.householdSize=households.get(npc.id)
      person.account ??= newAccount()
      person.x = x; person.y = y
      state.residents[npc.id] = person
      this.actors[npc.id] = { npc, sector: -1, x, y, direction: person.direction, walking: false, path: [], step: 0, schedule: shiftOf(state) }
      this.indexActor(this.actors[npc.id])
    }
    this.update(true)
  }
  private arrival(id: string, occupied: Set<string>, streets:Point[]) {
    if(streets.length){
      const index=hash(id)%streets.length
      const road=streets[index]
      streets[index]=streets[streets.length-1];streets.pop()
      return {x:road.x+.35+hash(id+'x')%30/100,y:road.y+.35+hash(id+'y')%30/100}
    }
    const { state, world } = this
    const office=state.realm?.places.find(p=>p.id===state.realm?.office && p.id!=='home')
    if(office)return safePosition(world,state,{x:office.x-19.5+hash(id)%8,y:office.y+.5})
    const center = safePosition(world, state, villagePoint(state.seed, state.worldVersion, START))
    const roads = [49, 71, 50, 72, 51, 70, 52, 73]
    const start = hash(id) % roads.length
    let fallback: Point | undefined
    for (let i = 0; i < roads.length; i++) {
      const cell = villagePoint(state.seed, state.worldVersion, { x: roads[(start + i) % roads.length], y: 62 })
      const point = { x: cell.x + .5, y: cell.y + .5 }
      if (['road', 'bridge'].includes(getTile(world, cell.x, cell.y)) && canStand(world, state, point.x, point.y)
        && this.nav.canReach(center, point)) {
        if (!occupied.has(key(cell.x, cell.y))) return point
        fallback ??= point
      }
    }
    return fallback ?? center
  }
  home(id: string) {
    const post=this.state.residents[id]?.posting
    const uid = post&&post.status!=='returning'?post.bed:this.state.homes[id]
    const building = uid && (this.homesById.get(uid)??this.buildings.get(uid))
    if (building) return this.sitePoint(building)
  }
  inspect(site:Building,role:Profession,ids:string[]){
    const s=this.state,selected=new Set(ids)
    const job=offer(s,this,site,role,workSlots(s,site,role))
    const occupied=Object.entries(s.residents).filter(([id,p])=>!selected.has(id)&&p.workplace===site.uid&&p.profession&&constructionRole(p.profession)===constructionRole(role)).length
    const budget=hiringPlan(s,selected)
    const result=assess(job,occupied,budget,true)
    let cash=result.cash
    let reason=result.reason
    for(const id of ids){
      const p=s.residents[id]
      if(!p)continue
      reason??=candidate(this,job,p,cash)
      cash-=rate(p,role)
    }
    if(ids.length>(result.standby?job.capacity:job.slots)-occupied)reason??='full'
    return {...result,reason}
  }
  assign(id: string, profession: Profession | null, uid: string | null) {
    const person = Object.hasOwn(this.state.residents, id) && this.state.residents[id]
    if (!person || !this.actors[id]) return outcome(false, 'residentMissing')
    if (profession && (!professions.includes(profession) || !uid)) return outcome(false, 'workplaceInvalid')
    if (profession) {
      const site = jobSites(this.state, profession).find(entry => entry.uid === uid)
      if (!site || site.condition <= 0 && !site.construction) return outcome(false, 'workplaceInvalid')
      if(person.profession!==profession||person.workplace!==uid){
        const {reason}=this.inspect(site,profession,[id])
        if(reason)return {ok:false,text:msg(reason==='budget'?'living.budget':'v042.reason.'+reason)}
      }
    }
    delete person.seasonalFarm
    person.manualJob = true
    person.career = { reviewed: this.state.day, changed: this.state.day, reason: 'manual' }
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
      const {reason}=this.inspect(site,profession,selected)
      if(reason)return {ok:false,text:msg(reason==='budget'?'living.budget':'v042.reason.'+reason)}
    }
    for (const id of selected) {
      const resident = this.state.residents[id]
      delete resident.seasonalFarm
      resident.manualJob = true
      resident.career = { reviewed: this.state.day, changed: this.state.day, reason: 'manual' }
      if (resident.profession === profession && resident.workplace === (profession ? uid : null)) continue
      this.resetAssignment(id)
      resident.profession = profession; resident.workplace = profession ? uid : null; resident.lastWork = timeOf(this.state)
      this.actors[id].goal = undefined
    }
    this.update(true)
    return outcome(true, profession ? 'assigned' : 'unassigned')
  }
  automaticAssign(id: string, profession: Profession | null, uid: string | null) {
    const person = this.state.residents[id]
    if (person.manualJob) return
    this.resetAssignment(id)
    person.profession = profession; person.workplace = uid
    this.actors[id].goal = undefined
  }
  private release(id: string) {
    this.farms.release(id)
    const reserved = this.targets.get(id)
    if (reserved) this.claims.delete(reserved)
    this.targets.delete(id)
  }
  private resetAssignment(id: string) {
    const p=this.state.residents[id]
    if(p.profession){
      p.previousJobs=[...(p.previousJobs??[]),{day:this.state.day,role:p.profession}].slice(-6)
    }
    p.idleDays=0
    this.release(id)
    this.deliveries.delete(id)
    this.guildCrews.delete(id)
    delete this.state.residents[id].paidShift
    delete this.state.residents[id].labor
    this.actors[id].checkpoint = undefined
  }
  train(ids: string[]) {
    const people = [...new Set(ids)].filter(id => Object.hasOwn(this.actors, id)).map(id => this.state.residents[id]).filter(person => (person.training ?? 0) < 3)
    if (!people.length) return { ok: false, text: msg('alpha.planEmpty') }
    const kits = Math.min(people.length, this.state.bag['tool-kit'] ?? 0)
    const cost = (people.length - kits) * 60
    const check = buildCostCheck(this.state, cost, {})
    if (!check.ok) return check
    if (!debugEnabled(this.state, 'freeBuild')) { money(this.state, -cost); removeResources(this.state, { 'tool-kit': kits }) }
    for (const person of people) person.training = (person.training ?? 0) + 1
    return { ok: true, text: msg('alpha.trained', { count: people.length }) }
  }
  refreshDistricts() {
    for (const [id, person] of Object.entries(this.state.residents)) {
      if (!person.profession || constructionRole(person.profession)) continue
      this.release(id)
      this.gatheringIssues.delete(id)
      this.stay(this.actors[id])
    }
    this.update(true)
  }
  private indexActor(actor: Walker) {
    const sector = (Math.floor(actor.x) >> 3) + this.sectorColumns * (Math.floor(actor.y) >> 3)
    if (sector === actor.sector) return
    this.sectors.get(actor.sector)?.delete(actor.npc)
    const members = this.sectors.get(sector) ?? new Set<NPCDef>()
    members.add(actor.npc)
    this.sectors.set(sector, members)
    actor.sector = sector
  }
  *nearby(left: number, top: number, right: number, bottom: number) {
    for (let row = Math.max(0, Math.floor(top / 8)); row <= Math.min(this.sectorColumns-1, Math.floor(bottom / 8)); row++) {
      for (let col = Math.max(0, Math.floor(left / 8)); col <= Math.min(this.sectorColumns-1, Math.floor(right / 8)); col++) {
        yield* this.sectors.get(col + this.sectorColumns * row) ?? []
      }
    }
  }
  private markets=new Map<string,Building>()
  private indexWorkplaces() {
    if (this.workIndex === this.state.buildings && this.buildingCount === this.state.buildings.length) return
    this.workIndex = this.state.buildings
    this.buildingCount = this.state.buildings.length
    this.buildings.clear()
    this.markets.clear()
    for (const building of this.state.buildings){
      this.buildings.set(building.uid,building)
      if(!building.construction&&findBuilding(this.state,building.kind)?.art==='market'){
        const place=jurisdiction(this.state,building)
        if(!this.markets.has(place))this.markets.set(place,building)
        if(!this.markets.has(''))this.markets.set('',building)
      }
    }
  }
  crewSize(site: Building) {
    return Object.values(this.state.residents).filter(person => person.workplace === site.uid && constructionRole(person.profession)).length
      + [...this.guildCrews.values()].filter(uid => uid === site.uid).length
  }
  rebuild() {
    this.workIndex = undefined
    this.indexWorkplaces()
    for (const [id, actor] of Object.entries(this.actors)) {
      if (!actor.path.length) actor.goal = undefined
      const person = this.state.residents[id]
      if (person.workplace && !this.buildings.has(person.workplace)) { this.resetAssignment(id); person.workplace = null; person.profession = null }
      if (!person.journey?.aboard && !canStand(this.world, this.state, actor.x, actor.y)) {
        const point = safePosition(this.world, this.state, actor)
        this.stay(actor)
        Object.assign(actor, point); Object.assign(this.state.residents[id], point)
      }
      this.indexActor(actor)
    }
    this.update(true)
  }
  ride(id:string,pos:Point){
    const actor=this.actors[id]
    if(!actor)return
    this.stay(actor)
    Object.assign(actor,pos);Object.assign(this.state.residents[id],pos)
    this.indexActor(actor)
  }
  update(force = false) {
    const state = this.state, next = shiftOf(state), changed = this.shift !== next
    this.shift = next
    this.indexWorkplaces()
    const large = state.population >= 50
    this.routeBudget = large ? (force ? 8 : 6) : Infinity
    const phase = (WORK_SHIFT.needs - state.minute % WORK_SHIFT.needs) % WORK_SHIFT.needs
    const indices = large && !force ? [0, 5, 10].flatMap(offset => this.scheduleBuckets[(phase + offset) % WORK_SHIFT.needs]) : state.content.npcs.keys()
    for (const index of indices) {
      const npc = state.content.npcs[index], person = state.residents[npc.id], actor = this.actors[npc.id]
      actor.schedule = next
      const schedule = state.minute + index * 7
      const routineDue = schedule % WORK_SHIFT.needs === 0
      const jobDue = person.profession && schedule % WORK_SHIFT.dispatch === 0
      if (!force && (!changed || large) && !routineDue && !jobDue) continue
      const now = timeOf(state)
      const elapsed = force ? 0 : Math.max(0, Math.min(WORK_SHIFT.dispatch, now - (actor.checkpoint ?? now)))
      actor.checkpoint = now
      if (!force && !changed && routineDue) {
        person.hunger = Math.min(100, person.hunger + 1)
        person.fatigue = Math.min(100, Math.max(0, person.fatigue + (person.activity === 'sleep' ? -3 : person.activity === 'rest' ? -9 : person.activity === 'meal' ? -4 : person.activity === 'work' ? 2 : .5)))
        const target = state.satisfaction - person.hunger * .2 - person.fatigue * .12 + (person.profession ? 9 : 1)
        person.satisfaction = Math.min(100, Math.max(0, person.satisfaction + (target - person.satisfaction) * .06))
      }
      if(person.posting){
        const a=person.posting
        if(!person.profession||!person.workplace||!this.buildings.has(a.bed)||jurisdiction(state,this.buildings.get(person.workplace)??actor)!==a.work){
          if(!this.buildings.has(a.bed)&&!person.manualJob)this.automaticAssign(npc.id,null,null)
          a.status='returning'
        }
        if(a.status==='returning'){
          const dest=this.home(npc.id)??state.realm?.places.find(p=>p.id===a.origin)
          if(dest&&!this.go(actor,dest,3)){person.activity='return';continue}
          delete person.posting
        }else if(a.status==='travelling'){
          if(!this.go(actor,this.home(npc.id)!,3)){person.activity='commute';continue}
          a.status='working';a.living=a.work
        }
      }
      if(person.visit){
        if(now<person.visit.until){
          person.activity=this.go(actor,person.visit,2)?'social':'commute';continue
        }
        const visit=person.visit
        if(visit.back&&visit.line&&!person.journey){
          person.journey={from:visit.back,line:visit.line,aboard:false,returning:true,leisure:true,since:now}
        }
        delete person.visit
      }
      if(person.journey){
        const j=person.journey
        const line=state.rail?.lines.find(l=>l.id===j.line)
        const place=state.realm?.places.find(p=>p.id===j.from)
        const station=state.buildings.find(b=>b.uid===place?.station)
        if(j.aboard){this.stay(actor);continue}
        if(line?.assigned&&!line.paused&&station&&(!person.profession||j.leisure)&&(!j.since||now-j.since<=420)&&(person.account?.savings??0)>=3){
          person.activity=this.go(actor,{x:station.x-1.5,y:station.y-1.5},0)?'waiting':'commute'
          continue
        }
        delete person.journey
      }
      this.decide(npc, person, actor, index, force, elapsed)
    }
  }
  walk(delta: number) {
    for (const actor of this.walking) {
      const target = actor.path[actor.step]
      actor.walking = !!target
      if (!target) { this.walking.delete(actor); continue }
      const dx = target.x - actor.x, dy = target.y - actor.y
      const cx=Math.floor(actor.x),cy=Math.floor(actor.y),cell=cy*MAP_SIZE+cx
      if(actor.revision!==this.nav.topology||actor.cell!==cell){
        actor.cell=cell;actor.revision=this.nav.topology;actor.checked=undefined
        actor.road=roadType(this.world,this.state,cx,cy)
      }
      const currentRoad=actor.road
      const distance = Math.hypot(dx, dy), speed = (currentRoad==='brick'?.0025:currentRoad==='lit'?.00222:currentRoad==='paved'?.00235:currentRoad ? .00205 : .0019) * delta
      const ratio = distance <= speed ? 1 : speed / distance
      const x = actor.x + dx * ratio, y = actor.y + dy * ratio
      // Collision depends on the occupied tile rectangle, not the subpixel position.
      const left=Math.floor(x-.22),top=Math.floor(y-.22)
      const rect=((top+1)*(MAP_SIZE+2)+left+1)*4+(Math.floor(x+.22)-left)*2+Math.floor(y+.22)-top
      if(actor.checked!==rect){
        if(!canStand(this.world,this.state,x,y)){this.stay(actor);continue}
        actor.checked=rect
      }
      if (distance > .02) actor.direction = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up')
      actor.x = x; actor.y = y
      if (ratio === 1) actor.step++
      this.indexActor(actor)
      const person = this.state.residents[actor.npc.id]
      person.x = x; person.y = y; person.direction = actor.direction
    }
  }
  private authored(npc: NPCDef, point: Point) {
    if (isNewcomer(npc.id)) return { x: point.x + .5, y: point.y + .5 }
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
    if (actor.goal !== id || actor.topology !== this.nav.roadVersion && (!actor.path.length || actor.step < actor.path.length)) {
      const cached = this.nav.cachedRoute(actor, point, approach)
      if (!cached && this.routeBudget <= 0) { this.stay(actor); return false }
      if (!cached) this.routeBudget--
      actor.goal = id
      actor.topology = this.nav.roadVersion
      actor.path = cached ?? this.nav.route(actor, point, approach)
      actor.step = 0
      if (actor.path.length) this.walking.add(actor)
    }
    return actor.path.length > 0 && actor.step >= actor.path.length
  }
  private sitePoint(building: Building) {
    const def = findBuilding(this.state, building.kind)!
    return entrance(building, def)
  }
  private stay(actor: Walker) {
    actor.goal = undefined; actor.path = []; actor.step = 0; actor.walking = false; this.walking.delete(actor)
  }
  private nearTarget(actor: Walker, target: Point, tiles: number) {
    return Math.abs(Math.floor(actor.x) - Math.floor(target.x)) + Math.abs(Math.floor(actor.y) - Math.floor(target.y)) <= tiles
  }
  private deliver(id: string, person: Resident, actor: Walker, fallback: Point, force: boolean) {
    const state = this.state
    const worksite = !person.goodsSource && !person.cargo.fish && state.buildings.find(b => b.uid === person.workplace && rawWorksite(b.kind))
    if (worksite) {
      this.deliveries.set(id, worksite.uid)
      person.activity = 'deliver'
      const arrived = this.go(actor, this.sitePoint(worksite), 3)
      if (!force && arrived) {
        const buffer = state.logistics.reserves[worksite.uid] ??= {}
        if (byCount(buffer) + byCount(person.cargo) > 60 * worksite.level) { person.activity = 'waiting-input'; return }
        for (const [item, amount] of Object.entries(person.cargo)) buffer[item] = (buffer[item] ?? 0) + amount
        person.cargo = {}
        this.deliveries.delete(id)
        this.revision++
      }
      return
    }
    const eligible = (b: Building) => !b.construction && b.condition > 0 && !managedIndustries.has(b.kind) && ['warehouse', 'market'].includes(findBuilding(state, b.kind)?.art ?? '')
    const savedDepot = this.deliveries.get(id)
    const depot = state.buildings.find(b => b.uid === savedDepot && eligible(b) && this.nav.canReach(actor, this.sitePoint(b), person.cargo.fish?1:3))
      ?? state.buildings.filter(eligible)
        .sort((a, b) => (person.cargo.fish?Number(b.kind==='fish-store')-Number(a.kind==='fish-store'):0)||Math.abs(a.x - actor.x) + Math.abs(a.y - actor.y) - Math.abs(b.x - actor.x) - Math.abs(b.y - actor.y))
        .find(b => this.nav.canReach(actor, this.sitePoint(b), person.cargo.fish?1:3))
    this.deliveries.set(id, depot?.uid ?? '')
    person.activity = 'deliver'
    const sourceSite=person.catchSource??person.workplace
    const fishSite=person.cargo.fish&&sourceSite?this.buildings.get(sourceSite):undefined
    const target = depot ? this.sitePoint(depot) : fishSite&&this.nav.canReach(actor,this.sitePoint(fishSite),1)?this.sitePoint(fishSite):fallback
    const arrived = this.go(actor, target, person.cargo.fish?1:3)
    // Leave collection space for perishable batches when bulk harvests arrive.
    const reserve=!person.cargo.fish?Math.min(Math.floor(storage(state)/10),Object.keys(state.ecology?.pens??{}).length*6):0
    const room = storage(state) - byCount(state.bag) - reserve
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
      if (byCount(cargo)) {
        updateBag(state,cargo,'transfer')
        const {fish,...other}=cargo
        const supplier=person.catchSource??person.workplace
        if(fish&&supplier)tagStock(state,supplier,{fish})
        const origin=person.goodsSource??person.workplace
        if(origin)tagStock(state,origin,other)
        if(!byCount(person.cargo))delete person.goodsSource
        if(!person.cargo.fish)delete person.catchSource
        this.revision++
      }
      if (!byCount(person.cargo)) this.deliveries.delete(id)
    }
  }
  private decide(npc: NPCDef, person: Resident, actor: Walker, index: number, force: boolean, elapsed: number) {
    const state = this.state, minute = state.minute, id = npc.id, now = timeOf(state)
    const home = this.home(id) ?? this.authored(npc, npc.home)
    const local=person.posting?.living??person.origin
    const leisure=()=>local&&local!=='home'?state.realm?.places.find(p=>p.id===local)??home:this.authored(npc,this.routine(npc))
    let work = person.workplace ? this.buildings.get(person.workplace) : undefined
    if (work && work.condition <= 0 && (!work.construction || !constructionRole(person.profession))) work = undefined
    if (work && (!work.construction || work.construction.upgradeTo) && (work.kind === 'builders-guild' || work.kind === 'roadworks')) work = this.guildProject(id, actor, work.kind === 'roadworks') ?? work
    const stagger = state.population >= 50 ? (index * 17 % 9) * 10 : 0
    const shift = minute >= WORK_SHIFT.start + (state.population >= 50 ? stagger : (index % 3) * 20) && minute < WORK_SHIFT.end + stagger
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
    if ((minute >= WORK_SHIFT.mealStart + stagger && minute < WORK_SHIFT.mealEnd + stagger) || (state.autoManage && shift && work && person.hunger >= 80 && person.lastMeal !== state.day && hasRations(state))) {
      if (person.profession !== 'farmer') this.release(id)
      person.activity = 'meal'
      if (work && shift) this.stay(actor)
      else this.go(actor, leisure(), 3)
      if (!force && person.lastMeal !== state.day) {
        if (hasRations(state)) person.hunger = Math.max(0, person.hunger - 62)
        person.lastMeal = state.day
      }
      return
    }
    if (minute >= 1140 + stagger) {
      this.release(id)
      person.activity = this.go(actor, home, 3) ? 'rest' : 'return'
      return
    }
    if (work && person.profession && shift) {
      const offBudget=person.paidShift!==undefined && (person.account?.workedMinutes??0)>=person.paidShift
      const onStrike=person.workplace && (person.account?.lateDays??0)>=2 && person.account?.arrears?.[claimKey(person.profession,person.workplace)]
      if((offBudget||onStrike) && !work.construction?.prepaid && !byCount(person.cargo)){
        this.release(id); this.idle(person,actor,'waiting')
        return
      }
      const rule = WORK_RULES[person.profession]
      const labor = person.labor ??= { target: '', points: 0, stretch: 0 }
      if (labor.restUntil && now >= labor.restUntil && person.fatigue <= WORK_REST.recoverTo) {
        delete labor.restUntil; labor.stretch = 0
      }
      if (labor.restUntil || person.fatigue >= WORK_REST.fatigue || labor.stretch >= rule.stretch) {
        labor.restUntil ??= now + WORK_REST.minutes
        if (person.profession !== 'farmer') this.release(id)
        this.stay(actor); person.activity = 'rest'
        return
      }
      if (byCount(person.cargo) && (this.deliveries.has(id) || byCount(person.cargo) >= (rawWorksite(work.kind) ? Math.min(9, rule.cargo) : rule.cargo) || person.profession === 'hauler')) {
        this.release(id); this.deliver(id, person, actor, home, force)
        return
      }
      this.work(id, person, actor, work, force, elapsed)
      return
    }
    this.release(id)
    if (byCount(person.cargo)) { this.deliver(id, person, actor, home, force); return }
    if (minute >= WORK_SHIFT.end + stagger) {
      const market = this.markets.get(local??'')
      person.activity = market && index % 2 === 0 ? 'shop' : 'social'
      const arrived = this.go(actor, market && person.activity === 'shop' ? this.sitePoint(market) : leisure(), 3)
      if (!force && arrived && person.activity === 'shop' && person.lastShop !== state.day) {
        person.lastShop = state.day
        const account=person.account
        if (account && account.savings>=reserve(person)+3 && state.gold<=1e9-3 && (state.bag.berry??0)>0) {
          post(account,state.day,'goods',-3)
          updateBag(state,{berry:-1},'usage',undefined,0,true)
          money(state,3,true)
          person.shopping=(person.shopping??0)+3
          if(market)industryDay(state,market.uid).income+=3
          state.counters.shopToday=(state.counters.shopToday??0)+3
          person.hunger=Math.max(0,person.hunger-8)
        }
      }
      return
    }
    person.activity = 'free'
    this.go(actor, leisure(), 3)
  }
  private bank(actor: Walker, site: Building) {
    return banks(site, site.bridge!).map(p => ({ x: p.x + .5, y: p.y + .5 }))
      .sort((a, b) => Math.hypot(actor.x - a.x, actor.y - a.y) - Math.hypot(actor.x - b.x, actor.y - b.y))
      .find(point => this.nav.canReach(actor, point))
  }
  private availableSite(actor: Walker, site: Building) {
    return !!site.construction && !Object.keys(constructionMissing(this.state, site.construction)).length &&
      (site.bridge ? !!this.bank(actor, site) : this.nav.canReach(actor, this.sitePoint(site), 3))
  }
  private guildProject(id: string, actor: Walker, roads: boolean) {
    const { state } = this
    const existing = this.buildings.get(this.guildCrews.get(id) ?? '')
    if (existing && existing.construction && (findBuilding(state, existing.kind)?.art === 'road') === roads && this.availableSite(actor, existing) && [...this.guildCrews].filter(([worker, uid]) => uid === existing.uid && worker < id).length
      < vacancies(state, existing, undefined, roads ? 'road-worker' : 'builder')) return existing
    this.guildCrews.delete(id)
    const base=this.buildings.get(state.residents[id].workplace??'')
    const district=base&&jurisdiction(state,base)
    const candidates = state.buildings.filter(site => site.construction && (!district||jurisdiction(state,site)===district) && (findBuilding(state, site.kind)?.art === 'road') === roads).sort((a, b) => Math.hypot(a.x - actor.x, a.y - actor.y) - Math.hypot(b.x - actor.x, b.y - actor.y))
    const site = candidates.find(site => [...this.guildCrews.values()].filter(uid => uid === site.uid).length < vacancies(state, site, undefined, roads ? 'road-worker' : 'builder')
      && this.availableSite(actor, site))
    if (site) this.guildCrews.set(id, site.uid)
    return site
  }
  gatheringSite(site: Building, role: 'logger' | 'miner') {
    const point = this.sitePoint(site), reach = workRadius(site)
    const doorway = safePosition(this.world, this.state, point)
    let hasDeposit = false
    for (const node of this.nearbyResources(role === 'logger' ? 'wood' : 'stone', point, reach)) {
      if (Math.abs(node.x - point.x) + Math.abs(node.y - point.y) > reach || !inWorkDistrict(this.state, site, occupationDistrict(role), node)
        || !propAt(this.world, this.state, node.x, node.y)) continue
      hasDeposit = true
      if (this.nav.canReach(doorway, node, 1)) return 'open'
    }
    return hasDeposit ? 'unreachable' : 'district'
  }
  private *nearbyResources(item: string, center: Point, reach: number) {
    for (let y = Math.floor((center.y - reach) / 8); y <= Math.floor((center.y + reach) / 8); y++) {
      for (let x = Math.floor((center.x - reach) / 8); x <= Math.floor((center.x + reach) / 8); x++) {
        yield* this.resourceBins.get(item + ':' + key(x, y)) ?? []
      }
    }
  }
  private reserve<T extends Point>(id: string, pool: Iterable<T>, actor: Walker, targetId: (point: T) => string, approach: number, valid: (point: T) => boolean) {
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
    if(site.suspended&&!site.construction)return this.idle(person,actor,'waiting')
    const location = this.sitePoint(site)
    let point = location, resource: Point | undefined, handoff: Resident | undefined, approach = 3
    if (site.bridge && constructionRole(profession)) {
      const bank = this.bank(actor, site)
      if (!bank) return this.idle(person, actor, 'waiting')
      point = bank
      approach = 0
    }
    const shore=profession==='fisher'?landing(state,world,site,p=>this.nav.canReach(actor,p)):undefined
    if(profession==='fisher'){
      if(!shore||!shore.stock){this.idle(person,actor,shore?'waiting-input':'waiting-zone');return}
      person.cast=shore.water
      point=shore.point;approach=0
    }
    const order = site.construction
    if (order?.prepaid && !order.delivered && constructionRole(profession) && this.consignments.get(person)!==order) {
      const depot = state.buildings.find(b=>!b.construction && b.condition>0 &&
        ['warehouse','market'].includes(findBuilding(state,b.kind)?.art??'') &&
        this.nav.canReach(person,this.sitePoint(b),3))
      if (depot && !this.go(actor,this.sitePoint(depot),3)) {
        person.activity='commute'
        return
      }
      this.consignments.set(person,order)
    }
    const raw = rawWorksite(site.kind)
    const managed = managedIndustries.has(site.kind) && profession === 'artisan'
    const zone = site.kind === 'ore-quarry' ? 'mining' : site.kind === 'timber-yard' ? 'forestry' : occupationDistrict(profession)
    const reach = workRadius(site)
    const locallyAssigned = profession==='herder'?zoned(state,site.x,site.y,'livestock'):constructionRole(profession) || (site.workZone !== undefined ? eligibleDistrict(state, site, zone) : zone === 'agriculture' ? this.farms.hasFields()
      : zone === 'forestry' || zone === 'mining' ? zoneNearby(state, zone, { x: Math.floor(location.x) - reach, y: Math.floor(location.y) - reach, width: 2 * reach + 1, height: 2 * reach + 1 })
        : !zone || zoned(state, location.x, location.y, zone))
    if (!locallyAssigned) { this.release(id); this.idle(person, actor, 'waiting-zone'); return }
    if (!managed && (profession === 'logger' || profession === 'miner')) {
      const item = profession === 'logger' ? 'wood' : 'stone'
      const available = (p: Point) => Math.abs(p.x - location.x) + Math.abs(p.y - location.y) <= reach && inWorkDistrict(state, site, zone, p) && !!propAt(world, state, p.x, p.y)
      resource = this.reserve(id, this.nearbyResources(item, location, reach), actor, p => 'node:' + key(p.x, p.y), 1, available)
      if (resource) { this.gatheringIssues.delete(id); point = resource; approach = 1 }
      else {
        const nodes = [...this.nearbyResources(item, location, reach)].filter(available)
        const unreachable = nodes.length && !nodes.some(node => this.nav.canReach(actor, node, 1))
        this.gatheringIssues.set(id, unreachable ? 'unreachable' : 'unavailable')
      }
    } else if (profession === 'hauler') {
      const ids = new Map([...this.nearby(location.x - 14, location.y - 14, location.x + 14, location.y + 14)].map(npc => [state.residents[npc.id], npc.id]))
      const workers = ids.keys()
      handoff = this.reserve(id, workers, actor, p => 'cargo:' + ids.get(p), 0,
        p => p !== person && p.profession !== 'hauler' && !p.goodsSource && !p.cargo.fish && !rawWorksite(this.buildings.get(p.workplace ?? '')?.kind ?? '') && byCount(p.cargo) > 0 && inWorkDistrict(state, site, undefined, p) && Math.hypot(p.x - location.x, p.y - location.y) <= 14)
      if (handoff) { point = handoff; approach = 0 }
    } else if (profession === 'farmer') {
      const next = this.farms.target(id, actor, site)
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
    if(profession==='herder'){
      if(!needsCare(state,site,id)){
        this.idle(person,actor,'waiting');return
      }
    }
    if (profession === 'road-worker' && !site.construction || profession === 'builder' && !site.construction && (site.condition >= 100 || site.kind === 'builders-guild') || profession === 'merchant' && !def.revenue || !managed && profession === 'artisan' && !byCount(def.output)) {
      if (byCount(person.cargo)) this.deliver(id, person, actor, location, force)
      else this.idle(person, actor, 'waiting')
      return
    }
    const locationKey = site.uid + ':' + profession + ':' + (handoff ? this.targets.get(id) : key(point.x, point.y))
    const task = profession === 'farmer' ? locationKey + ':' + this.farms.operation(id) : locationKey
    const labor = person.labor!
    if (profession === 'farmer' && labor.target === locationKey) labor.target = task
    const wasWorking = labor.target === task && person.activity === 'work'
    if (labor.target !== task) { labor.target = task; labor.points = 0; delete labor.managedMinutes }
    const arrived = handoff && this.nearTarget(actor, handoff, 1) || this.go(actor, point, approach)
    if (handoff && arrived) this.stay(actor)
    person.activity = arrived ? 'work' : actor.path.length ? 'commute' : 'waiting'
    if (!arrived || force) return
    if (order?.prepaid && this.consignments.get(person)===order) order.delivered=true
    if (managed) {
      if (wasWorking) {
        labor.stretch += elapsed
        labor.managedMinutes = Math.min(120, (labor.managedMinutes ?? 0) + elapsed)
      }
      actor.tool = 'hand'
      return
    }
    const recipe = site.recipe === 'tools' && site.kind === 'workshop' ? { input: { lumber: 1, brick: 2 }, output: { 'tool-kit': 1 } } : def
    const missing = constructionRole(profession) ? site.construction ? Object.keys(constructionMissing(state, site.construction)).length : stock(state, 'wood') < 1
      : profession === 'artisan' && Object.entries(recipe.input).some(([item, quantity]) => workshopStock(state, item) < quantity)
    if (missing || profession==='artisan'&&def.operation==='recipe'&&!recipeOrder(state,site,def)) {
      person.activity = 'waiting-input'
      if (byCount(person.cargo)) this.deliver(id, person, actor, location, force)
      return
    }
    if (resource) actor.tool = profession === 'logger' ? 'axe' : 'pick'
    if (!wasWorking || !elapsed) return
    if (!site.construction) creditLabor(person, elapsed)
    const contribution = Math.round(100 * livingRate(person.life) * workRate(person.training ?? 0, site.construction ? 100 : site.condition) * (profession === 'artisan' ? 1 + .2 * (site.level - 1) : 1)) * elapsed
    if (constructionRole(profession) && site.construction) {
      actor.tool = 'hand'
      const project = site.construction
      const previous = project.progress
      const status = advanceConstruction(state, site, contribution)
      const pointGain = project.progress - previous
      const worked = Math.round(elapsed * Math.min(1, pointGain / contribution))
      labor.stretch += worked
      // Meter the earned share of the fee in wage units, even on short ticks.
      const earned=(points:number)=>Math.floor(project.paid*WAGE_MINUTES*points/project.required)
      creditLabor(person, worked, project.prepaid ? earned(project.progress)-earned(previous) : undefined)
      if (status === 'materials') person.activity = 'waiting-input'
      if (status === 'complete') this.revision++
      return
    }
    labor.stretch += elapsed
    const required = (def.operation==='recipe'?def.batchMinutes??WORK_RULES[profession].minutes:WORK_RULES[profession].minutes)*100
    labor.points += contribution
    if (labor.points < required) return
    labor.points -= required
    if(profession==='fisher'&&shore){
      const n=fishCatch(state,world,site,shore.water)
      if(n){
        person.catchSource=site.uid
        person.cargo.fish=(person.cargo.fish??0)+n
        this.recordProduction(person,site,'fish',n)
        this.revision++
      }
      return
    }
    if(profession==='herder'){tend(state,site,id);this.revision++;return}
    if (profession === 'farmer') {
      const before = { ...person.cargo }
      const worked = this.farms.perform(id, person, point)
      if (worked) { actor.tool = worked.tool; this.revision++ }
      for (const [item, amount] of itemDiff(person.cargo, before)) this.recordProduction(person, site, item, amount)
      if (worked && byCount(person.cargo) < WORK_RULES.farmer.cargo) {
        const next = this.farms.target(id, actor, site)
        if (next) { this.go(actor, next); person.activity = 'commute' }
      }
    } else if (resource) {
      const item = profession === 'logger' ? 'wood' : propAt(world, state, resource.x, resource.y)?.mineral ?? 'stone'
      if (!state.content.items.some(entry => entry.id === item)) return
      const amount = (item === 'wood' ? 4 : 3) + (raw ? site.level - 1 : 0)
      state.depleted[key(resource.x, resource.y)] = state.day + 3
      person.cargo[item] = (person.cargo[item] ?? 0) + amount
      this.release(id)
      if (profession === 'miner') this.nav.invalidate()
      this.revision++
      this.recordProduction(person, site, item, amount)
      actor.tool = item === 'wood' ? 'axe' : 'pick'
    } else if (handoff) {
      person.cargo = { ...handoff.cargo }; person.goodsSource=handoff.workplace??undefined; handoff.cargo = {}; this.release(id)
      this.revision++
    } else if (profession === 'builder') {
      updateBag(state, { wood: -1 }); site.condition = Math.min(100, site.condition + 6)
      this.revision++
    } else if (profession === 'artisan') {
      if(def.operation==='recipe'){
        if(!recipeOrder(state,site,def,true))return
        person.goodsSource=site.uid
      }else removeResources(state, recipe.input, site.uid)
      industryDay(state, site.uid).attempts++; industryDay(state, site.uid).batches++
      for (const [item, amount] of Object.entries(recipe.output)) {
        person.cargo[item] = (person.cargo[item] ?? 0) + amount
        this.recordProduction(person, site, item, amount)
      }
    } else if (profession === 'merchant') money(state, Math.min(5, Math.floor(def.revenue / 20)))
    else if (profession === 'teacher' || profession==='doctor') {
      const row=industryDay(state,site.uid)
      row.attempts++
      const doctor=profession==='doctor'
      const district=jurisdiction(state,site)
      for(const npc of state.content.npcs){
        const recipient=state.residents[npc.id]
        if(recipient.journey?.aboard||district&&(recipient.posting?.living??recipient.origin??'home')!==district)continue
        if(doctor){
          if(!recipient.life || recipient.life.health>=100)continue
          recipient.life.health=Math.min(100,recipient.life.health+4)
        }else{
          if(recipient.satisfaction>=100)continue
          recipient.satisfaction=Math.min(100,recipient.satisfaction+2)
        }
        row.batches++
        break
      }
    }
    else if (profession === 'researcher') { addResearch(state, 1); actor.tool = 'hand' }
    person.lastWork = timeOf(state)
  }
  private recordProduction(person: Resident, site: Building, item: string, amount: number) {
    const totals = person.produced ??= {}
    totals[item] = Math.min(1e9, (totals[item] ?? 0) + amount)
    logFlow(this.state, item, amount, 'production', site.uid)
  }
}
