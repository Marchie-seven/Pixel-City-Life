import {it,expect} from 'vitest'
import {lab,templates} from '../src/game/systems/frontierLab'
import {decodeSave,encodeSave} from '../src/services/saves'
import {Valley,createState} from '../src/game/engine'
import {openFrontier,assumeOffice,checkArrival} from '../src/game/systems/frontier'
import {getTile,buildingAt,isBlocked} from '../src/game/world'
import {connected,createLine,freight,board,runRail,connection} from '../src/game/systems/rail'
import {applyPlan,pathSegment,quotePlan,traceRoad} from '../src/game/systems/planning'
import {MINUTE_MS} from '../src/game/systems/clock'
import {appoint} from '../src/game/systems/leadership'

for(const id of Object.keys(templates) as (keyof typeof templates)[])it('persists '+id,()=>{
 const s=lab(id),v=new Valley(decodeSave(encodeSave(s,true)).state)
 expect(v.world.tiles.length).toBe(384**2)
 expect(v.state.realm!.places.length).toBe(6)
 for(const l of v.state.rail!.lines){
  expect(connected(v,l)).toBe(true)
  expect(l.distance).toBeGreaterThan(0)
 }
 if(id==='combined')expect(s.population).toBeGreaterThanOrEqual(1000)
},30000)
it('walks to the council without resetting the village',()=>{
 const s=lab('explore'),v=new Valley(s)
 const before=structuredClone(s.buildings)
 const total=s.population+s.realm!.locals.length
 expect(v.navigation.route(s.player,{x:175,y:65}).length).toBeGreaterThan(0)
 for(const b of s.realm!.lots){
   const def=s.content.buildings.find(d=>d.id===b.kind)!
   for(let i=0;i<def.width;i++)for(let j=0;j<def.height;j++){
    expect(buildingAt(s,b.x+i,b.y+j)?.uid,b.uid).toBe(b.uid)
    expect(getTile(v.world,b.x+i,b.y+j)).not.toBe('water')
   }
 }
 s.realm!.transfer={target:'elm',rank:2,reached:false}
 Object.assign(s.player,{x:175.5,y:65.5})
 checkArrival(s)
 expect(appoint(s,v.transport).ok).toBe(true)
 s.departing=true
 assumeOffice(s)
 const n=decodeSave(encodeSave(s)).state
 expect(n.buildings.slice(0,before.length)).toEqual(before)
 expect(n.seed).toBe(s.seed)
 expect(n.population+n.realm!.locals.length).toBe(total)
 expect(n.residents["elm-1"].account!.savings).toBe(49)
 expect(n.realm!.office).toBe('elm')
})
it('saves a paid journey and deliveries then stops at a break',()=>{
 const s=createState(),v0=new Valley(s)
 openFrontier(s)
 const v=new Valley(s),l=createLine(v,['home','elm'],6)!
 expect(connected(v,l)).toBe(true)
 Object.assign(s.player,{x:148.5,y:118.5})
 const wood=s.bag.wood
 expect(freight(s,l,'wood')).toBe(true)
 expect(board(v,l)).toBe(true)
 for(let i=0;i<30;i++)runRail(v,MINUTE_MS)
 expect(l.distance).toBeGreaterThan(0)
 const saved=decodeSave(encodeSave(s)).state,w=new Valley(saved)
 expect(saved.player).toEqual(s.player)
 const b=buildingAt(saved,129,69)!
 w.manage(b.uid,'remove')
 const train=saved.rail!.lines[0],pos=train.distance
 runRail(w,MINUTE_MS)
 expect(train.distance).toBe(pos)
 for(let i=0;i<80&&s.rail!.aboard;i++)runRail(v,MINUTE_MS)
 expect(s.rail!.aboard).toBeUndefined()
 expect(s.rail!.stores.elm.wood+s.bag.wood).toBe(wood)
 expect(isBlocked(v.world,s,Math.floor(s.player.x),Math.floor(s.player.y))).toBe(false)
})

