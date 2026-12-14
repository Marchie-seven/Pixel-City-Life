import { expect, it } from 'vitest'
import { createState, Valley } from '../src/game/engine'
import { GENERATOR_VERSION } from '../src/game/generation'
import { MINUTE_MS } from '../src/game/systems/clock'
import { canSow, growthRate } from '../src/game/systems/fieldClimate'
import { grow } from '../src/game/systems/farming'
import { applyPlan } from '../src/game/systems/planning'
import { editZone } from '../src/game/systems/zones'
import { triggerEvent } from '../src/game/systems/narrative'
import { forecastTown } from '../src/game/systems/economy'
import { attachDebugRules } from '../src/game/systems/debugRules'
import { DeveloperTools } from '../src/game/systems/developer'
import { decodeSave, encodeSave } from '../src/services/saves'

const fresh = () => new Valley(createState(undefined, undefined, undefined, GENERATOR_VERSION))
const point = { x:61, y:66 }
const bed = '61,66'
function field(day:number) {
  const v = fresh(), s = v.state
  s.day = day
  s.minute = 540
  s.tutorial.status = 'skipped'
  Object.assign(s.player,{x:61.5,y:65.5})
  return v
}

it('charges once, saves fractional summer growth and harvests without multiplying seed returns', () => {
  const v=field(29), s=v.state
  s.selectedCrop='wheat'
  const seeds=s.bag['wheat-seed']
  expect(v.useTool('seeds',point).ok).toBe(true)
  expect(s.bag['wheat-seed']).toBe(seeds-1)
  expect(v.useTool('water',point).ok).toBe(true)
  v.nextDay()
  expect(s.plots[bed].growth).toBe(1.5)
  const loaded = new Valley(decodeSave(encodeSave(s)).state)
  expect(loaded.state.plots[bed].growth).toBe(1.5)
  if (!loaded.state.plots[bed].watered) expect(loaded.useTool('water',point).ok).toBe(true)
  loaded.nextDay()
  expect(loaded.state.plots[bed].growth).toBe(3)
  expect(loaded.useTool('sickle',point).ok).toBe(true)
  expect(loaded.state.bag.wheat).toBe(4)
  expect(loaded.state.bag['wheat-seed']).toBe(seeds)
  expect(loaded.useTool('sickle',point).ok).toBe(false)
})
it.each([[1,1,4],[29,1.5,4],[57,1,5],[85,0,4]])('rates and actual harvest on day %i',(day,rate,yieldCount)=>{
  const v=field(day), s=v.state, plot=s.plots[bed]
  Object.assign(plot,{crop:'wheat',watered:true})
  grow(s)
  expect(plot.growth).toBe(rate)
  plot.growth=3
  const seed=s.bag['wheat-seed']
  expect(v.useTool('sickle',point).ok).toBe(true)
  expect(s.bag.wheat).toBe(yieldCount)
  expect(s.bag['wheat-seed']).toBe(seed+1)
})
it('keeps old crops on season boundaries, blocks ordinary winter seeds and resumes in spring',()=>{
  const v=field(84), s=v.state
  s.selectedCrop='turnip'
  expect(v.useTool('seeds',point).ok).toBe(true)
  expect(v.useTool('water',point).ok).toBe(true)
  v.nextDay()
  const before=s.bag['turnip-seed']
  const empty={x:61,y:67}
  expect(v.useTool('seeds',empty).ok).toBe(false)
  expect(applyPlan(v,'plant',[empty]).ok).toBe(false)
  expect(s.bag['turnip-seed']).toBe(before)
  const kale=s.content.crops.find(c=>c.id==='kale')!
  expect(canSow(kale,85)).toBe(true)
  expect(growthRate(kale,85)).toBe(1)
  for(let i=0;i<28;i++){
    s.plots[bed].watered=true
    v.nextDay()
    expect(s.plots[bed]).toMatchObject({crop:'turnip',growth:1})
  }
  expect(s.day).toBe(113)
  if(!s.plots[bed].watered) expect(v.useTool('water',point).ok).toBe(true)
  v.nextDay()
  expect(s.plots[bed].growth).toBe(2)
})
it('credits autumn produce and just one seed to the worker, then keeps the bed dormant',()=>{
  const v=field(84), s=v.state
  s.zones=[]
  editZone(s,'agriculture',{...point,width:1,height:1})
  Object.assign(s.plots[bed],{crop:'wheat',growth:3,planted:56})
  expect(v.residents.assign('mira','farmer','cooperative').ok).toBe(true)
  v.tick(MINUTE_MS*350)
  expect(s.residents.mira.produced).toMatchObject({wheat:5,'wheat-seed':1})
  expect(s.production.produced.wheat).toBe(5)
  v.nextDay()
  const prior=s.plots[bed].growth
  v.tick(MINUTE_MS*720)
  expect(s.plots[bed].growth).toBe(prior)
  expect(s.production.produced.wheat).toBeUndefined()
})

