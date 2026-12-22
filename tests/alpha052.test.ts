import {it,expect} from 'vitest'
import {createState,Valley} from '../src/game/engine'
import {takeOffice} from '../src/game/systems/settlement'
import {applyPlan,quotePlan,traceRoad,pathSegment} from '../src/game/systems/planning'
import {buildingAt,canStand,roadType} from '../src/game/world'
import {decodeSave,encodeSave} from '../src/services/saves'
import {MINUTE_MS} from '../src/game/systems/clock'
import {editZone} from '../src/game/systems/zones'
import {autonomousDay} from '../src/game/systems/automation'
import {advanceConstruction} from '../src/game/systems/construction'
import {employmentReport} from '../src/game/systems/employment'
import {settleWages} from '../src/game/systems/residentEconomy'
import {scenario} from '../src/game/systems/scenarios'
import {attachDebugRules} from '../src/game/systems/debugRules'

function fixture(){
 const s=createState(undefined,undefined,undefined,7)
 s.stage=2;s.rank=2;s.gold=28000;s.bag={wood:100,stone:80,food:50,brick:30}
 s.research.unlocked=['education','construction','transport']
 const v=new Valley(s)
 v.world.tiles.fill('grass');v.world.props.clear();s.zones=[]
 return v
}
function tick(v:Valley,n:number){for(let i=0;i<n;i+=5)v.tick(5*MINUTE_MS)}
const round=(v:Valley)=>new Valley(decodeSave(encodeSave(v.state)).state)
it('archives the entire original town exactly once and loads the new district',()=>{
 const a=scenario('office')
 a.rank=2;a.departing=true
 const s=takeOffice(decodeSave(encodeSave(a)).state)
 const v=round(new Valley(s))
 expect(v.state.seed).not.toBe(a.seed)
 expect(v.state.village?.buildings).toEqual(a.buildings)
 expect(v.state.village?.residents).toEqual(a.residents)
 expect(v.state.village?.homes).toEqual(a.homes)
 expect(v.state.quests).toEqual(a.quests)
 expect(v.state.rank).toBe(2)
 expect(v.state.population).toBe(200)
 expect(Object.keys(v.state.homes)).toHaveLength(200)
 expect(canStand(v.world,v.state,s.player.x,s.player.y)).toBe(true)
 expect(v.transport.connections().some(c=>c.route)).toBe(true)
 expect(()=>takeOffice(v.state)).toThrow()
 expect(round(v).state.village?.gold).toBe(a.gold)
})
it('connects both lanes at each frontage to the square without overlapping lots',()=>{
 const a=scenario('office')
 a.rank=2;a.departing=true
 const v=round(new Valley(takeOffice(a))),s=v.state
 for(const b of s.buildings){
  const d=s.content.buildings.find(def=>def.id===b.kind)!
  for(let x=b.x;x<b.x+d.width;x++)for(let y=b.y;y<b.y+d.height;y++)
   expect(buildingAt(s,x,y)?.uid,b.kind).toBe(b.uid)
  if(d.art==='road'||b.kind==='park'||(b.kind.startsWith('town-rail-')&&b.kind!=='town-rail-station'))continue
  const x=b.x+Math.floor(d.width/2)
  for(const y of [b.y+d.height,b.y+d.height+1]){
   expect(roadType(v.world,s,x,y),b.kind).toBeTruthy()
   expect(canStand(v.world,s,x+.5,y+.5),b.kind).toBe(true)
   expect(v.navigation.canReach(s.player,{x:x+.5,y:y+.5}),b.kind).toBe(true)
  }
 }
})
for(const seed of ['Alder-Harbour9','other'])it('keeps the station approach and both platform paths open for '+seed,()=>{
 const a=scenario('office')
 a.seed=seed;a.rank=2;a.departing=true
 const v=round(new Valley(takeOffice(a))),s=v.state
 const station=s.buildings.find(b=>b.kind==='town-rail-station')!
 const {x,y}=station
 expect(s.buildings.filter(b=>b.kind==='town-rail-track')).toHaveLength(4)
 expect(s.buildings.filter(b=>b.kind==='town-rail-platform')).toHaveLength(3)
 for(let dx=-15;dx<10;dx++){
  expect(buildingAt(s,x+dx,y-3)?.kind).toBe(dx<5?'town-rail-track':'town-rail-end')
  expect(canStand(v.world,s,x+dx+.5,y-2.5)).toBe(false)
 }
 for(const dx of [-1.5,6.5]){
  for(let dy=-2;dy<=4;dy++)expect(canStand(v.world,s,x+dx,y+dy+.5)).toBe(true)
  expect(v.navigation.canReach(s.player,{x:x+dx,y:y-1.5})).toBe(true)
 }
 expect(canStand(v.world,s,x+2.5,y+2.5)).toBe(false)
 expect(v.placement('town-lamps',x-14,y-3,true)).toMatchObject({ok:false})
 expect(v.manage(station.uid,'remove').ok).toBe(false)
 expect(v.manage(station.uid,'upgrade').ok).toBe(false)
 expect(v.build(station.kind,90,80).ok).toBe(false)
})
it('preserves the earlier alpha.2 clinic footprint and jobs beside a road',()=>{
 const s=fixture().state,d=s.content.buildings.find(b=>b.id==='town-infirmary')!
 Object.assign(d,{width:4,height:3})
 s.buildings.push({uid:'clinic',kind:d.id,x:80,y:80,level:1,condition:100},{uid:'street',x:84,y:80,kind:'road',condition:100,level:1})
 const n=decodeSave(encodeSave(s)).state
 const old=buildingAt(n,83,82)!
 expect(old.uid).toBe('clinic')
 expect(n.content.buildings.find(b=>b.id===old.kind)).toMatchObject({width:4,height:3,jobs:d.jobs})
 expect(buildingAt(n,84,80)?.uid).toBe('street')
 expect(decodeSave(encodeSave(n)).state.buildings).toEqual(n.buildings)
})
it('keeps a rotated legacy building next to a road without expanding into it',()=>{
 const s=fixture().state,d=s.content.buildings.find(b=>b.id==='town-infirmary')!
 Object.assign(d,{width:3,height:2,jobs:0})
 s.buildings.push({uid:'old',kind:d.id,x:80,y:80,orientation:1,level:1,condition:100},{uid:'street',x:82,y:80,kind:'road',condition:100,level:1})
 const n=decodeSave(encodeSave(s)).state
 expect(buildingAt(n,81,82)?.uid).toBe('old')
 expect(buildingAt(n,82,80)?.uid).toBe('street')
 expect(n.content.buildings.find(b=>b.id===d.id)?.width).toBe(5)
 expect(decodeSave(encodeSave(n)).state.buildings).toEqual(n.buildings)
})
for(const kind of ['town-lamps','brick-road','stone-road','road'])it(kind+' bills only the final drag and persists the commissioned surface',()=>{
 const v=fixture(),s=v.state, p=pathSegment({x:72,y:67},{x:79,y:67}),short=traceRoad(p,p[2])
 const gold=s.gold,d=s.content.buildings.find(b=>b.id===kind)!
 expect(quotePlan(v,'road',p,kind+':2').cost).toBe(16*d.price)
 expect(quotePlan(v,'road',short,kind+':2').cost).toBe(6*d.price)
 expect(s.gold).toBe(gold)
 s.gold=1;expect(applyPlan(v,'road',short,kind).ok).toBe(false)
 s.gold=gold
 expect(applyPlan(v,'road',short,kind).ok).toBe(true)
 expect(applyPlan(v,'road',short,kind).ok).toBe(false)
 expect(s.gold).toBe(gold-3*d.price)
 expect(roadType(v.world,s,72,67)).toBeUndefined()
 const c=s.buildings.at(-1)!
 expect(v.manage(c.uid,'remove').ok).toBe(true)
 expect(v.manage(c.uid,'remove').ok).toBe(false)
 expect(s.dayExpenses-s.dayIncome).toBe(2*d.price)
 const restored=round(v)
 expect(restored.state.gold).toBe(gold-2*d.price)
 tick(v,550)
 expect(roadType(v.world,s,72,67)).toBeTruthy()
 expect(s.gold).toBe(gold-2*d.price)
})
it('government buildings share a crew, never a debit, and cancellation refunds the unused fraction',()=>{
 const v=fixture(),s=v.state,gold=s.gold
 expect(v.build('town-terrace',80,80).ok).toBe(true)
 const b=s.buildings.at(-1)!
 expect(v.build('town-terrace',80,80).ok).toBe(false)
 expect(v.build('town-terrace',85,80).ok).toBe(true)
 expect(s.gold).toBe(gold-2440)
 advanceConstruction(s,b,b.construction!.required/2)
 const r=round(v)
 expect(r.manage(b.uid,'remove').ok).toBe(true)
 expect(r.state.gold).toBe(gold-1830)
 expect(round(r).state.gold).toBe(gold-1830)
 const debug=fixture()
 attachDebugRules(debug.state).switches.instantBuild=true
 expect(debug.build('town-terrace',80,80).ok).toBe(true)
 expect(debug.state.buildings.at(-1)?.construction).toBeUndefined()
})
it('charges the public budget for actual medical and school shifts and carries debt',()=>{
 const v=fixture(),s=v.state
 s.buildings.push({kind:'town-infirmary',uid:'care',x:68,y:72,level:1,condition:100},{kind:'town-academy',uid:'class',x:73,y:72,level:1,condition:100})
 editZone(s,'industry',{x:73,y:72,width:6,height:6});v.refresh()
 const patient=s.residents.nora
 patient.life={health:51,day:1,heated:true,fed:true,winter:false,spent:0}
 s.gold=1
 expect(v.residents.assign('mira','doctor','care').ok).toBe(false)
 s.gold=28000
 expect(v.residents.assign('mira','doctor','care').ok).toBe(true)
 expect(v.residents.assign('jun','teacher','class').ok).toBe(true)
 expect(employmentReport(v).sites.get('care')?.extra).toBe(2)
 expect(employmentReport(v).sites.get('class')?.extra).toBe(5)
 tick(v,540)
 expect(patient.life.health).toBeGreaterThan(51)
 expect(s.residents.jun.account!.workedMinutes).toBeGreaterThan(0)
 s.gold=0;settleWages(s,0)
 const r=round(v).state
 const account=r.units!['public:care']
 expect(account.debt).toBeGreaterThan(0)
 expect(r.units!['public:class'].debt).toBeGreaterThan(0)
 const debt=account.debt
 r.day++;r.gold=5000;settleWages(r,0)
 expect(account.history).toBe(debt);expect(account.debt).toBe(0)
 expect(r.gold).toBe(5000-r.counters.publicPay)
})
for(const buy of [true,false])it('saves real wages then '+(buy?'buys listed housing':'commissions a private home'),()=>{
 const v=fixture(),s=v.state
 s.buildings.push({kind:'town-academy',uid:'class',x:70,y:68,level:1,condition:100})
 editZone(s,'industry',{x:70,y:68,width:6,height:6});v.refresh()
 expect(v.residents.assign('mira','researcher','class').ok).toBe(true)
 const a=s.residents.mira.account!
 expect(a.savings).toBe(0)
 for(let i=0;i<45&&a.savings<880;i++){tick(v,560);v.nextDay()}
 expect(a.savings).toBeGreaterThan(790)
 s.bag['tool-kit']=8
 if(buy){
  expect(v.build('cottage',69,73).ok).toBe(true)
  const h=s.buildings.at(-1)!
  advanceConstruction(s,h,h.construction!.required);v.refresh();h.forSale=true
 }
 else{
  editZone(s,'housing',{x:64,y:73,width:2,height:2})
  v.world.tiles[75*128+64]='road'
 }
 const gold=s.gold, savings=a.savings
 s.autoManage=true;autonomousDay(v)
 const b=s.buildings.find(b=>b.owner==='mira')!
 expect(b).toBeDefined()
 expect(a.savings).toBeLessThan(savings)
 expect(s.gold).toBe(gold+(buy?savings-a.savings:0))
 const held=a.savings
 autonomousDay(v)
 expect(a.savings).toBe(held)
 if(!buy){
  expect(b.construction?.prepaid).toBe(true)
  expect(round(v).state.residents.mira.account!.savings).toBe(held)
  tick(v,560)
  expect(b.construction).toBeUndefined()
 }
 expect(round(v).state.homes.mira).toBe(b.uid)
},30000)

