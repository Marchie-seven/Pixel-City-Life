import {entrance} from '../footprint'
import {census,jurisdiction,originOf} from './districtLabor'
import {homeCapacity} from './housing'
import {assess,candidate,offer,type Offer,type Blocker} from './staffing'
import {seasonOf,dayOfSeason,yearOf} from './calendar'
import { openFields } from './fieldClimate'
import { hiringPlan,rate,claimKey } from './payroll'
import type { Building, GameState, Point } from '../../types/game'
import type { Valley } from '../engine'
import { professionTerms, careerFit, temperament, type CareerReason } from './career'
import { findBuilding } from './economy'
import { constructionRole, jobSites, professions, workSlots, type Profession, type Resident } from './residents'

const COOLDOWN = 3
const distance = (a: Point, b: Point) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
const group = (uid: string, role: Profession) => uid + (constructionRole(role) ? ':crew' : ':staff')
const position = (uid: string, role: Profession) => uid + ':' + role
interface Job extends Offer { group:string; demand:number }

function model(valley: Valley) {
  const { state } = valley
  const workers = Object.entries(state.residents)
  const employed = new Map<Profession, number>()
  const occupied = new Map<string, number>()
  const buildings = new Map(state.buildings.map(b => [b.uid, b]))
  for (const [, person] of workers) if (person.profession && person.workplace) {
    employed.set(person.profession, (employed.get(person.profession) ?? 0) + 1)
    const pool = group(person.workplace, person.profession)
    occupied.set(pool, (occupied.get(pool) ?? 0) + 1)
  }
  const needs = (item: string, amount: number) => (state.bag[item] ?? 0) < amount
  const orders=state.buildings.filter(b=>b.construction)
  const roadOrders=orders.filter(b=>findBuilding(state,b.kind)?.art==='road').length
  const restart=yearOf(state.day)>1&&seasonOf(state.day)==='Spring'&&dayOfSeason(state.day)<=7
    &&state.content.crops.some(c=>c.seasons.includes('Spring')&&(state.bag[c.seed]??0)>0)
  const urgency: Record<Profession, number> = {
    fisher: needs('food',state.population)?24:15,
    herder: 12,
    farmer: !openFields(state.day) ? 0 : needs('food', state.population) ? 15 : 6,
    logger: needs('wood', 32) ? 21 : 10,
    miner: needs('stone', 28) || needs('ore', 8) ? 23 : 12,
    builder: 8 + Math.min(22,(orders.length-roadOrders)*6), 'road-worker': 7 + Math.min(22,roadOrders*3),
    hauler: Math.min(15, 6 + state.logistics.shipments.length * 2), merchant: 11,
    doctor: 18, artisan: 14, teacher: 8, researcher: state.research.queue.length ? 15 : 9,
  }

  const jobs: Job[] = []
  const visited = new Map<string, Job>()
  for (const role of professions) for (const site of jobSites(state, role)) {
    const def = findBuilding(state, site.kind)!
    const crew = constructionRole(role)
    if (crew && !site.construction && site.kind !== 'roadworks' && site.kind !== 'builders-guild') continue
    if (!site.construction && !site.condition) continue
    const details=offer(state,valley.residents,site,role,workSlots(state,site,role))
    const materials = Object.entries(def.input)
    const supply = materials.every(([item, amount]) => !needs(item, amount))
    const demand = site.construction ? (employed.get(role)?31:48) : role==='farmer'&&restart&&!occupied.get(group(site.uid,role))?40:urgency[role] + (role === 'artisan' && !supply ? -6 : 0)
    const groupId=group(site.uid,role)
    const firstShift=!occupied.get(groupId)&&['fisher','herder'].includes(role)
    const job = {...details,group:groupId,demand:demand+(firstShift?15:0)}
    jobs.push(job)
    visited.set(position(site.uid, role), job)
  }
  return { jobs, workers, employed, occupied, buildings, visited }
}
const available = (job: Job, occupied: Map<string, number>) => Math.max(0, job.slots - (occupied.get(job.group) ?? 0))

function housingPressure(state: GameState, id: string, buildings: Map<string, Building>) {
  const home = buildings.get(state.homes[id])
  return !home || home.level < 2
}

export function personalPreference(state: GameState, id: string) {
  const traits = temperament(id), person = state.residents[id]
  if (!person) return { traits, role: 'farmer' as const }
  const home = state.buildings.find(b => b.uid === state.homes[id])
  const incomeMatters = !home || home.level < 2
  const role = professions.reduce((best, candidate) => careerFit(person, traits, candidate, incomeMatters).total
    > careerFit(person, traits, best, incomeMatters).total ? candidate : best)
  return { traits, role }
}

