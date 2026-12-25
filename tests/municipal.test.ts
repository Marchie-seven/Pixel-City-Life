import {it,expect} from 'vitest'
import {Valley} from '../src/game/engine'
import {lab} from '../src/game/systems/frontierLab'
import {privateHousing} from '../src/game/systems/automation'
import {editZone,mergeZones,zoneAt,homeGrade} from '../src/game/systems/zones'
import {decodeSave,encodeSave} from '../src/services/saves'
import {createLine,freight,returnCargo,unloadStation} from '../src/game/systems/rail'
import {quotePlan} from '../src/game/systems/planning'

it('keeps lowlands grassy and rejects rails across road bridges',()=>{
 const s=lab('explore'),v=new Valley(s)
 expect(v.world.tiles.slice(128*384).includes('soil')).toBe(false)
 const i=v.world.tiles.findIndex((t,i)=>i>128*384&&t==='bridge')
 expect(i).toBeGreaterThan(0)
 expect(quotePlan(v,'road',[{x:i%384,y:Math.floor(i/384)}],'rail').outcome.ok).toBe(false)
})
it('returns unshipped cargo once without changing funds',()=>{
 const s=lab('explore'),v=new Valley(s),line=createLine(v,['home','elm'],12)!
 Object.assign(s.player,{x:148.5,y:118.5})
 const wood=s.bag.wood,gold=s.gold
 expect(freight(s,line,'wood')).toBe(true)
 expect(returnCargo(s,line)).toBe(true)
 expect(returnCargo(s,line)).toBe(false)
 expect(unloadStation(s,'home','wood')).toBe(true)
 expect([s.gold,s.bag.wood]).toEqual([gold,wood])
})
it('validates all housing footprint cells and preserves grades across reloads',()=>{
 const s=lab('upgrade'),v=new Valley(s)
 const [low,mid,high]=[163,168,173].map(x=>zoneAt(s.zones,{x,y:81})!)
 expect([low.grade,mid.grade,high.grade]).toEqual([1,2,3])
 expect(mergeZones(s,low.id,mid.id)).toBe(false)
 expect(editZone(s,'housing',mid.bounds[0],undefined,false,3)).toBeUndefined()
 expect(v.placement('cottage',168,81,true,0,true,true).ok).toBe(false)
 expect(v.placement('town-terrace',169,81,true,0,true,true).ok).toBe(false)
 expect(decodeSave(encodeSave(s)).state.zones).toEqual(s.zones)
})
it('migrates old town zoning without changing buildings or the raw save',()=>{
 const s=lab('growth'),save=encodeSave(s)
 save.schemaVersion=2
 for(const z of save.state.zones)delete z.grade
 const restored=decodeSave(save).state
 expect(zoneAt(restored.zones,{x:163,y:81})?.grade).toBe(2)
 expect(zoneAt(save.state.zones,{x:163,y:81})?.grade).toBeUndefined()
 expect(restored.buildings).toEqual(s.buildings)
})
for(const [savings,expected] of [[90,0],[950,1],[3800,2],[8200,3]])it('matches residential investment to budget '+savings,()=>{
 const s=lab('upgrade'),v=new Valley(s)
 for(const b of s.buildings)if(b.forSale)b.forSale=false
 for(const n of Object.values(s.residents))Object.assign(n.account!,{savings,lastWage:60})
 privateHousing(v)
 const project=s.buildings.find(b=>b.owner&&b.construction)
 expect(project?homeGrade(project.kind):0).toBe(expected)
 if(project)expect(zoneAt(s.zones,project)?.grade).toBe(expected)
})

