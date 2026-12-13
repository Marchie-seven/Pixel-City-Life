import { setPolicy } from '../src/game/systems/governance'
import { prosperity } from '../src/game/systems/prosperity'
import { it, expect } from 'vitest'
import { Valley } from '../src/game/engine'
import { scenario } from '../src/game/systems/scenarios'
import { assignCareers } from '../src/game/systems/employment'
import { autonomousDay } from '../src/game/systems/automation'
import { settleWages, creditLabor, reserve, listingPrice, purchase, dailyRate } from '../src/game/systems/residentEconomy'
import { settleConsumption } from '../src/game/systems/consumption'
import { WAGE_MINUTES } from '../src/game/systems/career'
import { MINUTE_MS } from '../src/game/systems/clock'
import { appoint, leadership, titles } from '../src/game/systems/leadership'
import { STAGE_LIMITS } from '../src/game/systems/stageProgress'
import { encodeSave, decodeSave } from '../src/services/saves'
import { promotion } from '../src/game/systems/economy'
import { industryDay } from '../src/game/systems/production'

it('pays skilled public workers and caps commercial wages by employer receipts, once',()=>{
  const s=scenario('start'), p=s.residents.theo, m=s.residents.mira
  p.training=2
  creditLabor(p,WAGE_MINUTES)
  creditLabor(m,WAGE_MINUTES)
  const site=m.workplace!
  industryDay(s,site).income=10
  const gold=s.gold
  settleWages(s,9000)
  settleWages(s,9000)
  expect(p.account!.lastWage).toBe(60)
  expect(m.account!.lastWage).toBe(8)
  expect(m.account!.arrears!['site:'+site]).toBe(dailyRate(m)-8)
  expect(gold-s.gold).toBe(68)
  s.day++
  industryDay(s,site).income=100
  settleWages(s,0)
  expect(m.account!.savings).toBe(dailyRate(m))
  expect(p.account!.lastWage).toBe(0)
})

it('charges a served ration once, and never overdrafts an empty account',()=>{
  const s=scenario('start'), gold=s.gold
  s.residents.mira.account!.savings=10
  settleConsumption(s,10)
  settleConsumption(s,10)
  expect(s.gold-gold).toBe(2)
  expect(s.residents.mira.account!.savings).toBe(8)
  expect(s.residents.nora.account!.savings).toBe(0)
  s.day++
  settleConsumption(s,0)
  expect(s.counters.shortages).toBe(s.population)
  expect(s.gold-gold).toBe(2)
})
it('matches available workers and pays only worked shifts',()=>{
  const s=scenario('jobs'), v=new Valley(s)
  const count=()=>Object.values(s.residents).filter(p=>p.profession).length
  const before=count()
  assignCareers(v)
  expect(count()).toBeGreaterThan(before)
  const day=scenario('payday')
  const game=new Valley(day)
  game.setSpeed(1)
  game.nextDay()
  expect(Object.values(day.residents).some(p=>p.account!.lastWage>0)).toBe(true)
})
it('checks affordability, transfers title and address once',()=>{
  for(const id of ['poor','buyer'] as const){
    const s=scenario(id),v=new Valley(s), house=s.buildings.find(b=>b.forSale)!
    const price=listingPrice(s,house), a=s.residents.mira.account!, before=a.savings
    autonomousDay(v)
    if(id==='poor'){expect(house.owner).toBeUndefined();expect(a.savings).toBe(before);continue}
    expect(house.owner).toBe('mira')
    expect(s.homes.mira).toBe(house.uid)
    expect(a.savings).toBeGreaterThanOrEqual(reserve(s.residents.mira))
    expect(purchase(s,'mira',house)).toBe(false)
    expect(before-a.savings).toBe(price)
    expect(s.counters.homeSales).toBe(1)
  }
})
it('uses escrow, real depot pickup and crew work through a reload',()=>{
  const s=scenario('commission'), v=new Valley(s), gold=s.gold
  autonomousDay(v)
  expect(s.gold).toBe(gold)
  const house=s.buildings.find(b=>b.owner==='nora')!
  expect(house.construction?.progress).toBe(0)
  expect(s.residents.nora.account!.savings).toBeLessThan(1500)
  v.setSpeed(1)
  for(let i=0;i<600 && !house.construction?.delivered;i++) v.tick(MINUTE_MS)
  expect(house.construction?.delivered).toBe(true)
  const r=decodeSave(encodeSave(s,true)).state, game=new Valley(r)
  const project=r.buildings.find(b=>b.uid===house.uid)!
  game.setSpeed(1)
  for(let i=0;i<4*1440 && project.construction;i++) game.tick(MINUTE_MS)
  expect(project.construction).toBeUndefined()
  expect(r.homes.nora).toBe(project.uid)
  expect(r.buildings.filter(b=>b.owner==='nora')).toHaveLength(1)
  expect(Object.values(r.residents).some(p=>p.account?.sources?.escrow || r.counters.privatePay)).toBe(true)
})
it('does not demote old officials or promote before actual breakthroughs',()=>{
  for(const rank of titles.slice(2)) expect(rank.population).toBe(STAGE_LIMITS[rank.stage-1])
  const s=scenario('stageGate')
  expect(leadership(s).milestones.filter(m=>!m.met).map(m=>m.key)).toEqual(['stage'])
  expect(appoint(s).ok).toBe(false)
  expect(setPolicy(s,'paving',prosperity(s).score).ok).toBe(true)
  expect(promotion(s)).toBe(3)
  expect(appoint(s).ok).toBe(true)
  const old=scenario('start')
  old.rank=3
  delete old.residents.mira.account
  const r=decodeSave(encodeSave(old)).state
  expect(r.rank).toBe(3)
  expect(r.residents.mira.account?.savings).toBe(0)
})

it('keeps grandfathered town and city mayors and enforces the next office after reloading',()=>{
  for(const rank of [2,3]){
    const old=scenario(rank===2?'village':'town')
    old.rank=rank
    const s=decodeSave(encodeSave(old)).state
    const before=s.governance.points
    expect(s.rank).toBe(rank)
    expect(appoint(s).ok).toBe(false)
    expect(s.governance.points).toBe(before)
    expect(s.rank).toBe(rank)
  }
})
it('requires both the named stage and population for the town and city offices',()=>{
  for(const [index,stage,n] of [[2,2,200],[3,3,500]]){
    expect(titles[index]).toMatchObject({stage,population:n})
    const s=scenario(index===2?'office':'stageGate')
    const check=(key:string)=>leadership(s).milestones.find(g=>g.key===key)!.met
    s.stage=stage-1
    expect(check('stage')).toBe(false)
    expect(appoint(s).ok).toBe(false)
    s.stage=stage
    s.population=n-1
    expect(check('population')).toBe(false)
    expect(appoint(s).ok).toBe(false)
  }
})