it('switches precipitation on weather events, season selection and old winter saves',()=>{
  const v=field(85), s=v.state
  expect(triggerEvent(s,'storm').ok).toBe(true)
  expect(s.weather).toBe('Snow')
  expect(s.plots[bed].watered).toBe(false)
  const legacy=encodeSave(s)
  legacy.state.weather='Rain'
  expect(decodeSave(legacy).state.weather).toBe('Snow')
  attachDebugRules(s)
  const dev=new DeveloperTools(v)
  expect(dev.season('Spring').ok).toBe(true)
  expect(s.weather).toBe('Rain')
  expect(dev.season('Winter').ok).toBe(true)
  expect(s.weather).toBe('Snow')
})
it('rests a real farmer without wages and resumes paid work after winter',()=>{
  const v=field(112), s=v.state
  // Isolate the empty bed: the default district also has two harvestable turnips.
  s.zones=[]
  editZone(s,'agriculture',{...point,width:1,height:1})
  expect(v.residents.assign('mira','farmer','cooperative').ok).toBe(true)
  const farmer=s.residents.mira
  const seeds=s.bag['turnip-seed']
  const op=forecastTown(s).operations.find(row=>row.source==='cooperative')
  expect(op).toMatchObject({output:{},income:0,expenses:16})
  v.tick(MINUTE_MS*150)
  expect(v.residents.farms.issue('mira')).toBe('winter')
  expect(s.plots[bed].crop).toBeUndefined()
  expect(s.bag['turnip-seed']).toBe(seeds)
  v.nextDay()
  expect(farmer.account!.lastWage).toBe(0)
  v.tick(MINUTE_MS*600)
  expect(s.plots[bed].crop).toBe('turnip')
  expect(s.bag['turnip-seed']).toBe(seeds-1)
  expect(farmer.account!.workedMinutes).toBeGreaterThan(0)
  v.nextDay()
  expect(farmer.account!.lastWage).toBeGreaterThan(0)
})
it('runs a hands-off year and a week of recovery with actual payroll and no grants',()=>{
  const v=fresh(), s=v.state
  s.autoManage=true
  const records=[]
  while(s.day<=119){
    const start=s.day
    while(start===s.day) v.tick(5*MINUTE_MS)
    if([28,56,84,112,119].includes(start)){
      const people=Object.values(s.residents)
      records.push({day:start,pop:s.population,jobs:people.filter(p=>p.profession).length,food:s.bag.food??0,gold:s.gold,
        debt:Object.values(s.units??{}).reduce((n,u)=>n+u.debt,0),farm:s.ledger.at(-1)!.production?.produced.food??0})
      expect(people).toHaveLength(s.population)
      expect(Object.values(s.bag).every(n=>n>=0)).toBe(true)
      expect(decodeSave(encodeSave(s)).state.gold).toBe(s.gold)
    }
  }
  console.log(JSON.stringify(records))
  expect(records[3].farm).toBe(0)
  expect(records[4].farm).toBeGreaterThan(0)
  expect(records[4].jobs).toBeGreaterThan(0)
  expect(s.gold).toBeGreaterThan(0)
},60000)
