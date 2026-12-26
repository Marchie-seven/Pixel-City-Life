import {it,expect} from 'vitest'
import {Valley} from '../src/game/engine'
import {lab} from '../src/game/systems/frontierLab'
import {drawRoad,type Stroke} from '../src/game/systems/planning'
import {intervalFor,retireLine,runRail} from '../src/game/systems/rail'
import {MINUTE_MS} from '../src/game/systems/clock'
import {census} from '../src/game/systems/districtLabor'
import {assignCareers} from '../src/game/systems/employment'
import {scenario,scenarios,type Scenario} from '../src/game/systems/scenarios'
import {decodeSave,encodeSave} from '../src/services/saves'

it('round trips every classic template',()=>{
 for(const key of Object.keys(scenarios) as Scenario[]){
  try{decodeSave(encodeSave(scenario(key),true))}catch(e){throw Error(key+': '+e)}
 }
},60000)
it('creates a complete real town from the classic town selector',()=>{
 const s=decodeSave(encodeSave(lab('town'),true)).state
 expect([s.realm?.office,s.population,s.rail?.lines.length]).toEqual(['elm',260,2])
})
it('snaps, locks through jitter, and retraces without duplicate points',()=>{
 const stroke:Stroke={}
 let p=drawRoad([{x:1,y:1}],{x:8,y:2},stroke,{shiftKey:true})
 p=drawRoad(p,{x:3,y:10},stroke,{shiftKey:true})
 expect(p).toEqual([{x:1,y:1},{x:2,y:1},{x:3,y:1}])
 expect(drawRoad(p,{x:3,y:7},stroke,{altKey:true})).toHaveLength(9)
})
it('starts with real local crews and dispatches surplus workers only to reserved beds',()=>{
 const s=lab('growth'),v=new Valley(s)
 for(const role of ['builder','road-worker']){
  const locals=Object.values(s.residents).filter(n=>n.origin==='elm'&&n.profession===role)
  expect(locals.length).toBeGreaterThan(0)
 }
 const rows=census(s)
 expect(rows.reduce((n,p)=>n+p.registered,0)).toBe(s.population+s.realm!.locals.length)
 for(const n of Object.values(s.residents)){
   if(n.origin==='elm'){n.manualJob=true;n.workplace=null;n.profession=null}
   else {n.profession=null;n.workplace=null;delete n.manualJob}
 }
 for(const b of s.buildings)if(!b.uid.startsWith('region-elm-'))b.suspended=true
 s.day++
 assignCareers(v)
 const posted=Object.values(s.residents).filter(n=>n.posting)
 expect(posted.length).toBeGreaterThan(0)
 expect(posted.length).toBeLessThanOrEqual(16)
 expect(decodeSave(encodeSave(s,true)).state.residents).toBeDefined()
 const n=posted[0]
 expect(n.posting?.bed).toContain('region-elm')
 v.setSpeed(4)
 for(let i=0;i<450;i++)v.tick(MINUTE_MS/4)
 expect(n.posting?.status).toBe('working')
 n.profession=null;n.workplace=null
 v.residents.update(true)
 expect(n.posting?.status).toBe('returning')
},30000)
it('runs actual passengers at 4x and safely retires a loaded service',()=>{
 const s=lab('rail'),v=new Valley(s),l=s.rail!.lines[0]
 expect(intervalFor(l,0)).toBe(false)
 expect(intervalFor(l,12)).toBe(true)
 v.setSpeed(4)
 let peak=0
 for(let i=0;i<930;i++){
   v.tick(MINUTE_MS/4)
   peak=Math.max(peak,l.passengers)
   expect(l.passengers).toBe((l.riders?.length??0)+s.realm!.locals.filter(n=>n.ride===l.id).length)
 }
 expect(peak).toBeGreaterThan(0)
 expect(retireLine(s,l)).toBe(true)
 for(let i=0;i<300;i++)runRail(v,MINUTE_MS)
 expect(s.rail!.lines.includes(l)).toBe(false)
 expect(s.realm!.locals.some(n=>n.ride===l.id)).toBe(false)
},30000)

it('commissions a new station in an unserved village and protects the one-station rule',()=>{
 const s=lab('growth'),v=new Valley(s),p=s.realm!.places.find(p=>p.id==='pine')!
 Object.assign(s.player,{x:p.x+.5,y:p.y+.5})
 const gold=s.gold
 expect(v.build('town-rail-station',p.x-3,p.y-10,0,true).ok).toBe(true)
 expect(s.gold).toBe(gold-1800)
 expect(v.build('town-rail-station',p.x+3,p.y-10,0,true).ok).toBe(false)
 expect(s.buildings.at(-1)?.construction).toBeDefined()
 const w=new Valley(decodeSave(encodeSave(s,true)).state)
 expect(w.manage(p.station!,'remove').ok).toBe(true)
 expect(w.state.realm!.places.find(q=>q.id==='pine')!.station).toBeUndefined()
})
it('crosses two daily settlements at 4x with restorable rail manifests and real workers',()=>{
 let s=lab('rail')
 const start=s.day
 let v=new Valley(s)
 v.setSpeed(4)
 for(let i=0;i<2880;i++){
   v.tick(MINUTE_MS/4)
   if(i%720===719){
     s=decodeSave(encodeSave(s,true)).state
     v=new Valley(s)
     expect(s.population).toEqual(Object.keys(s.residents).length)
     for(const l of s.rail!.lines)expect(l.passengers).toBe((l.riders?.length??0)+s.realm!.locals.filter(n=>n.ride===l.id).length)
   }
 }
 expect(s.day-start).toBe(2)
 expect(s.rail!.income).toBeGreaterThan(0)
},90000)
