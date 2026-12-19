import {it,expect} from 'vitest'
import {Valley,createState} from '../src/game/engine'
import {requests,decide} from '../src/game/systems/recovery'
import {serviceLoan} from '../src/game/systems/loans'
import {empty,hiringPlan} from '../src/game/systems/payroll'
import {MINUTE_MS} from '../src/game/systems/clock'
import {scenario} from '../src/game/systems/scenarios'
import {attachDebugRules} from '../src/game/systems/debugRules'
import {applyPlan,quotePlan,pathSegment} from '../src/game/systems/planning'
import {roadType,roadMask} from '../src/game/world'
import {decodeSave,encodeSave} from '../src/services/saves'
import {employmentReport} from '../src/game/systems/employment'
import {tagStock} from '../src/game/systems/supply'
import {settle,updateBag} from '../src/game/systems/economy'

it('funds a stalled pier, hires, catches, sells, repays once and persists principal',()=>{
  const v=new Valley(scenario('fisheries')),s=v.state
  const b=s.buildings.find(b=>b.kind==='fish-pier')!
  v.setSpeed(1);s.autoManage=false
  while(s.day<5)v.tick(5*MINUTE_MS)
  const u=s.units!['site:'+b.uid]
  // An exhausted account with an already used opening advance.
  u.balance=0
  expect(hiringPlan(s).available(b,'fisher')).toBe(0)
  const before=s.gold
  const amount=requests(s).get(b.uid)!.gap
  s.gold=amount-1
  expect(decide(s,b.uid,amount,true)).toBe(false)
  s.gold=before
  expect(decide(s,b.uid,amount-1,true)).toBe(false)
  for(const invalid of [-1,0,1.5,Infinity,301])expect(decide(s,b.uid,invalid,true)).toBe(false)
  expect(decide(s,b.uid,amount,true)).toBe(true)
  expect(decide(s,b.uid,amount,true)).toBe(false)
  expect(s.gold).toBe(before-amount)
  expect(u.balance).toBe(amount)
  expect(v.manage(b.uid,'remove').ok).toBe(false)
  s.autoManage=true
  while(s.day<22)v.tick(5*MINUTE_MS)
  expect(u.loan!.payments.length).toBeGreaterThan(0)
  expect(u.loan!.payments.reduce((n,p)=>n+p.amount,0)+u.loan!.remaining).toBe(amount)
  expect(s.ledger.some(r=>r.production?.industries[b.uid]?.produced.fish)).toBe(true)
  expect(decodeSave(encodeSave(s)).state.units!['site:'+b.uid]).toEqual(u)
},30000)

it('protects arrears, never books principal as revenue and sells stored goods during a pause',()=>{
  const s=createState(),v=new Valley(s)
  const b=s.buildings.find(b=>b.uid==='cooperative')!
  const u=(s.units??={})['site:cooperative']=empty()
  const amount=requests(s).get(b.uid)!.gap
  expect(decide(s,b.uid,amount,true)).toBe(true)
  b.suspended=true
  expect(employmentReport(v).sites.get(b.uid)?.reason).toBe('inactive')
  updateBag(s,{wheat:8},'production',b.uid)
  tagStock(s,b.uid,{wheat:8})
  settle(s)
  expect(u.income).toBeGreaterThan(0)
  expect(s.bag.wheat??0).toBeLessThan(8)
  expect(u.loan!.remaining).toBe(amount)
  u.debt=1;s.day++
  serviceLoan(s,u)
  expect(u.loan!.remaining).toBe(amount)
  u.debt=0;s.day++
  const gross=s.gold+u.balance,income=u.income
  serviceLoan(s,u)
  const left=u.loan!.remaining
  expect(left).toBeLessThan(amount)
  serviceLoan(s,u)
  expect(u.loan!.remaining).toBe(left)
  expect(u.income).toBe(income)
  expect(s.gold+u.balance).toBe(gross)
})

it('an idle guild builder seeks a real vacancy after ten settlements, preserving training and manual locks',()=>{
  const v=new Valley(createState(undefined,undefined,undefined,2)),s=v.state
  s.autoManage=true
  for(const [id,p] of Object.entries(s.residents))p.manualJob=id!=='theo'
  const p=s.residents.theo
  p.training=1
  expect(p.profession).toBe('builder')
  v.setSpeed(1)
  while(s.day<11)v.tick(5*MINUTE_MS)
  expect(s.residents.oren.profession).toBe('builder')
  expect(p.previousJobs?.at(-1)).toEqual({role:'builder',day:11})
  expect(p.profession).toBeTruthy()
  expect(p.profession).not.toBe('builder')
  expect(p.training).toBeGreaterThanOrEqual(1)
  expect(p.career?.reason).toBe('idle')
  expect(decodeSave(encodeSave(s)).state.residents.theo.previousJobs).toEqual(p.previousJobs)
})