it('rejects unfunded private work and releases the owner escrow only once after reload',()=>{
 const v=fixture(),s=v.state
 editZone(s,'housing',{x:72,y:73,width:5,height:3})
 const order=(x:number)=>v.build('cottage',x,73,0,true,'mira')
 const a=s.residents.mira.account!
 expect(order(72).ok).toBe(false)
 a.savings=1600
 const before={...s.bag},gold=s.gold
 expect(order(72).ok).toBe(true)
 const uid=s.buildings.at(-1)!.uid,held=a.savings
 expect(held).toBeLessThan(1600)
 expect(order(75).ok).toBe(false)
 expect(a.savings).toBe(held)
 const restored=round(v)
 expect(restored.manage(uid,'remove').ok).toBe(true)
 expect(restored.manage(uid,'remove').ok).toBe(false)
 const after=round(restored).state
 expect(after.residents.mira.account!.savings).toBe(1600)
 expect(after.gold).toBe(gold)
 expect(after.bag).toEqual(before)
})
it('runs staffed industrial shifts on the new map with input bills, output and real wages',()=>{
 const a=scenario('office')
 a.rank=2;a.departing=true
 const v=round(new Valley(takeOffice(a))),s=v.state
 const works=s.buildings.filter(b=>s.content.buildings.find(d=>d.id===b.kind)?.operation==='recipe')
 expect(works).toHaveLength(4)
 const staff=Object.values(s.residents).filter(p=>p.profession)
 expect(staff.length).toBeGreaterThan(40)
 for(const b of works){
   expect(v.transport.connections().find(c=>c.building.uid===b.uid)?.route).toBeTruthy()
   expect(s.units!['site:'+b.uid].balance).toBe(150)
 }
 v.setSpeed(1)
 tick(v,760)
 v.nextDay()
 for(const b of works){
   const log=s.ledger.at(-1)!.production!.industries[b.uid]
   expect(log.batches,b.kind).toBeGreaterThan(0)
   expect(log.income).toBeGreaterThan(0)
   expect(log.purchases).toBeGreaterThan(0)
   expect(Object.keys(log.produced)).toHaveLength(1)
   expect(s.units!['site:'+b.uid].wages).toBeGreaterThan(0)
 }
 expect(round(v).state.village?.seed).toBe(a.seed)
},30000)