import {officeAccess,commissionRemote,remoteQuote,localArea, type Order} from '../src/game/systems/municipal'
it('rechecks the appointment, entrance, funds, boundaries and escrow before remote work',()=>{
 const s=lab('admin'),v=new Valley(s)
 const uid=s.buildings.find(b=>b.kind==='town-council')!.uid
 const order:Order={kind:'cottage',points:[{x:188,y:49}],orientation:0,width:1}
 expect(officeAccess(s,uid)).toBe(true)
 expect(localArea(s,{x:175,y:65,width:140,height:4})).toBe(false)
 expect(commissionRemote(v,uid,{...order,points:[{x:298,y:105}]}).ok).toBe(false)
 const gold=s.gold,bag={...s.bag}
 s.gold=0
 expect(commissionRemote(v,uid,order).ok).toBe(false)
 s.gold=gold
 s.rank=1
 expect(commissionRemote(v,uid,order).ok).toBe(false)
 s.rank=2
 s.player.y+=4
 expect(commissionRemote(v,uid,order).ok).toBe(false)
 s.player.y-=4
 const q=remoteQuote(v,uid,order)
 expect(q.outcome.ok,JSON.stringify(q.outcome)).toBe(true)
 expect(commissionRemote(v,uid,order).ok).toBe(true)
 const house=s.buildings.at(-1)!
 expect(house.construction?.paid).toBe(q.cost)
 expect(commissionRemote(v,uid,order).ok).toBe(false)
 expect(s.gold).toBe(gold-q.cost)
 expect(s.bag).toEqual(bag)
 const road={...order,kind:'road',points:[{x:188,y:51},{x:189,y:51},{x:190,y:51}]}
 const qr=remoteQuote(v,uid,road)
 expect(commissionRemote(v,uid,road).ok,JSON.stringify(qr.outcome)).toBe(true)
 expect(s.buildings.slice(-3).every(b=>b.construction?.progress===0)).toBe(true)
 const restored=decodeSave(encodeSave(s)).state
 expect(restored.gold).toBe(gold-q.cost-qr.cost)
 expect(restored.buildings.find(b=>b.uid===house.uid)?.construction).toEqual(house.construction)
})

it('indexes transferred residents and riders beyond the original 16 sectors without aliasing',()=>{
 const s=lab('admin'),v=new Valley(s)
 const id='elm-0'
 const visible=(x:number,y:number)=>[...v.residents.nearby(x,y,x,y)].some(n=>n.id===id)
 const n=v.actors[id]
 expect(visible(n.x,n.y)).toBe(true)
 for(const x of [126,128,178,298,383]){
   v.residents.ride(id,{x:x+.5,y:270.5})
   expect(visible(x,270)).toBe(true)
   expect(visible(x-128,278)).toBe(false)
 }
 v.residents.ride(id,{x:175.5,y:65.5})
 expect(visible(383,270)).toBe(false)
 expect(visible(175,65)).toBe(true)
})
import {MINUTE_MS} from '../src/game/systems/clock'
it('finishes remote work through resident shifts after reloading the order',()=>{
 const s=lab('admin'),v=new Valley(s)
 const hall=s.buildings.find(b=>b.kind==='town-council')!.uid
 for(const [kind,y] of [['cottage',49],['road',51]] as const){
   expect(commissionRemote(v,hall,{kind,points:[{x:188,y}],width:1,orientation:0}).ok).toBe(true)
 }
 const copy=decodeSave(encodeSave(s)).state,w=new Valley(copy)
 const work=copy.buildings.slice(-2)
 expect(work.every(b=>b.construction?.progress===0)).toBe(true)
 let working=false
 w.setSpeed(1)
 for(let i=0;i<850&&work.some(b=>b.construction);i++){
   w.tick(5*MINUTE_MS)
   if(work.some(b=>b.construction&&w.residents.crewSize(b)>0))working=true
 }
 console.log('municipal crew',working,copy.day,copy.minute,work.map(b=>[b.kind,b.construction?.progress,b.condition]))
 expect(working).toBe(true)
 expect(work.every(b=>!b.construction&&b.condition>0)).toBe(true)
},60000)

import {workshopStock} from '../src/game/systems/construction'
it('protects only the next public instalment and releases it on cancellation',()=>{
 const s=lab('admin'),v=new Valley(s)
 const uid=s.buildings.find(b=>b.kind==='town-council')!.uid
 const bag={...s.bag}
 expect(commissionRemote(v,uid,{kind:'cottage',points:[{x:188,y:49}],orientation:0,width:1}).ok).toBe(true)
 expect(workshopStock(s,'wood')).toBe(bag.wood-3)
 expect(s.bag.wood).toBe(bag.wood)
 expect(v.manage(s.buildings.at(-1)!.uid,'remove').ok).toBe(true)
 expect(workshopStock(s,'wood')).toBe(bag.wood)
 expect(s.bag.wood).toBe(bag.wood)
})