import {privateHousing} from '../src/game/systems/automation'
import {advanceConstruction} from '../src/game/systems/construction'
import {attachDebugRules} from '../src/game/systems/debugRules'
it('commissions a funded rail tile, finishes through crew labor and restores the crossing',()=>{
 const s=createState(undefined,undefined,undefined,7)
 openFrontier(s)
 const v=new Valley(s)
 const b=s.buildings.find(b=>b.uid==='village-roads')!
 const p={x:b.x,y:b.y+2}
 v.world.tiles[p.y*384+p.x]='grass';v.world.props.delete(p.x+','+p.y)
 const start=s.gold
 const result=applyPlan(v,'road',[p],'rail')
 expect(result.ok,JSON.stringify(result)).toBe(true)
 const work=buildingAt(s,p.x,p.y)!
 expect(work.construction?.paid).toBe(65)
 expect(s.gold).toBe(start-65)
 v.setSpeed(1)
 for(let i=0;i<200&&work.construction;i++)v.tick(5*MINUTE_MS)
 expect(work.construction).toBeUndefined()
 const q={x:159,y:125}
 expect(applyPlan(v,'road',[q],'rail').ok).toBe(true)
 const n=buildingAt(s,q.x,q.y)!
 expect(n.construction).toBeDefined()
 expect(v.manage(n.uid,'remove').ok).toBe(true)
 expect(getTile(v.world,q.x,q.y)).toBe('road')
},30000)
it('retracts a real rail bridge and charges the final river span',()=>{
 const s=lab('explore'),v=new Valley(s)
 const path=pathSegment({x:225,y:85},{x:260,y:85})
 const q=quotePlan(v,'road',path,'rail')
 expect(q.outcome.ok).toBe(true)
 expect(q.bridgeLength).toBe(3)
 expect(q.cost).toBe(33*65+3*210)
 expect(quotePlan(v,'road',traceRoad(path,path[4]),'rail').cost).toBe(325)
 const before=s.gold
 expect(applyPlan(v,'road',path,'rail').ok).toBe(true)
 expect(before-s.gold).toBe(q.cost)
 const saved=decodeSave(encodeSave(s)).state
 expect(saved.buildings.some(b=>b.kind==='rail'&&b.bridge&&b.construction?.paid===630)).toBe(true)
})
for(const buy of [true,false])it('selects town housing by means '+buy,()=>{
 const s=lab('upgrade'),v=new Valley(s)
 const home=s.buildings.find(b=>b.kind==='town-terrace'&&b.forSale)!
 home.forSale=buy
 const old=Object.fromEntries(Object.entries(s.residents).map(([k,n])=>[k,n.account!.savings]))
 privateHousing(v)
 const next=s.buildings.find(b=>b.owner&&b.kind==='town-terrace')
 expect(next?.owner).toBeTruthy()
 const owner=next!.owner!
 expect(s.residents[owner].account!.savings).toBeLessThan(old[owner])
 if(!buy){
   expect(next!.construction?.prepaid).toBe(true)
   advanceConstruction(s,next!,next!.construction!.required)
   v.refresh()
 }
 expect(s.homes[owner]).toBe(next!.uid)
},20000)
it('boards the same citizen, persists the rider and releases the block for a second train',()=>{
 const s=lab('explore'),v=new Valley(s)
 const first=createLine(v,['home','elm'],5)!,second=createLine(v,['elm','home'],5)!
 const [id,n]=Object.entries(s.residents).find(([,person])=>!person.profession)!
 const size=s.population
 n.journey={line:first.id,aboard:false,from:'home'}
 n.account!.savings=100
 v.residents.ride(id,{x:144.5,y:113.5})
 for(let i=0;i<7;i++)runRail(v,MINUTE_MS)
 expect(n.journey.aboard).toBe(true)
 expect(n.account!.savings).toBe(97)
 expect(second.path).toHaveLength(0)
 const restored=decodeSave(encodeSave(s)).state,w=new Valley(restored)
 const line=restored.rail!.lines[0]
 for(let i=0;i<110&&line.path.length;i++)runRail(w,MINUTE_MS)
 expect(restored.residents[id].journey).toBeUndefined()
 expect(restored.population).toBe(size)
 expect(restored.rail!.lines[1].path.length).toBeGreaterThan(0)
 expect(restored.residents[id].x).toBeGreaterThan(178)
})

