import type { GameState, Building, Point, Resources } from '../../types/game'
import { isPen, ranches, type PenKind } from '../../data/husbandry'
import { MAP_SIZE, getTile, isBlocked, key, noise, roadType, type World } from '../world'
import { footprint } from '../footprint'
import { seasonOf } from './calendar'
import { zoned } from './zones'
import { storageSpace, updateBag } from './economy'
import { tagStock } from './supply'
import { industryDay } from './production'
import {purchase,careSize,operating} from './operations'

export const ages={deer:28,rabbit:9,boar:20,chicken:10,cow:26,sheep:19,pig:12}
export type Species=keyof typeof ages
export interface Animal extends Point {
  id:number; species:Species; age:number; hunger:number; health:number; cooldown:number
  pen?:string; activity:'roam'|'rest'|'graze'; from?:Point; moved?:number
}
interface Pen {crew?:string[];ordered?:number;kind:PenKind; feed:number; cared:number; spent:number; consumed:number; short:boolean; lastCost:number; lastUsed:number}
export interface Ecology {animals:Animal[]; pens:Record<string,Pen>; serial:number; lastDay:number}
export const phase=(a:Animal)=>a.age<ages[a.species]?'young':a.age>=ages[a.species]*9?'old':'adult'
const wild=['deer','rabbit','boar'] as const
function spawn(e:Ecology,species:Species,p:Point,pen?:string,baby=false){
  const id=++e.serial
  e.animals.push({id,species,age:baby?0:ages[species]+id%(pen?8:ages[species]*5),hunger:10,health:100,cooldown:id%5,activity:'rest',x:p.x,y:p.y,pen})
}
function land(s:GameState,w:World,x:number,y:number){
  const t=getTile(w,x,y)
  return (t==='grass'||t==='forest')&&!s.plots[key(x,y)]&&!isBlocked(w,s,x,y)&&!roadType(w,s,x,y)
}
export function pasture(s:GameState,w:World,x:number,y:number,width:number,height:number){
  const grass:Point[]=[]
  let road=false
  for(let j=y-2;j<y+height+2;j++)for(let i=x-2;i<x+width+2;i++){
    const d=Math.max(x-i,0,i-x-width+1)+Math.max(y-j,0,j-y-height+1)
    if(!d)continue
    if(d===1&&roadType(w,s,i,j))road=true
    if(zoned(s,i,j,'livestock')&&land(s,w,i,j))grass.push({x:i,y:j})
  }
  return {road,grass}
}
const penSites=new WeakMap<GameState,Map<string,Building>>()
export function syncAnimals(s:GameState,w:World){
  if(!s.ecology){
    const e:Ecology=s.ecology={animals:[],pens:{},serial:0,lastDay:0}
    for(const species of wild){
      let left=16
      for(let i=0;i<800&&left;i++){
        const x=Math.floor(noise(i,e.serial,w.seed)*(w.size??MAP_SIZE)),y=Math.floor(noise(i+901,e.serial,w.seed)*(w.size??MAP_SIZE))
        if(!land(s,w,x,y)||species==='boar'&&getTile(w,x,y)!=='forest'||species==='rabbit'&&getTile(w,x,y)!=='grass')continue
        spawn(e,species,{x,y});left--
      }
    }
  }
  const e=s.ecology
  const active=new Map<string,Building>()
  penSites.set(s,active)
  for(const b of s.buildings){
    if(!isPen(b.kind))continue
    active.set(b.uid,b)
    if(b.construction||e.pens[b.uid])continue
    const size=footprint(s.content.buildings.find(d=>d.id===b.kind)!,b.orientation??0)
    const {grass}=pasture(s,w,b.x,b.y,size.width,size.height)
    if(!grass.length)continue
    const r=ranches[b.kind]
    e.pens[b.uid]={kind:b.kind,feed:0,cared:0,spent:0,consumed:0,short:false,lastCost:0,lastUsed:0}
    for(let i=0;i<4;i++)spawn(e,r.species,grass[i%grass.length],b.uid)
  }
  for(const id of Object.keys(e.pens))if(!active.has(id)){
    delete e.pens[id]
    e.animals=e.animals.filter(a=>a.pen!==id)
  }
}

export function stepFraction(a:Animal,minute:number){
  return Math.min(1,Math.max(0,(minute-(a.moved??0))/4))
}
export function animalAt(s:GameState,point:Point,minute:number){
  return s.ecology?.animals.find(a=>{
    const left=1-stepFraction(a,minute)
    return Math.round(a.x+left*((a.from?.x??a.x)-a.x))===point.x
      &&Math.round(a.y+left*((a.from?.y??a.y)-a.y))===point.y
  })
}

