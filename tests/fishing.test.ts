import {it,expect} from 'vitest'
import {Valley,createState} from '../src/game/engine'
import {GENERATOR_VERSION} from '../src/game/generation'
import {getTile,isBlocked} from '../src/game/world'
import {scenario} from '../src/game/systems/scenarios'
import {MINUTE_MS} from '../src/game/systems/clock'
import {editZone,zoned,removeZone} from '../src/game/systems/zones'
import {applyPlan,pathSegment,quotePlan,straightSpan} from '../src/game/systems/planning'
import {fishCatch,fishZone,landing,waterKind} from '../src/game/systems/fishing'
import {decodeSave,encodeSave} from '../src/services/saves'

function fresh(){return new Valley(createState(undefined,undefined,undefined,GENERATOR_VERSION))}
it('preserves stocks on rezoning and seasons, rejects land',()=>{
  const v=new Valley(scenario('fisheries')),s=v.state
  const z=s.zones.find(z=>z.kind==='fishing')!,tile=z.bounds[0]
  const b=s.buildings.find(b=>b.kind==='fish-pier')!
  expect(editZone(s,'fishing',{x:63,y:63,width:1,height:1})).toBeUndefined()
  expect(zoned(s,tile.x,tile.y,'fishing')).toBe(true)
  const initial=fishZone(s,v.world,z)
  const spring=fishCatch(s,v.world,b,tile)
  expect(fishZone(s,v.world,z).count).toBe(initial.count-spring)
  removeZone(s,z.id)
  expect(landing(s,v.world,b)).toBeUndefined()
  const next=editZone(s,'fishing',tile)!
  expect(fishZone(s,v.world,next).count).toBe(initial.count-spring)
  s.day=85
  const winter=fishCatch(s,v.world,b,tile)
  expect(winter).toBeLessThan(spring)
  for(let i=0;i<100;i++)fishCatch(s,v.world,b,tile)
  expect(fishZone(s,v.world,next).count).toBe(0)
  s.day=114
  expect(fishZone(s,v.world,next).count).toBeGreaterThan(0)
})
it('commissions a pier, hires and pays real fishers, delivers and sells to households',()=>{
  const v=new Valley(scenario('fisheries')),s=v.state
  const b=s.buildings.find(b=>b.kind==='fish-pier')!
  console.log('project',s.player,b.x,b.y,landing(s,v.world,b))
  expect(b.construction).toBeTruthy()
  v.setSpeed(1)
  let hauled=false,landed=false,paid=0,sold=0,cash=0
  for(let i=0;i<1440*12;i+=5){
    const day=s.day
    v.tick(5*MINUTE_MS)
    if(Object.values(s.residents).some(p=>p.cargo.fish))hauled=true
    if(s.logistics.provenance.fish?.[b.uid])landed=true
    const u=s.units?.['site:'+b.uid]
    if(s.day!==day&&u){
      paid+=u.wages;cash+=u.income
      sold+=s.ledger.at(-1)?.production?.consumed.fish??0
    }
  }
  console.log({hauled,landed,paid,sold,cash,project:b.construction,fishers:Object.values(s.residents).filter(p=>p.profession==='fisher').length})
  expect(b.construction).toBeUndefined()
  expect(hauled&&landed).toBe(true)
  expect(Math.min(paid,sold,cash)).toBeGreaterThan(0)
  const saved=decodeSave(encodeSave(s,true)).state
  expect(saved.fisheries).toEqual(s.fisheries)
  expect(saved.units).toEqual(s.units)
})
it('accepts a river project, rejects sea and lake and preserves a saved deck',()=>{
  const v=fresh(),s=v.state
  const found=new Set<string>()
  for(let y=1;y<127;y++)for(let x=1;x<127;x++){
    if(getTile(v.world,x,y)!=='water'||getTile(v.world,x-1,y)==='water')continue
    let end=x
    while(end<127&&getTile(v.world,end,y)==='water')end++
    const path=pathSegment({x:x-1,y},{x:end,y})
    const kind=waterKind(v.world,x,y)!
    if(found.has(kind)||end>=127)continue
    const q=quotePlan(v,'road',path,'timber-deck')
    if(kind!=='river'){
      expect(q.outcome.ok).toBe(false)
      found.add(kind)
    }else if(q.outcome.ok){
      expect(applyPlan(v,'road',path,'timber-deck').ok).toBe(true)
      expect(isBlocked(v.world,s,x,y)).toBe(true)
      expect(decodeSave(encodeSave(s)).state.buildings.some(b=>b.bridge)).toBe(true)
      found.add(kind)
    }
  }
  expect(found.has('river')).toBe(true)
  for(const type of ['sea','lake'] as const){
    const w=v.world
    for(let x=30;x<=34;x++){
      w.tiles[30*128+x]=x===30||x===34?'grass':'water'
      w.surfaces![30*128+x]=type
    }
    const path=pathSegment({x:30,y:30},{x:34,y:30})
    expect(quotePlan(v,'road',path).bridges.invalid).toHaveLength(3)
    expect(applyPlan(v,'road',path,'timber-deck').ok).toBe(false)
  }
})

