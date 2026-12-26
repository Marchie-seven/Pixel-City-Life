import type {GameState,Point} from '../../types/game'
import type {Valley} from '../engine'
import {buildingAt,key,roadNeighbors,isBlocked,safePosition} from '../world'
import {money,storageSpace,byCount,updateBag} from './economy'
import {checkArrival} from './frontier'
import {post} from './residentEconomy'
import {WORK_SHIFT} from './workRules'
import {MINUTE_MS} from './clock'

export interface Line {
 retire?:boolean;id:number;stops:string[];index:number;direction:number;interval:number;wait:number
 paused:boolean;assigned:boolean;path:Point[];distance:number;speed:number
 riders?:string[];tickets:number;expenses:number;passengers:number;cargo:Record<string,number>
}
export interface Rail {
 lines:Line[];next:number;aboard?:number;income:number;expenses:number;freight:number
 ledgers?:Record<string,{tickets:number;expenses:number}>
 stores:Record<string,Record<string,number>>
}
export function aboardLine(s:GameState){
 return s.rail?.lines.find(l=>l.id===s.rail?.aboard)
}
export function station(s:GameState,id:string){
 const place=s.realm?.places.find(p=>p.id===id&&p.station)
 const b=place&&s.buildings.find(b=>b.uid===place.station)
 if(!b||b.construction||b.condition<=0)return
 return {x:b.x+2,y:b.y-3}
}
export function track(s:GameState,x:number,y:number){
 const b=buildingAt(s,x,y)
 return !!b&&!b.construction&&b.condition>0&&['rail','town-rail-track','town-rail-end'].includes(b.kind)
}
const caches=new WeakMap<Valley,{rev:number;paths:Map<string,Point[]>}>()
export function connection(v:Valley,a:string,b:string){
 let cache=caches.get(v)
 if(!cache||cache.rev!==v.navigation.topology){
   cache={rev:v.navigation.topology,paths:new Map()};caches.set(v,cache)
 }
 const id=a+'/'+b,known=cache.paths.get(id)
 if(known)return known
 const s=v.state,first=station(s,a),end=station(s,b)
 if(!first||!end||!track(s,first.x,first.y))return []
 const queue=[first],parents=new Map([[key(first.x,first.y),-1]])
 const path:Point[]=[]
 for(let i=0;i<queue.length;i++){
   const p=queue[i]
   if(p.x===end.x&&p.y===end.y){
     for(let j=i;j>=0;j=parents.get(key(queue[j].x,queue[j].y))!)path.push(queue[j])
     path.reverse();break
   }
   for(const [dx,dy] of roadNeighbors){
     const x=p.x+dx,y=p.y+dy,k=key(x,y)
     if(parents.has(k)||!track(s,x,y))continue
     // Bridges may only be entered and left along their span.
     const axis=dx?'x':'y'
     if([buildingAt(s,p.x,p.y),buildingAt(s,x,y)].some(b=>b?.bridge && b.bridge.axis!==axis))continue
     parents.set(k,i);queue.push({x,y})
   }
 }
 cache.paths.set(id,path)
 return path
}
export const connected=(v:Valley,l:Line)=>l.stops.slice(1).every((id,i)=>connection(v,l.stops[i],id).length>1)
export function createLine(v:Valley,stops:string[],interval:number){
 const r=v.state.rail!
 if(r.lines.length>=128||stops.length<2||new Set(stops).size!==stops.length||!stops.every(id=>station(v.state,id))||!Number.isInteger(interval)||interval<5||interval>720)return
 const l:Line={id:r.next++,stops:[...stops],index:0,direction:1,interval,wait:interval,paused:false,assigned:true,path:[],speed:0,distance:0,tickets:0,expenses:0,passengers:0,cargo:{}}
 r.lines.push(l)
 return l
}
export function pointOn(path:Point[],distance:number){
 const d=Math.max(0,Math.min(path.length-1,distance)),i=Math.floor(d)
 const a=path[i],b=path[Math.min(i+1,path.length-1)]
 return {x:a.x+.5+(b.x-a.x)*(d-i),y:a.y+.5+(b.y-a.y)*(d-i)}
}
export function docked(l:Line,id:string){return !l.path.length&&l.stops[l.index]===id}
export function nearby(s:GameState,id:string){
 const p=station(s,id)
 return p&&Math.hypot(s.player.x-p.x,s.player.y-p.y)<10
}
export function board(v:Valley,l:Line){
 const s=v.state,r=s.rail!,id=l.stops[l.index]
 if(!r.lines.includes(l)||r.aboard||!nearby(s,id)||l.path.length||l.paused||!l.assigned||!connected(v,l)||s.gold<2)return false
 r.aboard=l.id
 return true
}
export function disembark(v:Valley,l:Line){
 const s=v.state
 if(s.rail?.aboard!==l.id || (l.path.length && !blocked(v,l)))return false
 delete s.rail.aboard
 Object.assign(s.player,safePosition(v.world,s,s.player))
 v.guide()
 checkArrival(s)
 return true
}
export function unloadStation(s:GameState,id:string,item:string){
 if(!['wood','stone','food'].includes(item)||!nearby(s,id))return false
 const store=s.rail!.stores[id]
 const n=Math.min(store?.[item]??0,10,storageSpace(s),1e9-(s.bag[item]??0))
 if(n<=0)return false
 store[item]-=n
 updateBag(s,{[item]:n},'transfer')
 return true
}
export function freight(s:GameState,l:Line,item:string,collect=false){
 const id=l.stops[l.index]
 if(!s.rail?.lines.includes(l)||!['wood','stone','food'].includes(item)||l.path.length||!nearby(s,id))return false
 if(collect)return unloadStation(s,id,item)
 if(!l.assigned || s.rail?.aboard || byCount(l.cargo)+10>60)return false
 if((s.bag[item]??0)<10)return false
 updateBag(s,{[item]:-10},'transfer',undefined,undefined,true)
 l.cargo[item]=(l.cargo[item]??0)+10
 return true
}
export function returnCargo(s:GameState,l:Line){
 const id=l.stops[l.index]
 if(!s.rail?.lines.includes(l) || l.path.length || !nearby(s,id) || !byCount(l.cargo))return false
 const store=s.rail.stores[id]??={}
 for(const [item,n] of Object.entries(l.cargo))store[item]=(store[item]??0)+n
 l.cargo={}
 return true
}
export function intervalFor(l:Line,minutes:number){
 if(!Number.isInteger(minutes)||minutes<5||minutes>720)return false
 if(!l.path.length)l.wait=Math.max(0,minutes-(l.interval-l.wait))
 l.interval=minutes
 return true
}
export function retireLine(s:GameState,l:Line){
 const r=s.rail!,i=r.lines.indexOf(l)
 if(i<0||r.aboard===l.id)return false
 if(l.path.length){l.retire=true;return true}
 if(l.passengers)return false
 const store=r.stores[l.stops[l.index]]??={}
 for(const [item,n] of Object.entries(l.cargo))store[item]=(store[item]??0)+n
 l.cargo={}
 for(const n of Object.values(s.residents))if(n.journey?.line===l.id)delete n.journey
 r.lines.splice(i,1)
 return true
}
export function waiting(s:GameState,id:string){
 const p=station(s,id)
 return p?s.realm!.locals.filter(n=>!n.ride&&n.place===id&&(n.restUntil??0)<=s.day*1440+s.minute&&n.wallet>=3&&Math.abs(n.y-p.y-1.5)<1&&Math.abs(n.x-p.x)<7):[]
}
export function fareQueue(s:GameState,id:string){
 const p=station(s,id)
 return waiting(s,id).length+(p?Object.values(s.residents).filter(n=>n.journey?.from===id&&!n.journey.aboard&&Math.hypot(n.x-p.x,n.y-p.y)<=6).length:0)
}
export function blocked(v:Valley,l:Line){
 if(!connected(v,l))return '铁路中断'
 if(l.path.length)return l.path.some(p=>!track(v.state,p.x,p.y))?'原行车路径中断':''
 if(v.state.gold<2)return '运营经费不足'
 const path=connection(v,l.stops[l.index],l.stops[l.index+l.direction])
 const segment=new Set(path.map(p=>key(p.x,p.y)))
 return v.state.rail!.lines.some(t=>t!==l&&t.path.some(p=>segment.has(key(p.x,p.y))))?'等待区间放行':''
}
function walkLocals(v:Valley){
 const s=v.state,r=s.realm!
 if(s.minute%15===0){
   const active=s.rail!.lines.filter(l=>!l.retire&&l.assigned&&!l.paused&&connected(v,l)&&s.gold>=2)
   const stops=new Set(active.flatMap(l=>l.stops))
   // A cancelled service must not leave workers waiting indefinitely.
   for(const n of Object.values(s.residents)){
     if(n.journey&&!n.journey.aboard&&!active.some(l=>l.id===n.journey?.line))delete n.journey
   }
   if(stops.size){
     // Choose by walking distance, with the return trip preferred after a visit.
     for(const from of stops){
       const p=station(s,from)!
       const gate={x:p.x-4,y:p.y+1}
       const lines=active.filter(l=>l.stops.includes(from))
       const leisure=s.minute>=WORK_SHIFT.end+60&&s.minute<=WORK_SHIFT.end+120
       const guests=Object.values(s.residents).filter(n=>(!n.profession||leisure&&n.fatigue<75&&!Object.keys(n.cargo).length)&&!n.posting&&!n.journey&&!n.visit&&n.traveledDay!==s.day&&(n.account?.savings??0)>40&&Math.hypot(n.x-p.x,n.y-p.y)<100)
       guests.sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y))
       let seats=leisure?2:3
       for(const guest of guests){
         if(!v.navigation.canReach(guest,gate))continue
         const line=lines.find(l=>l.stops.includes(guest.origin??'home'))??lines[0]
         guest.journey={from,line:line.id,aboard:false,leisure:!!guest.profession,since:s.day*1440+s.minute}
         guest.traveledDay=s.day
         if(!--seats)break
       }
     }
   }
 }
 const services=new Set(s.rail!.lines.filter(l=>!l.retire&&l.assigned&&!l.paused&&connected(v,l)).flatMap(l=>l.stops))
 const platforms=new Map([...services].map(id=>[id,station(s,id)]))
 for(const [i,n] of r.locals.entries()){
   if(n.ride)continue
   const p=r.places.find(p=>p.id===n.place)!
   const t=platforms.get(p.id)
   const wants=t&&i%3===0&&n.wallet>=3&&(n.restUntil??0)<=s.day*1440+s.minute
   const goal=wants?{x:t.x-5+(i%10),y:t.y+1}:{x:p.x+((i*7+Math.floor(s.minute/80))%17)-8,y:p.y+(p.town?((i%4)-1)*7:i%2*5)}
   if(!n.path.length&&Math.floor(n.x)===goal.x&&Math.floor(n.y)===goal.y)continue
   if(!n.path.length&&(i+s.minute)%8===0)n.path=[...v.navigation.route(n,goal)]
   const q=n.path.shift()
   if(q&&!isBlocked(v.world,s,Math.floor(q.x),Math.floor(q.y)))Object.assign(n,q)
   else if(q)n.path=[]
 }
}
const revisions=new WeakMap<Line,number>()
const lastMinute=new WeakMap<Valley,number>()
export function runRail(v:Valley,step:number){
 const s=v.state,r=s.rail!,dt=step/MINUTE_MS
 if(lastMinute.get(v)!==s.minute){lastMinute.set(v,s.minute);walkLocals(v)}
 for(const l of [...r.lines]){
   if(l.paused||!l.assigned)continue
   if(l.path.length&&revisions.get(l)!==v.navigation.topology){
     if(blocked(v,l)){
       // Keep the train and its freight in place. Evacuate riders onto safe ground once.
       if(l.passengers){
         const safe=safePosition(v.world,s,pointOn(l.path,l.distance))
         for(const who of l.riders??[]){
           v.residents.ride(who,safe)
           delete s.residents[who].journey
         }
         for(const n of s.realm!.locals)if(n.ride===l.id){
           delete n.ride;Object.assign(n,safe);n.path=[]
           n.restUntil=s.day*1440+s.minute+90
         }
         l.passengers=0;l.riders=[]
       }
       continue
     }
     revisions.set(l,v.navigation.topology)
   }
   if(!l.path.length){
     l.wait=Math.max(0,l.wait-dt)
     if(l.wait||blocked(v,l))continue
     const id=l.stops[l.index]
     l.path=connection(v,id,l.stops[l.index+l.direction])
     revisions.set(l,v.navigation.topology)
     const ledger=(r.ledgers??={})[id]??={tickets:0,expenses:0}
     money(s,-2,true);r.expenses+=2;l.expenses+=2;ledger.expenses+=2
     const stop=station(s,id)!
     for(const [who,n] of Object.entries(s.residents)){
       if(n.profession&&!n.journey?.leisure||n.journey?.line!==l.id||n.journey.from!==id||!n.account||n.account.savings<3||Math.hypot(n.x-stop.x,n.y-stop.y)>6||l.passengers>=12||s.gold>1e9-3)continue
       n.journey.aboard=true;(l.riders??=[]).push(who)
       post(n.account,s.day,'ticket',-3)
       v.residents.ride(who,{x:stop.x+.5,y:stop.y+.5})
       l.passengers++;l.tickets+=3;ledger.tickets+=3;r.income+=3;money(s,3,true)
     }
     for(const n of waiting(s,id).slice(0,Math.min(12-l.passengers,Math.floor((1e9-s.gold)/3)))){
       n.ride=l.id;n.path=[];n.wallet-=3;l.passengers++;l.tickets+=3;ledger.tickets+=3;r.income+=3;money(s,3,true)
     }
   }
   const left=l.path.length-1-l.distance
   l.speed=Math.min(1.45,l.speed+dt*.21,Math.sqrt(Math.max(0,.42*left)))
   l.distance=Math.min(l.path.length-1,l.distance+l.speed*dt)
   const pos=pointOn(l.path,l.distance)
   if(r.aboard===l.id){
     const changed=Math.floor(s.player.x/8)!==Math.floor(pos.x/8)||Math.floor(s.player.y/8)!==Math.floor(pos.y/8)
     Object.assign(s.player,pos)
     if(changed)v.discoverRegion()
   }
   for(const n of s.realm!.locals)if(n.ride===l.id)Object.assign(n,pos)
   for(const who of l.riders??[])v.residents.ride(who,pos)
   if(l.distance<l.path.length-1-.001)continue
   l.index+=l.direction
   if(!l.index||l.index===l.stops.length-1)l.direction*=-1
   const id=l.stops[l.index],p=station(s,id)!
   const store=r.stores[id]??={}
   for(const [item,n] of Object.entries(l.cargo))store[item]=(store[item]??0)+n
   l.cargo={}
   for(const n of s.realm!.locals)if(n.ride===l.id){
     delete n.ride;n.restUntil=s.day*1440+s.minute+120;n.place=id;n.x=p.x+3.5;n.y=p.y+2.5
     n.path=[...v.navigation.route(n,{x:p.x+4,y:p.y+6})]
   }
   for(const who of l.riders??[]){
     v.residents.ride(who,{x:p.x+4.5,y:p.y+2.5})
     const guest=s.residents[who]
     const trip=guest.journey
     delete guest.journey
     const dest=s.realm!.places.find(q=>q.id===id)!
     if(!trip?.returning)guest.visit={x:dest.x,y:dest.y,until:s.day*1440+s.minute+(trip?.leisure?70:200),back:id,line:l.id}
   }
   l.riders=[]
   if(r.aboard===l.id){
     delete r.aboard
     Object.assign(s.player,{x:p.x+.5,y:p.y+2.5})
     if(v.destination)v.guide(v.destination.point,v.destination.approach)
     checkArrival(s)
   }
   l.distance=l.speed=l.passengers=0;l.path=[];l.wait=l.interval
   if(l.retire)retireLine(s,l)
 }
}