export function moveAnimals(s:GameState,w:World){
  const e=s.ecology
  if(!e)return
  const winter=seasonOf(s.day)==='Winter'
  for(let i=s.minute%8;i<e.animals.length;i+=8){
    const a=e.animals[i], roll=noise(s.minute,a.id,w.seed+s.day)
    if(roll<(winter ? .76 : .16)+(phase(a)==='old' ? .16 : 0)){a.activity='rest';continue}
    const d=Math.floor(noise(a.id,s.minute,w.seed+s.day)*4)
    const x=a.x+[0,1,0,-1][d],y=a.y+[-1,0,1,0][d]
    if(!land(s,w,x,y))continue
    if(a.pen){
      if(!zoned(s,x,y,'livestock'))continue
      const b=penSites.get(s)?.get(a.pen)
      if(!b||Math.hypot(x-b.x,y-b.y)>7)continue
    }
    a.from={x:a.x,y:a.y};a.moved=s.day*1440+s.minute
    a.x=x;a.y=y
    a.activity=roll>.74?'graze':'roam'
    if(!a.pen&&a.activity==='graze')a.hunger=Math.max(0,a.hunger-(winter?1:4))
  }
}

// Spread natural deaths across cohorts, including after many skipped nights.
const survives=(a:Animal)=>a.health>0 && a.age<ages[a.species]*(10+a.id%5)
export function animalDay(s:GameState,w:World){
  syncAnimals(s,w)
  const e=s.ecology!
  if(e.lastDay===s.day)return
  e.lastDay=s.day
  const season=seasonOf(s.day),winter=season==='Winter'
  const groups=new Map<string,Animal[]>()
  // Prepared troughs remain usable on a missed shift, without free produce.
  const unattended=new Map<string,Animal[]>()
  for(const a of e.animals)if(a.pen&&e.pens[a.pen].cared!==s.day){
    if(!unattended.has(a.pen))unattended.set(a.pen,[])
    unattended.get(a.pen)!.push(a)
  }
  for(const [uid,herd] of unattended)feedHerd(e.pens[uid],herd,winter)
  for(const a of e.animals){
    const k=a.pen??a.species
    if(!a.pen||a.hunger<55)a.age++;a.cooldown=Math.max(0,a.cooldown-1)
    a.hunger=Math.min(100,a.hunger+(a.pen?(winter?34:24):winter?2:0))
    if(!a.pen&&!winter)a.hunger=Math.max(0,a.hunger-(season==='Autumn'?14:8))
    a.health=Math.max(0,Math.min(100,a.health+(a.hunger>75?-10:3)))
    if(!survives(a))continue
    if(!groups.has(k))groups.set(k,[])
    groups.get(k)!.push(a)
  }
  e.animals=e.animals.filter(survives)
  for(const [k,group] of groups){
    const pen=e.pens[k]
    const cap=pen?ranches[pen.kind].capacity:32
    if(group.length>=cap||pen&&(pen.short||pen.cared!==s.day))continue
    const ready=group.filter(a=>phase(a)==='adult'&&!a.cooldown&&a.health>=70&&a.hunger<45)
    for(let i=1;i<ready.length&&group.length+Math.floor(i/2)<cap;i+=2){
      const a=ready[i]
      if(noise(a.id,s.day,w.seed)>({Spring:.62,Summer:.37,Autumn:.25,Winter:.04}[season]))continue
      if(!land(s,w,a.x,a.y)||pen&&!zoned(s,a.x,a.y,'livestock'))continue
      spawn(e,a.species,a,a.pen,true)
      a.cooldown=ready[i-1].cooldown=ages[a.species]
      if(!pen)break
    }
  }
  for(const pen of Object.values(e.pens)){
    pen.lastCost=pen.spent;pen.lastUsed=pen.consumed;pen.spent=pen.consumed=0
  }
}