it('resumes farm work after two winters with real household debits',()=>{
  const v=fresh(),s=v.state
  s.autoManage=true
  let fed=0,spent=0
  const years=[0,0,0],harvest=[0,0,0],winterWages=[0,0]
  for(let day=1;day<=240;day++){
    const year=Math.floor((day-1)/112),d=(day-1)%112
    const farmers=Object.values(s.residents).filter(p=>p.profession==='farmer')
    while(s.day===day)v.tick(15*MINUTE_MS)
    const row=s.ledger.at(-1)!.production!
    if(d<28){
      years[year]+=farmers.reduce((n,p)=>n+(p.account?.lastWage??0),0)
      harvest[year]+=s.content.crops.reduce((n,c)=>n+(row.produced[c.product]??0),0)
    }
    if(d>=84)winterWages[year]+=farmers.reduce((n,p)=>n+(p.account?.lastWage??0),0)
    fed+=s.counters.rations;spent+=s.counters.mealCosts
    expect(s.counters.rations).toBe(Math.ceil(s.counters.meals/3))
    expect(Object.values(s.bag).every(n=>n>=0)).toBe(true)
  }
  console.log({years,harvest,winterWages,fed,spent})
  expect(winterWages).toEqual([0,0])
  expect(Math.min(...years,...harvest,fed,spent)).toBeGreaterThan(0)
},60000)

it('accepts a mixed shoreline, extends over land, and retains a reachable fishing spot',()=>{
  const v=fresh(),s=v.state,w=v.world
  for(let y=15;y<=28;y++)for(let x=15;x<=29;x++){
    w.props.delete(x+','+y)
    w.tiles[y*128+x]=x>=24+(y%2)?'water':'grass'
  }
  v.navigation.invalidate()
  const z=editZone(s,'fishing',{x:22,y:19,width:5,height:4})!
  expect(z).toBeDefined()
  expect(editZone(s,'fishing',{x:19,y:20,width:3,height:2},z.id)).toBeDefined()
  const pier={kind:'fish-pier',x:20,y:20}
  const bank=landing(s,w,pier)!
  expect(bank.point.x).toBe(23.5)
  expect(getTile(w,bank.water.x,bank.water.y)).toBe('water')
  expect(landing(s,w,{...pier,x:18})).toBeUndefined()
  expect(landing(s,w,{...pier,x:18,kind:'fisher-hut'})).toBeDefined()
  expect(editZone(s,'fishing',{x:24,y:19,width:3,height:4},z.id,true)).toBeUndefined()
  removeZone(s,z.id)
  expect(landing(s,w,pier)).toBeUndefined()
})
it('locks shaky drags to a straight bank-to-bank path and joins old roads',()=>{
  const v=fresh(),w=v.world,s=v.state
  for(let y=17;y<=23;y++){
    w.tiles[y*128+21]=y===17||y===23?'road':'water'
    w.surfaces![y*128+21]='river'
    w.props.delete('21,'+y)
  }
  v.navigation.invalidate()
  const a={x:21,y:17},b={x:21,y:23}
  const line=straightSpan(a,{x:22,y:23})
  expect(line).toEqual(pathSegment(a,b))
  expect(straightSpan(b,{x:20,y:17})).toEqual([...line].reverse())
  const bad=quotePlan(v,'road',[...line,{x:22,y:23}],'timber-deck')
  expect(bad.outcome.ok).toBe(false)
  expect(bad.cost).toBeGreaterThanOrEqual(0)
  const q=quotePlan(v,'road',line,'timber-deck')
  expect(q.cost).toBe(400)
  expect(q.materials).toMatchObject({wood:20,stone:10})
  expect(applyPlan(v,'road',line,'timber-deck').ok).toBe(true)
  expect(s.buildings.at(-1)?.construction).toBeDefined()
  expect(isBlocked(w,s,21,20)).toBe(true)
})
it('keeps farm exports out of the resident supply and posts no winter exports',()=>{
  const v=fresh(),s=v.state
  const before=s.bag.food
  v.nextDay()
  const production=s.ledger.at(-1)!.production!
  expect(production.exports.food).toBeGreaterThan(0)
  expect(s.bag.food).toBe(before+production.produced.food-production.exports.food-(production.consumed.food??0))
  s.day=85
  v.nextDay()
  expect(s.ledger.at(-1)!.production!.exports.food??0).toBe(0)
})