function avenue(){
  const v=new Valley(createState(undefined,undefined,undefined,2))
  const path=[...pathSegment({x:73,y:62},{x:76,y:62}),{x:76,y:61},{x:76,y:60}]
  for(let y=59;y<=64;y++)for(let x=72;x<79;x++){
    v.world.tiles[y*128+x]='grass'
    v.world.props.delete(x+','+y)
  }
  for(const p of path)v.world.tiles[p.y*128+p.x]='road'
  v.navigation.invalidate()
  return {v,path,s:v.state}
}
it('widens an outer bend through actual road orders, leaving the original road usable',()=>{
  const {v,s,path}=avenue()
  const q=quotePlan(v,'road',path,'wide-right')
  expect(q.effective).toHaveLength(8)
  expect(q.outcome.ok).toBe(true)
  const cash=s.gold
  expect(applyPlan(v,'road',path,'wide-right').ok).toBe(true)
  expect(s.gold).toBe(cash-q.cost)
  expect(roadType(v.world,s,74,62)).toBe('dirt')
  expect(roadType(v.world,s,74,63)).toBeUndefined()
  expect(s.buildings.filter(b=>b.kind==='road'&&b.construction).length).toBe(8)
  v.setSpeed(1)
  for(let i=0;i<3500&&s.buildings.some(b=>b.construction);i++)v.tick(5*MINUTE_MS)
  expect(roadMask(v.world,s,74,63)&11).toBe(11)
  for(const p of q.effective)expect(roadType(v.world,s,p.x,p.y)).toBe('dirt')
  expect(v.navigation.canReach({x:73,y:63},{x:77,y:60})).toBe(true)
  expect(decodeSave(encodeSave(s)).state.buildings).toEqual(s.buildings)
},30000)
it('keeps the bridge deck single and lets residents use the new right lane',()=>{
  const {v,s}=avenue()
  const path=pathSegment({x:72,y:62},{x:79,y:62})
  for(const p of path)v.world.tiles[p.y*128+p.x]='road'
  v.world.tiles[62*128+79]='bridge'
  v.world.tiles[63*128+79]='water'
  attachDebugRules(s).switches.instantBuild=true
  v.navigation.invalidate()
  expect(applyPlan(v,'road',path,'wide-right').ok).toBe(true)
  expect(roadType(v.world,s,79,62)).toBe('bridge')
  expect(roadType(v.world,s,79,63)).toBeUndefined()
  expect(v.navigation.route(path[0],path.at(-1)!).some(p=>Math.floor(p.y)===63)).toBe(true)
  expect(v.navigation.route(path.at(-1)!,path[0]).every(p=>Math.floor(p.y)===62)).toBe(true)
})
it('rejects water and disconnected selections, supports the other side and instant test construction',()=>{
  const {s,v,path}=avenue()
  v.world.tiles[63*128+74]='water'
  expect(applyPlan(v,'road',path,'wide-right').ok).toBe(false)
  expect(applyPlan(v,'road',[path[0],path[3]],'wide-left').ok).toBe(false)
  attachDebugRules(s).switches.instantBuild=true
  expect(applyPlan(v,'road',path,'wide-left').ok).toBe(true)
  expect(roadType(v.world,s,74,61)).toBe('dirt')
})

it('prices the union of bends, discounts crossings and refuses obstructed strips atomically',()=>{
  const {v,s,path}=avenue()
  for(const p of path)v.world.tiles[128*p.y+p.x]='grass'
  for(const [kind,n] of [['road',6],['dirt-2',14],['dirt-3',18]] as const){
    const q=quotePlan(v,'road',path,kind)
    expect(q.effective).toHaveLength(n)
    expect(q.cost).toBe(26*n)
    expect(q.materials.stone).toBe(n)
  }
  v.world.tiles[128*62+75]='road'
  v.world.tiles[128*63+75]='water'
  const before=s.gold
  expect(applyPlan(v,'road',path,'dirt-3').ok).toBe(false)
  expect(s.gold).toBe(before)
  v.world.tiles[128*63+75]='grass'
  expect(applyPlan(v,'road',path,'dirt-3').ok).toBe(true)
  expect(s.gold).toBe(before-17*26)
  expect(s.buildings.filter(b=>b.widened&&b.construction)).toHaveLength(17)
})

it('three-wide instant mode charges each new tile once and saves every lane',()=>{
  const {v,s}=avenue()
  const path=pathSegment({x:73,y:62},{x:76,y:62})
  attachDebugRules(s).switches.instantBuild=true
  // The existing bend at (76,61) also occupies one of the two outer strips.
  expect(roadType(v.world,s,76,61)).toBe('dirt')
  const gold=s.gold,stone=s.bag.stone
  expect(applyPlan(v,'road',path,'dirt-3').ok).toBe(true)
  expect(applyPlan(v,'road',path,'dirt-3').ok).toBe(false)
  expect(s.gold).toBe(gold-7*26)
  expect(s.bag.stone).toBe(stone-7)
  const saved=decodeSave(encodeSave(s)).state.buildings.filter(b=>b.widened)
  expect(saved).toHaveLength(7)
  expect(saved.every(b=>!b.construction)).toBe(true)
})