export const fodder=['wheat','turnip','carrot','pumpkin','bean','food']
export const dailyFeed=(n:number,winter:boolean)=>Math.ceil(n/(winter?6:10))
export function feedTarget(count:number,day:number){
  const season=seasonOf(day)
  return season==='Autumn'?dailyFeed(count,true)*28+dailyFeed(count,false):dailyFeed(count,season==='Winter')*3
}
function feedHerd(p:Pen,herd:Animal[],winter:boolean){
  const need=dailyFeed(herd.length,winter)
  p.short=p.feed<need
  const eaten=Math.min(need,p.feed)
  p.feed-=eaten;p.consumed+=eaten
  for(const a of herd)a.hunger=Math.max(0,a.hunger-Math.floor(40*eaten/need))
}
// Orders are independent of the worker's arrival. Debit tagged farm lots
// before public stores and settle the matching invoice without the treasury.
export function procure(s:GameState,uid:string,count:number){
  const p=s.ecology?.pens[uid],buyer=s.units?.['site:'+uid]
  if(!p||!buyer||!count||p.ordered===s.day)return
  p.ordered=s.day
  const target=feedTarget(count,s.day)
  const grain=fodder.reduce((n,id)=>n+(s.bag[id]??0),0)
  let left=Math.min(target-p.feed,buyer.balance-buyer.debt-6,grain-Math.ceil(s.population/3))
  if(left<=0)return
  const order=(item:string,n:number,seller?:string)=>{
    if(n>0&&purchase(s,uid,item,n,seller)){
      p.spent+=n;p.feed+=n;left-=n
    }
  }
  for(const item of fodder){
    const lots=s.logistics.provenance[item]
    if(!lots)continue
    for(const [seller,amount] of Object.entries(lots)){
      const account=s.units?.['site:'+seller]
      if(!account||seller===uid)continue
      const n=Math.min(amount,left,s.bag[item]??0,1e9-account.balance)
      if(n<=0)continue
      order(item,n,seller)
      if(!left)return
    }
  }
  for(const item of fodder){
    // A capped or unavailable seller's lots must never be invoiced as public grain.
    const tagged=Object.values(s.logistics.provenance[item]??{}).reduce((sum,v)=>sum+v,0)
    const n=Math.min(left,(s.bag[item]??0)-tagged,1e9-s.gold)
    order(item,n)
    if(!left)return
  }
}
export function orderFeed(s:GameState){
  if(!s.ecology)return
  const counts=new Map<string,number>()
  for(const a of s.ecology.animals)if(a.pen)counts.set(a.pen,(counts.get(a.pen)??0)+1)
  for(const b of s.buildings)if(operating(b)&&counts.has(b.uid))procure(s,b.uid,counts.get(b.uid)!)
}

export function needsCare(s:GameState,b:Building,id:string){
  const pen=s.ecology?.pens[b.uid]
  if(!pen||!operating(b))return false
  const count=s.ecology!.animals.reduce((n,a)=>n+Number(a.pen===b.uid),0)
  if(!count)return false
  return pen.cared!==s.day||!!pen.crew&&!pen.short&&!pen.crew.includes(id)&&pen.crew.length*careSize<count
}
export function tend(s:GameState,b:Building,id?:string){
  const e=s.ecology!,p=e.pens[b.uid],unit=s.units?.['site:'+b.uid]
  if(!p||!unit||!operating(b)||(id?!needsCare(s,b,id):p.cared===s.day))return
  const herd=e.animals.filter(a=>a.pen===b.uid)
  if(!herd.length)return
  const r=ranches[p.kind],season=seasonOf(s.day)
  if(p.cared!==s.day){
    procure(s,b.uid,herd.length)
    p.cared=s.day
    p.crew=id?[]:undefined
    feedHerd(p,herd,season==='Winter')
  }
  if(p.short)return
  const offset=(p.crew?.length??0)*careSize
  if(id)p.crew!.push(id)
  const adults=herd.filter(a=>phase(a)!=='young'&&a.health>=65&&a.hunger<50)
  let space=storageSpace(s)
  const products:Resources={}
  // Retain a breeding cohort. Sell the oldest animal first so replacement
  // adults do not all disappear while the founders age together.
  if(!offset&&adults.length>4&&space>0){
    adults.sort((a,b)=>a.age-b.age)
    const animal=adults.pop()!
    e.animals=e.animals.filter(a=>a!==animal)
    products[r.meat]=Math.min(3,space);space-=products[r.meat]
  }
  // Don't fill the town's shared store with unsold perishables.
  const onHand=s.logistics.provenance[r.product]?.[b.uid]??0
  const output=Math.min(space,Math.max(0,herd.length*2-onHand),Math.floor(adults.slice(offset,id?offset+careSize:undefined).filter(a=>phase(a)==='adult').length*(season==='Winter' ? .65 : 1)))
  if(output&&r.product)products[r.product]=output
  const row=industryDay(s,b.uid)
  row.attempts++
  if(Object.keys(products).length)row.batches++
  updateBag(s,products,'production',b.uid)
  tagStock(s,b.uid,products)
}