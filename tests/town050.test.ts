import {expect,it} from 'vitest'
import {townPlans} from '../src/data/town'
import {createState,Valley} from '../src/game/engine'
import {GENERATOR_VERSION} from '../src/game/generation'
import {decodeSave,encodeSave} from '../src/services/saves'
import {advanceConstruction} from '../src/game/systems/construction'
import {MINUTE_MS} from '../src/game/systems/clock'
import {cityStats,storage} from '../src/game/systems/economy'
import {jobSites} from '../src/game/systems/residents'
import {addResidents} from '../src/game/systems/population'
import {homeCapacity} from '../src/game/systems/housing'
import {isBlocked} from '../src/game/world'
import {prosperity} from '../src/game/systems/prosperity'
import {editZone} from '../src/game/systems/zones'

function town(){
  const s=createState(undefined,undefined,undefined,GENERATOR_VERSION)
  s.rank=2;s.stage=2;s.gold=80000;s.research.unlocked=['education','construction','industry','agriculture']
  Object.assign(s.bag,{wood:80,stone:70,brick:34,food:45})
  s.production.produced.wood=50
  const v=new Valley(s)
  v.world.tiles.fill('grass');v.world.props.clear()
  s.zones=[]
  return v
}
it('adds missing plans once to a pre-town v11 slot and respects edited IDs',()=>{
  const s=town().state
  s.content.buildings=s.content.buildings.filter(b=>!b.id.startsWith('town-')||b.id==='town-flats')
  s.content.buildings.at(-1)!.price=3141
  delete s.content.translations
  const one=decodeSave(encodeSave(s)).state,two=decodeSave(encodeSave(one)).state
  expect(two.content.buildings.filter(b=>b.id.startsWith('town-'))).toHaveLength(13)
  expect(two.content.buildings.find(b=>b.id==='town-flats')?.price).toBe(3141)
  expect(two.content).toEqual(one.content)
  for(const k of ['worldVersion','seed','buildings','bag','gold','residents','homes','rank'] as const)expect(two[k]).toEqual(s[k])
})
it('requires appointment, prosperity and education independently',()=>{
  const v=town(),s=v.state
  s.rank=1
  for(const {def} of townPlans)expect(v.build(def.id,84,75).ok).toBe(false)
  s.rank=2;s.production.produced={};s.gold=3000;s.bag.food=1;s.research.unlocked=[]
  expect(prosperity(s).score).toBeLessThan(32)
  expect(v.placement('town-grocer',84,75).ok).toBe(true)
  expect(v.placement('town-council',84,75).ok).toBe(false)
  s.gold=80000;s.bag.food=90;s.production.produced.wood=50
  expect(prosperity(s).score).toBeGreaterThanOrEqual(45)
  expect(v.placement('town-academy',84,75).ok).toBe(false)
})
it('a real crew finishes row houses on the normal clock and residents move in',()=>{
  const v=new Valley(createState(undefined,undefined,undefined,GENERATOR_VERSION)),s=v.state
  s.rank=2;s.stage=2;s.bag.brick=5
  const lot=Array.from({length:400},(_,i)=>({x:50+i%20,y:52+Math.floor(i/20)})).find(p=>v.placement('town-terrace',p.x,p.y).ok)!
  expect(v.build('town-terrace',lot.x,lot.y).ok).toBe(true)
  const site=s.buildings.at(-1)!
  v.setSpeed(0);v.tick(200*MINUTE_MS)
  expect(site.construction?.progress).toBe(0)
  v.setSpeed(1)
  const maxTicks=Math.ceil(site.construction!.required/200)
  for(let i=0;i<maxTicks && site.construction;i++)v.tick(5*MINUTE_MS)
  expect(site.construction).toBeUndefined()
  addResidents(s,8);v.nextDay()
  expect(Object.values(s.homes)).toContain(site.uid)
},20000)
for(const {def:d} of townPlans)it(d.id+' commissions, persists, opens and accounts for work',()=>{
  const v=town(),s=v.state
  const stats=cityStats(s), cash=s.gold, space=storage(s)
  expect(v.build(d.id,84,75,1).ok).toBe(true)
  const b=s.buildings.at(-1)!
  expect(s.gold).toBe(cash-d.price)
  expect(cityStats(s).jobs).toBe(stats.jobs)
  expect(homeCapacity(s,b)).toBe(0)
  expect(storage(s)).toBe(space)
  const before={...s.bag}
  const material=Object.keys(d.materials)[0]
  s.bag[material]=0
  expect(advanceConstruction(s,b,1)).toBe('materials')
  s.bag[material]=before[material]
  expect(advanceConstruction(s,b,100)).toBe('work')
  expect(decodeSave(encodeSave(s)).state.buildings.at(-1)).toEqual(b)
  expect(advanceConstruction(s,b,b.construction!.required)).toBe('complete')
  v.refresh()
  for(const [id,n] of Object.entries(d.materials))expect(s.bag[id]??0).toBe(before[id]-n)
  expect(cityStats(s).jobs).toBe(stats.jobs+d.jobs)
  expect(cityStats(s).upkeep).toBe(stats.upkeep+d.upkeep)
  expect(cityStats(s).amenities).toBe(stats.amenities+d.amenity)
  expect(homeCapacity(s,b)).toBe(d.housing)
  if(d.art==='warehouse')expect(storage(s)).toBe(space+220)
  if(d.walkable)expect(isBlocked(v.world,s,b.x,b.y)).toBe(false)
  if(d.jobs){
    const role=d.operation==='recipe'?'artisan':d.art==='clinic'?'doctor':d.art==='market'?'merchant':d.art==='school'?'researcher':'hauler'
    editZone(s,d.art==='market'?'commerce':'industry',{x:82,y:73,width:9,height:9})
    expect(jobSites(s,role)).toContain(b)
    if(d.operation==='recipe'){
      s.bag.lumber=4
      s.buildings.push({kind:'road',uid:'lane',x:83,y:75,condition:100,level:1})
      v.refresh()
    }
    expect(v.residents.assign('mira',role,b.uid).ok).toBe(true)
  }
  if(d.art==='clinic'||d.art==='hall'){
    s.player.energy=30
    const service=d.art==='clinic'?'care':'grant'
    expect(v.visitFacility(b.uid,service).ok).toBe(true)
    expect(v.visitFacility(b.uid,service).ok).toBe(false)
  }
  v.nextDay()
  if(d.revenue)expect(s.ledger.at(-1)?.production?.industries[b.uid].income).toBeGreaterThan(0)
  expect(decodeSave(encodeSave(s)).state.buildings.find(site=>site.uid===b.uid)).toEqual(b)
})