it('earns a private home from zero in the actual 200-person settlement and resumes the funded order',()=>{
 const original=createState()
 original.rank=2;original.departing=true;original.autoManage=true
 let v=new Valley(takeOffice(original))
 expect(Object.values(v.state.residents).every(p=>!p.account?.savings)).toBe(true)
 for(let day=0;day<24;day++){
   tick(v,670)
   v.nextDay()
   if(day===9)v=round(v)
   const order=v.state.buildings.find(b=>b.owner&&b.construction)
   if(!order?.owner)continue
   const owner=order.owner, account=v.state.residents[owner].account!
   expect(account.lifetimeWages).toBeGreaterThan(order.construction!.paid)
   expect(account.history?.filter(e=>e.kind==='commission')).toHaveLength(1)
   expect(v.state.homes[owner]).not.toBe(order.uid)
   const loaded=round(v)
   expect(loaded.state.residents[owner].account!.savings).toBe(account.savings)
   for(let i=0;i<3&&loaded.state.homes[owner]!==order.uid;i++){
     tick(loaded,670)
     loaded.nextDay()
   }
   const saved=round(loaded).state
   expect(saved.homes[owner]).toBe(order.uid)
   expect(saved.buildings.filter(b=>b.owner===owner)).toHaveLength(1)
   expect(saved.buildings.find(b=>b.uid===order.uid)?.construction).toBeUndefined()
   return
 }
 throw Error('no private commission')
},60000)

it('drops the cached paving site when cancellation restores a dirt road in its place',()=>{
 const v=fixture(),s=v.state,p={x:78,y:75}
 s.buildings.push({...p,kind:'road',uid:'old-path',level:1,condition:100})
 v.refresh()
 expect(applyPlan(v,'road',[p],'stone-road').ok).toBe(true)
 const paved=buildingAt(s,p.x,p.y)!
 expect(paved.construction?.overRoad).toBe(true)
 expect(v.manage(paved.uid,'remove').ok).toBe(true)
 expect(buildingAt(s,p.x,p.y)?.kind).toBe('road')
 expect(applyPlan(v,'road',[p],'stone-road').ok).toBe(true)
})
