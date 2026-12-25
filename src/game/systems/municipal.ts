import type {GameState,Point,Outcome,Resources} from '../../types/game'
import type {Valley} from '../engine'
import {entrance,footprint,type Orientation} from '../footprint'
import {findBuilding} from './economy'
import {applyPlan,quotePlan} from './planning'
import type {Bounds} from './zones'

// A planning boundary only. It does not assign taxes, titles or ownership.
export function jurisdiction(s:GameState,p:Point) {
 let closest='',best=Infinity
 for(const place of s.realm?.places??[]){
   const d=(p.x-place.x)**2+(p.y-place.y)**2
   if(d<best){best=d;closest=place.id}
 }
 return closest
}
export function localArea(s:GameState,r:Bounds){
 // Nearest-centre districts are convex, so a rectangle only needs four checks.
 return !!s.realm && [r.x,r.x+r.width-1].every(x=>[r.y,r.y+r.height-1].every(y=>jurisdiction(s,{x,y})===s.realm!.office))
}
export function officeAccess(s:GameState,uid:string){
 const b=s.buildings.find(b=>b.uid===uid)
 if(!b || b.construction || b.condition<=0 || s.rank<2 || !s.realm || s.departing || s.rail?.aboard)return false
 const def=findBuilding(s,b.kind)
 if(def?.art!=='hall'||jurisdiction(s,b)!==s.realm.office)return false
 const door=entrance(b,def)
 return Math.hypot(s.player.x-door.x,s.player.y-door.y)<3
}
export interface Order {kind:string;points:Point[];orientation:Orientation;width:number}
export function remoteQuote(v:Valley,uid:string,order:Order){
 const s=v.state,{kind,points,orientation,width}=order
 const def=findBuilding(s,kind),origin=points[0]
 let cost=0,materials:Resources={},cells:Point[]=[],surface=kind
 let outcome:Outcome={ok:false,text:'请在办公楼内选择施工位置'}
 if(def && origin && officeAccess(s,uid)){
   if(def.art==='road'){
     if(width>1 && ['road','stone-road','brick-road','town-lamps'].includes(kind))surface+=':'+width
     const plan=quotePlan(v,'road',points,surface,true)
     cost=plan.cost;materials=plan.materials;cells=[...plan.effective,...plan.invalid];outcome=plan.outcome
   }else{
     const size=footprint(def,orientation)
     for(let y=origin.y;y<origin.y+size.height;y++)for(let x=origin.x;x<origin.x+size.width;x++)cells.push({x,y})
     cost=def.price;materials=def.materials
     outcome=v.placement(kind,origin.x,origin.y,false,orientation,true)
   }
   if([...cells,...points].some(p=>jurisdiction(s,p)!==s.realm?.office))outcome={ok:false,text:'超出当前任职辖区，请调整范围'}
 }
 return {cells,cost,materials,surface,outcome}
}
export function commissionRemote(v:Valley,uid:string,order:Order){
 const q=remoteQuote(v,uid,order)
 if(!q.outcome.ok)return q.outcome
 const p=order.points[0]
 return findBuilding(v.state,order.kind)?.art==='road' ? applyPlan(v,'road',order.points,q.surface,true)
   : v.build(order.kind,p.x,p.y,order.orientation,true)
}