import {purchase,listingPrice} from '../src/game/systems/residentEconomy'
import {addResidents} from '../src/game/systems/population'
it('keeps former title proceeds private after a move and persists migrant households',()=>{
 const s=lab('upgrade'),v=new Valley(s)
 const ids=Object.keys(s.residents)
 const old=s.buildings.find(b=>b.kind==='cottage'&&!b.original)!
 const seller=ids.find((_,i)=>(i+s.day*80)%ids.length<80)!
 for(const [id,n] of Object.entries(s.residents))n.account!.savings=id===seller?8000:0
 old.owner=seller
 s.homes[seller]=old.uid
 privateHousing(v)
 expect(old.seller).toBe(seller)
 const buyer=ids.find(id=>s.homes[id]===old.uid)??ids.find(id=>id!==seller)!
 const price=listingPrice(s,old)
 const treasury=s.gold,prior=s.residents[seller].account!.savings
 s.residents[buyer].account!.savings=5000
 expect(purchase(s,buyer,old)).toBe(true)
 expect(s.residents[seller].account!.savings).toBe(prior+price)
 expect(s.gold).toBe(treasury)
 expect(purchase(s,buyer,old)).toBe(false)
 addResidents(s,12)
 v.refresh()
 const copy=decodeSave(encodeSave(s)).state
 expect(copy.realm!.households).toBeDefined()
 expect(copy.buildings.find(b=>b.uid===old.uid)?.owner).toBe(buyer)
})
it('reaches the town by train, saves on the way and requires the council door',()=>{
 const s=lab('explore'),v=new Valley(s)
 s.realm!.transfer={target:'elm',rank:2,reached:false}
 const l=createLine(v,['home','elm'],6)!
 expect(appoint(s,v.transport).ok).toBe(false)
 Object.assign(s.player,{x:148.5,y:118.5})
 expect(board(v,l)).toBe(true)
 for(let i=0;i<22;i++)runRail(v,MINUTE_MS)
 const copy=decodeSave(encodeSave(s)).state,w=new Valley(copy)
 for(let i=0;i<130&&copy.rail!.aboard;i++)runRail(w,MINUTE_MS)
 expect(copy.realm!.transfer!.reached).toBe(true)
 expect(appoint(copy,w.transport).ok).toBe(false)
 expect(w.navigation.route(copy.player,{x:175,y:65}).length).toBeGreaterThan(1)
})

import {employmentReport} from '../src/game/systems/employment'
it('uses real kiln jobs and distinguishes exhausted stone from an empty payroll',()=>{
 const s=lab('growth'),v=new Valley(s)
 const kiln=s.buildings.find(b=>b.kind==='town-kiln')!
 const staff=Object.values(s.residents).filter(n=>n.workplace===kiln.uid && n.profession==='artisan')
 expect(staff.length).toBeGreaterThan(0)
 expect(employmentReport(v).sites.get(kiln.uid)?.needed).toBe(2)
 s.bag.stone=0
 expect(employmentReport(v).sites.get(kiln.uid)).toMatchObject({extra:0,needed:0,reason:'unavailable'})
})
it('retains the original title through cancellation and only offers it for sale upon completion',()=>{
 const s=lab('upgrade'),v=new Valley(s)
 for(const b of s.buildings)if(b.forSale)b.forSale=false
 const seller=Object.keys(s.residents).find((_,i)=>(i+s.day*80)%s.population<80)!
 const old=s.buildings.find(b=>b.kind==='cottage'&&!b.original)!
 for(const [id,n] of Object.entries(s.residents))n.account!.savings=id===seller?8000:0
 old.owner=seller
 s.homes[seller]=old.uid
 privateHousing(v)
 const project=s.buildings.find(b=>b.construction?.replaces===old.uid)!
 expect(project.owner).toBe(seller)
 expect(old.owner).toBe(seller)
 expect(s.homes[seller]).toBe(old.uid)
 expect(v.manage(old.uid,'remove').ok).toBe(false)
 const after=s.residents[seller].account!.savings
 privateHousing(v)
 expect(s.residents[seller].account!.savings).toBe(after)
 const saved=decodeSave(encodeSave(s)).state,w=new Valley(saved)
 expect(v.manage(project.uid,'remove').ok).toBe(true)
 expect(old.owner).toBe(seller)
 expect(s.residents[seller].account!.savings).toBe(8000)
 const replacement=saved.buildings.find(b=>b.uid===project.uid)!
 advanceConstruction(saved,replacement,replacement.construction!.required)
 w.refresh()
 expect(saved.homes[seller]).toBe(project.uid)
 expect(decodeSave(encodeSave(saved)).state.buildings.find(b=>b.uid===old.uid)).toMatchObject({seller,forSale:true})
})

