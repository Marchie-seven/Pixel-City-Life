import {it,expect} from 'vitest'
import {createState,Valley} from '../src/game/engine'
import {scenario} from '../src/game/systems/scenarios'
import {MINUTE_MS} from '../src/game/systems/clock'
import {employmentReport} from '../src/game/systems/employment'
import {editZone} from '../src/game/systems/zones'
import {openUnits,recipeOrder} from '../src/game/systems/operations'
import {empty,hiringPlan} from '../src/game/systems/payroll'
import {creditLabor,settleWages} from '../src/game/systems/residentEconomy'
import {tagStock} from '../src/game/systems/supply'
import {decodeSave,encodeSave} from '../src/services/saves'

it('reserves first-shift payroll for a farm once and never pays for vacant seats',()=>{
  const v=new Valley(createState()),s=v.state
  const site=s.buildings.find(b=>b.uid==='cooperative')!
  const ids=['mira','nora','oren']
  const gold=s.gold
  const capacity=()=>employmentReport(v).sites.get(site.uid)!.capacity
  expect(capacity()).toBe(4)
  expect(v.residents.assignBatch(ids,'farmer',site.uid).ok).toBe(true)
  expect(s.gold).toBe(gold)
  for(const id of ids)creditLabor(s.residents[id],180)
  settleWages(s,0)
  const farm=s.units!['site:cooperative']
  expect(farm.wages).toBe(30)
  expect(farm.startup).toBe(farm.wages)
  expect(s.gold).toBe(gold-farm.wages)
  settleWages(s,0)
  expect(s.gold).toBe(gold-30)
  expect(hiringPlan(s).available(site,'farmer')).toBe(0)
  s.day++
  settleWages(s,0)
  expect(farm.startup).toBe(0)
  expect(s.gold).toBe(gold-30)
})

function press(){
  const s=createState()
  s.content.buildings.push({...s.content.buildings.find(d=>d.id==='workshop')!,
    id:'test-press',operation:'recipe',minTraining:1,requiresRoad:true,width:2,height:2,
    jobs:2,price:700,input:{wheat:1},output:{bread:2},upkeep:2,stage:0,batchMinutes:60})
  const b={uid:'press',kind:'test-press',x:82,y:72,level:1,condition:100}
  s.buildings.push(b)
  const v=new Valley(s)
  v.world.tiles.fill('grass');v.world.props.clear()
  s.zones=[]
  editZone(s,'industry',{x:80,y:70,width:8,height:8})
  s.autoManage=false
  v.refresh()
  return {v,s,b,u:s.units!['site:press'],d:s.content.buildings.find(d=>d.id===b.kind)!}
}
it('uses one hiring assessment for a configured test industry, including disconnected candidates',()=>{
  const {v,s,b,u}=press()
  const reason=()=>v.residents.inspect(b,'artisan',['mira']).reason
  const report=()=>employmentReport(v).sites.get(b.uid)!
  expect(reason()).toBe('road')
  expect(report().reason).toBe('road')
  v.world.tiles[74*128+82]='road'
  delete s.bag.wheat
  expect(reason()).toBe('unavailable')
  s.bag.wheat=5
  s.residents.mira.training=0
  expect(reason()).toBe('qualification')
  s.residents.mira.training=1
  expect(report().extra).toBe(2)
  u.balance=0
  expect(reason()).toBe('budget')
  expect(report().extra).toBe(0)
  expect(v.residents.assign('mira','artisan',b.uid).ok).toBe(false)
  u.balance=140
  for(let y=0;y<128;y++)v.world.tiles[y*128+76]='water'
  v.navigation.invalidate()
  expect(reason()).toBe('unreachable')
})
it('runs a temporary worker recipe, pays its supplier once and bills no failed order',()=>{
  const {v,s,b,d,u}=press()
  v.world.tiles[74*128+82]='road'
  s.residents.mira.training=1
  s.bag.wheat=10
  const supplier=s.units!['site:cooperative']??=empty()
  tagStock(s,'cooperative',{wheat:10})
  const cash=u.balance,prior=supplier.balance
  expect(recipeOrder(s,b,{...d,input:{wheat:11}},true)).toBe(false)
  expect(u.balance).toBe(cash)
  expect(v.residents.assign('mira','artisan',b.uid).ok).toBe(true)
  v.setSpeed(1)
  for(let i=0;i<140&&!s.production.industries.press?.batches;i++)v.tick(5*MINUTE_MS)
  expect(s.production.industries.press?.produced.bread).toBe(2)
  expect(s.bag.wheat).toBe(9)
  expect(u.balance).toBe(cash-1)
  expect(supplier.balance).toBe(prior+1)
  expect(s.production.industries.cooperative.direct).toBe(1)
  expect(decodeSave(encodeSave(s)).state.units).toEqual(s.units)
})
it('keeps an unstaffed pier solvent, migrates a stranded legacy account once and opens for real hires',()=>{
  const v=new Valley(scenario('fisheries')),s=v.state
  s.autoManage=false;v.setSpeed(1)
  const b=s.buildings.find(b=>b.kind==='fish-pier')!
  const key='site:'+b.uid
  while(s.day<25)v.tick(5*MINUTE_MS)
  expect(s.units![key].balance).toBe(80)
  expect(employmentReport(v).sites.get(b.uid)!.extra).toBeGreaterThan(0)
  s.units![key]=empty()
  const gold=s.gold
  const restored=new Valley(decodeSave(encodeSave(s)).state)
  const r=restored.state
  openUnits(r)
  expect(r.gold).toBe(gold-80)
  expect(r.units![key].balance).toBe(80)
  r.autoManage=true;restored.setSpeed(1)
  while(r.day<33)restored.tick(5*MINUTE_MS)
  expect(r.ledger.some(day=>(day.production?.industries[b.uid]?.produced.fish??0)>0)).toBe(true)
  expect(r.units![key].days).toBeGreaterThan(0)
},30000)