function explain(person: Resident, job: Job, fit: ReturnType<typeof careerFit>, commute: number): CareerReason {
  if (job.demand >= 26) return 'demand'
  if (commute <= 3 && fit.wage < 15) return 'nearby'
  if ((person.training ?? 0) > 0 && fit.skill >= 7 && fit.skill > fit.strain) return 'skills'
  return fit.strain > fit.wage * .8 ? 'stability' : 'wage'
}

function reasonWithoutWork(v:Valley,p:Resident,jobs:Job[],occupied:Map<string,number>,budget:ReturnType<typeof hiringPlan>):CareerReason{
  if(p.manualJob)return 'manual'
  if(!v.state.autoManage)return 'paused'
  const rejected=new Set<Blocker>()
  for(const job of jobs){
    const a=assess(job,occupied.get(job.group)??0,budget)
    const reason=a.reason??candidate(v.residents,job,p,a.cash)
    if(!reason)return 'review'
    rejected.add(reason)
  }
  return (['unreachable','qualification','budget','road','unavailable','season','district','inactive','full'] as const).find(r=>rejected.has(r))??'full'
}

export function assignCareers(valley: Valley,initialRoster=false,localOnly=false) {
  const { state, residents } = valley
  const { jobs, workers, employed, occupied, buildings, visited } = model(valley)
  const districts=new Map(census(state).map(row=>[row.id,row]))
  const district=new Map(jobs.map(j=>[j,jurisdiction(state,j.site)]))
  const budget=hiringPlan(state)
  const free: typeof workers = [], transfers: typeof workers = []
  const part = Math.ceil(workers.length / 8)
  const first = part * ((state.day - 1) % 8)
  let changed = false
  for (const [index, entry] of workers.entries()) {
    const [id, person] = entry
    if(state.realm)person.origin??=originOf(state,id,person)
    if(person.manualJob||person.journey||person.visit||person.posting?.status==='returning'||localOnly&&person.origin!==state.realm?.office)continue
    if(person.seasonalFarm&&!buildings.has(person.seasonalFarm))delete person.seasonalFarm
    if(person.profession && person.workplace && (person.account?.lateDays??0)>=3){
      const k=claimKey(person.profession,person.workplace)
      if(person.account?.arrears?.[k]){
        budget.reserve(person,person.profession,person.workplace,-1)
        const slot=group(person.workplace,person.profession)
        occupied.set(slot,Math.max(0,(occupied.get(slot)??0)-1))
        employed.set(person.profession,Math.max(0,(employed.get(person.profession)??0)-1))
        residents.automaticAssign(id,null,null);changed=true
      }
    }
    // Leave the starter crew on call until a full idle spell. Pending work takes priority.
    if ((!person.seasonalFarm || !openFields(state.day)) && (person.workplace === 'village-guild' || person.workplace === 'village-roads')){
      if((person.idleDays??0)<10||jobs.some(j=>j.site.construction&&j.role===person.profession))continue
    }
    const existing = person.workplace && person.profession ? buildings.get(person.workplace) : undefined
    const retired = person.profession && (!existing || constructionRole(person.profession) && !existing.construction
      && !['roadworks', 'builders-guild'].includes(existing.kind) && existing.condition >= 100)
    if (retired) {
      if (person.workplace && person.profession) {
        const oldPool = group(person.workplace, person.profession)
        occupied.set(oldPool, Math.max(0, (occupied.get(oldPool) ?? 0) - 1))
        employed.set(person.profession, Math.max(0, (employed.get(person.profession) ?? 0) - 1))
      }
      residents.automaticAssign(id, null, null)
      changed = true
    }
    if(person.posting&&!person.profession){person.posting.status='returning';continue}
    if (!person.profession) free.push(entry)
    else if (person.idleDays===10 || person.seasonalFarm || workers.length < 50 || index >= first && index < first + part) transfers.push(entry)
  }

  let switches = Math.min(10, Math.max(2, Math.ceil(workers.length / 35)))
  const hiringLimit = initialRoster || workers.length < 50 ? free.length : Math.min(72, Math.max(24, part))
  free.sort(([, a], [, b]) => (a.career?.reviewed ?? 0) - (b.career?.reviewed ?? 0))
  const blockedAssignment = (person: Resident) => {
    const job = person.workplace && person.profession ? visited.get(position(person.workplace, person.profession)) : undefined
    return !job || !!job.blocker
  }
  transfers.sort(([, a], [, b]) => Number(blockedAssignment(b)) - Number(blockedAssignment(a)))
  const fieldSeason = openFields(state.day)
  const candidates = [...free.slice(0, hiringLimit), ...transfers]
  if(fieldSeason)candidates.sort(([,a],[,b])=>Number(!!b.seasonalFarm)-Number(!!a.seasonalFarm))
  for (const [id, person] of candidates) {
    const old = person.profession && person.workplace ? visited.get(position(person.workplace, person.profession)) : undefined
    const switching = !!person.profession
    const seeking=switching&&(person.idleDays??0)>=10
    const prior = person.career
    const returning=fieldSeason&&person.seasonalFarm?visited.get(position(person.seasonalFarm,'farmer')):undefined
    const recall=returning&&!returning.blocker&&available(returning,occupied)>0&&budget.available(returning.site,'farmer')>=rate(person,'farmer')&&valley.navigation.canReach(person,returning.point,3)
    if (prior?.reviewed === state.day || switching && (!switches || !recall && prior?.changed && state.day - prior.changed < COOLDOWN)) continue
    const traits = temperament(id)
    const pressure = housingPressure(state, id, buildings)
    const origin = residents.home(id) ?? person
    const fitFor = new Map<Profession, ReturnType<typeof careerFit>>()
    const fit = (role: Profession) => {
      const cached = fitFor.get(role)
      if (cached) return cached
      const result = careerFit(person, traits, role, pressure)
      fitFor.set(role, result)
      return result
    }
    const score = (job: Job) => {
      const headcount = Math.max(0, (employed.get(job.role) ?? 0) - Number(job.role === person.profession))
      const skill = Math.min(person.training??0,professionTerms[job.role].skill)
      const understaffed = !headcount && job.demand>=12 ? 6 : 0
      const unpaid = (person.account?.arrears?.['site:'+job.site.uid]??0)>0
      return fit(job.role).total + job.demand + skill*2 + understaffed - (unpaid?8:0) + Math.min(4, available(job, occupied) * .32)
        - Math.min(29, Math.log2(1 + headcount) * 6)
        - Math.min(24, distance(origin, job.point) * .5)
    }
    let best: Job | undefined
    let bestScore = !seeking && old && !old.blocker && (fieldSeason||old.role!=='farmer') ? score(old) + 5 : -Infinity
    for (const job of jobs) {
      if(state.realm&&district.get(job)!==(person.posting?.work??person.origin))continue
      if (!fieldSeason && job.role === 'farmer') continue
      if (job === old || job.blocker || !available(job, occupied)) continue
      if(constructionRole(job.role)&&!job.site.construction&&(seeking||person.previousJobs?.some(j=>j.role===job.role))&&!jobs.some(j=>j.role===job.role&&j.site.construction))continue
      if(!seeking&&!(recall&&job===returning)&&job.demand<40 && old && !old.blocker && old.role !== job.role && (employed.get(old.role) ?? 0) <= 1 && old.demand >= 12) continue
      const check=assess(job,occupied.get(job.group)??0,budget)
      if(check.reason)continue
      const crew=initialRoster&&job.site.uid.startsWith('region-')&&constructionRole(job.role)&&!job.site.construction
      const value = recall&&job===returning ? Infinity : score(job)+(crew&&(occupied.get(job.group)??0)<2?120:0)
      if (value <= bestScore || candidate(residents,job,person,check.cash)) continue
      best = job
      bestScore = value
    }
    if (!best) {
      if (!switching) {
        const reason = reasonWithoutWork(valley,person,jobs,occupied,budget)
        person.career = { reviewed: state.day, changed: prior?.changed ?? 0,
          reason }
      } else person.career = { reviewed: state.day, changed: prior?.changed ?? 0, reason: prior?.reason ?? 'existing' }
      continue
    }
    if (switching) {
      switches--
      const previous = person.profession!
      budget.reserve(person,previous,person.workplace!,-1)
      employed.set(previous, Math.max(0, (employed.get(previous) ?? 1) - 1))
      const oldGroup = group(person.workplace!, previous)
      occupied.set(oldGroup, Math.max(0, (occupied.get(oldGroup) ?? 0) - 1))
    }
    budget.reserve(person,best.role,best.site.uid)
    if(!fieldSeason&&person.profession==='farmer'&&person.workplace)person.seasonalFarm=person.workplace
    if(best.role==='farmer')delete person.seasonalFarm
    residents.automaticAssign(id, best.role, best.site.uid)
    if(person.posting)person.posting.role=best.role
    person.career = { reviewed: state.day, changed: state.day, reason: seeking?'idle':explain(person, best, fit(best.role), distance(origin, best.point)) }
    occupied.set(best.group, (occupied.get(best.group) ?? 0) + 1)
    employed.set(best.role, (employed.get(best.role) ?? 0) + 1)
    changed = true
  }
  // Second pass only after local offers. Reserve a real spare bed before dispatch.
  if(state.realm&&!localOnly&&state.realm.office!=='home'){
    const used=new Map<string,number>()
    const occupy=(uid:string)=>used.set(uid,(used.get(uid)??0)+1)
    for(const uid of Object.values(state.homes))occupy(uid)
    for(const [,n] of workers)if(n.posting)occupy(n.posting.bed)
    const beds=state.buildings.filter(b=>!b.owner&&!b.forSale&&!b.construction&&homeCapacity(state,b)>(used.get(b.uid)??0))
    const pool=workers.filter(([,n])=>!n.profession&&!n.manualJob&&!n.posting&&!n.journey&&!n.visit)
    for(const row of districts.values()){
      const availablePeople=pool.filter(([,n])=>n.origin===row.id)
      const need=jobs.reduce((sum,j)=>sum+(district.get(j)===row.id&&!j.blocker?available(j,occupied):0),0)
      let quota=Math.min(Math.floor(row.registered*.08)-row.out,availablePeople.length-need-Math.max(3,Math.ceil(row.registered*.1)))
      if(quota<=0)continue
      for(const job of jobs){
        const work=district.get(job)!
        if(work===row.id||job.blocker||!available(job,occupied))continue
        const check=assess(job,occupied.get(job.group)??0,budget)
        if(check.reason||pool.some(([,n])=>!n.profession&&n.origin===work&&!candidate(residents,job,n,check.cash)))continue
        const bed=beds.find(b=>jurisdiction(state,b)===work&&homeCapacity(state,b)>(used.get(b.uid)??0))
        if(!bed)continue
        const match=availablePeople.find(([,n])=>!n.profession&&!candidate(residents,job,n,check.cash)&&valley.navigation.canReach(n,entrance(bed,findBuilding(state,bed.kind)!),3))
        if(!match)continue
        const [id,n]=match
        budget.reserve(n,job.role,job.site.uid)
        residents.automaticAssign(id,job.role,job.site.uid)
        n.posting={origin:row.id,work,living:row.id,role:job.role,day:state.day,status:'travelling',bed:bed.uid}
        occupy(bed.uid);occupied.set(job.group,(occupied.get(job.group)??0)+1)
        changed=true
        if(--quota<=0)break
      }
    }
  }
  if (changed) residents.update(true)
}