it('residents walk to a platform and pay once while the timetable follows game speed',()=>{
 const s=lab('explore'),v=new Valley(s)
 const l=createLine(v,['home','elm'],45)!
 const [id,n]=Object.entries(s.residents).find(([,p])=>!p.profession)!
 n.account!.savings=100
 v.residents.ride(id,{x:142.5,y:118.5})
 n.journey={from:'home',line:l.id,aboard:false}
 v.setSpeed(0)
 v.tick(MINUTE_MS*10)
 expect(l.wait).toBe(45)
 v.setSpeed(4)
 for(let i=0;i<52;i++)v.tick(MINUTE_MS/4)
 expect(l.riders).toContain(id)
 expect(l.distance).toBeGreaterThan(0)
 expect(s.rail!.ledgers!.home.tickets).toBe(l.tickets)
 expect(s.rail!.income).toBe(l.tickets)
 expect(s.rail!.expenses).toBe(2)
 expect(n.account!.history?.filter(e=>e.kind==='ticket')).toHaveLength(1)
 const d=l.distance
 v.setSpeed(0)
 v.tick(MINUTE_MS)
 expect(l.distance).toBe(d)
})
it('runs through an intermediate stop and back over a completed bridge',()=>{
 const s=lab('rail'),v=new Valley(s)
 s.rail!.lines=[]
 const l=createLine(v,['home','elm','port'],7)!
 const arrived:string[]=[]
 let previous=l.index
 for(let i=0;i<650 && arrived.length<4;i++){
   runRail(v,MINUTE_MS)
   if(previous!==l.index){arrived.push(l.stops[l.index]);previous=l.index}
 }
 expect(arrived).toEqual(['elm','port','elm','home'])
 expect(l.expenses).toBe(8)
})

it('matches walking collision across the whole expanded map and invalidates on construction',()=>{
 const s=lab('rail'),v=new Valley(s)
 const side=384,start={x:175,y:65},reachable=new Uint8Array(side*side)
 const queue=[start.y*side+start.x]
 reachable[queue[0]]=1
 for(const index of queue){
   const x=index%side,y=Math.floor(index/side)
   for(const [a,b] of [[x-1,y],[x+1,y],[x,y-1],[x,y+1]]){
     if(a<0||a>=side||b<0||b>=side)continue
     const next=b*side+a
     if(reachable[next]||isBlocked(v.world,s,a,b))continue
     reachable[next]=1
     queue.push(next)
   }
 }
 let different=0
 for(let i=0;i<reachable.length;i++){
   if(v.navigation.canReach(start,{x:i%side,y:Math.floor(i/side)})!==!!reachable[i])different++
 }
 expect(different).toBe(0)
 const door={x:197,y:45}
 expect(v.navigation.canReach(start,door)).toBe(true)
 const bridge=s.buildings.find(b=>b.kind==='rail'&&b.bridge)!
 expect(v.navigation.canReach(start,bridge)).toBe(true)
 expect(v.manage(bridge.uid,'remove').ok).toBe(true)
 expect(v.navigation.canReach(start,bridge)).toBe(false)
 expect(connected(v,s.rail!.lines[1])&&connection(v,'elm','port').length>0).toBe(false)
},30000)

import {scenario} from '../src/game/systems/scenarios'
it('retains the original terrain and treasury when a schema 1 appointment was saved in progress',()=>{
 const s=scenario('office')
 const original=new Valley(s)
 s.rank=2
 s.departing=true
 const old=encodeSave(s)
 old.schemaVersion=1
 const saved=decodeSave(old).state
 expect(saved.realm!.transfer).toMatchObject({target:'elm',awarded:true})
 expect(old.state.realm).toBeUndefined()
 const v=new Valley(saved)
 for(let y=0;y<128;y++)expect(v.world.tiles.slice(y*384,y*384+128)).toEqual(original.world.tiles.slice(y*128,y*128+128))
 expect(saved.gold).toBe(s.gold)
 expect(saved.bag).toEqual(s.bag)
 expect(saved.homes).toEqual(s.homes)
 const points=saved.governance.points
 Object.assign(saved.player,{x:175.5,y:65.5})
 checkArrival(saved)
 expect(appoint(saved,v.transport).ok).toBe(true)
 saved.departing=true
 const resumed=decodeSave(encodeSave(saved)).state
 assumeOffice(resumed)
 expect(resumed.governance.points).toBe(points)
 expect(resumed.realm!.office).toBe('elm')
 expect(resumed.seed).toBe(s.seed)
 expect(resumed.village).toBeUndefined()
})