export function employmentReport(valley: Valley) {
  const { jobs, workers, employed, occupied } = model(valley)
  const active = [...employed.values()].reduce((sum, count) => sum + count, 0)
  const budget=hiringPlan(valley.state)
  const sites=new Map<string,{capacity:number;extra:number;needed:number;reason?:Blocker}>()
  const byRole = professions.map(role => {
    let capacity=0,needed=0,affordable=0,vacancies=0
    const limited=new Map<Blocker,number>()
    for(const job of jobs){
      if(job.role!==role)continue
      const used=occupied.get(job.group)??0
      const a=assess(job,used,budget)
      capacity+=job.capacity;needed+=job.slots;affordable+=a.affordable;vacancies+=a.vacancies
      const unfunded=Math.max(0,job.slots-used-a.vacancies)
      const dormant=Math.max(0,job.capacity-Math.max(used,job.slots))
      if(unfunded)limited.set('budget',(limited.get('budget')??0)+unfunded)
      if(dormant){
        const why=job.blocker??'full'
        limited.set(why,(limited.get(why)??0)+dormant)
      }
      if(!constructionRole(role)){
        const prev=sites.get(job.site.uid)
        if(!prev||a.vacancies>prev.extra||a.vacancies===prev.extra&&a.affordable>prev.capacity)
          sites.set(job.site.uid,{capacity:a.affordable,extra:a.vacancies,needed:job.slots,reason:a.reason})
      }
    }
    return {role,workers:employed.get(role)??0,capacity,needed,affordable,vacancies,limited:[...limited]}
  })
  const reasons=new Map<CareerReason,number>()
  for(const [,person] of workers)if(!person.profession||!person.workplace){
    const cause=reasonWithoutWork(valley,person,jobs,occupied,budget)
    reasons.set(cause,(reasons.get(cause)??0)+1)
  }
  return {active,total:workers.length,byRole,sites,reasons:[...reasons]}
}
