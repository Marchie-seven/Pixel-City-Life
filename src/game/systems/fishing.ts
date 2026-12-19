import type {Building,GameState,Point} from '../../types/game'
import type {Zone} from './zones'
import {inBounds,roadNeighbors,getTile,isBlocked,buildingAt,type World} from '../world'
import {surfaceAt} from '../hydrology'
import {seasonOf} from './calendar'
import {fishery} from '../../data/fishing'

export const fishingClimate={
  Spring:{growth:4,catch:3},Summer:{growth:3,catch:4},
  Autumn:{growth:2,catch:4},Winter:{growth:1,catch:1}
}
export type FishBank={remaining:number;day:number}
type Water='sea'|'lake'|'river'
const capacity={sea:80,lake:48,river:36}
export function waterKind(w:World,x:number,y:number):Water|undefined{
  if(getTile(w,x,y)!=='water')return
  const surface=surfaceAt(w,x,y)
  if(surface==='sea'||surface==='lake'||surface==='river')return surface
  // Older maps have no water classification. Only short inland channels qualify.
  const width=(dx:number,dy:number)=>{
    let n=1
    for(const sign of [-1,1])for(let i=1;i<=10;i++){
      if(getTile(w,x+sign*i*dx,y+sign*i*dy)!=='water')break
      n++
    }
    return n
  }
  return Math.min(width(1,0),width(0,1))<=8?'river':'lake'
}
// Catchment IDs belong to the terrain. Editing zones cannot replenish a stock.
function pool(w:World,x:number,y:number){
  const kind=waterKind(w,x,y)!
  return {id:kind+'-'+Math.floor(x/8)+'-'+Math.floor(y/8),cap:capacity[kind],kind}
}
function available(s:GameState,k:ReturnType<typeof pool>){
  const bank=s.fisheries?.[k.id]
  if(!bank)return k.cap
  let n=bank.remaining
  for(let d=Math.max(bank.day,s.day-k.cap);d<s.day&&n<k.cap;d++)
    n+=fishingClimate[seasonOf(d)].growth
  return Math.min(k.cap,n)
}
export function fishZone(s:GameState,w:World,zone:Zone){
  const pools=new Map<string,ReturnType<typeof pool>>()
  for(const r of zone.bounds)for(let y=r.y;y<r.y+r.height;y++)for(let x=r.x;x<r.x+r.width;x++){
    if(!waterKind(w,x,y)||buildingAt(s,x,y))continue
    const k=pool(w,x,y)
    pools.set(k.id,k)
  }
  let count=0,limit=0
  for(const k of pools.values()){count+=available(s,k);limit+=k.cap}
  const sites=s.buildings.filter(b=>fishery(b.kind)&&!b.construction&&landing(s,w,b)?.zone===zone.id)
  const assigned=new Set(sites.map(b=>b.uid))
  const workers=Object.values(s.residents).filter(p=>p.profession==='fisher'&&p.workplace&&assigned.has(p.workplace)).length
  return {count,limit,workers,sites:sites.length}
}
// Search outwards along walkable shore, never across the proposed footprint.
export function landing(s:GameState,w:World,b:Pick<Building,'kind'|'x'|'y'|'workZone'>,reachable?:(point:Point)=>boolean){
  const zones=s.zones.filter(z=>z.kind==='fishing'&&(b.workZone===undefined||b.workZone===z.id))
  if(!zones.length)return
  const reach=b.kind==='fish-pier'?2:5
  const seen=new Set<number>(),queue:{x:number;y:number;steps:number}[]=[]
  function visit(x:number,y:number,steps:number){
    if(!inBounds(x,y)||(x>=b.x&&x<b.x+2&&y>=b.y&&y<b.y+2))return
    const id=y*256+x
    if(seen.has(id))return
    seen.add(id)
    if(!isBlocked(w,s,x,y)&&getTile(w,x,y)!=='water')queue.push({x,y,steps})
  }
  for(let offset=0;offset<2;offset++){
    visit(b.x+offset,b.y-1,1);visit(b.x+offset,b.y+2,1)
    visit(b.x-1,b.y+offset,1);visit(b.x+2,b.y+offset,1)
  }
  let best:{point:Point;water:Point;zone:number;stock:number}|undefined
  for(const {x,y,steps} of queue){
    for(const [dx,dy] of roadNeighbors){
      const i=x+dx,j=y+dy
      if(getTile(w,i,j)!=='water'){
        if(steps<reach)visit(i,j,steps+1)
        continue
      }
      if(buildingAt(s,i,j))continue
      const z=zones.find(z=>z.bounds.some(r=>i>=r.x&&i<r.x+r.width&&j>=r.y&&j<r.y+r.height))
      if(!z)continue
      const stock=available(s,pool(w,i,j))
      if(best&&best.stock>=stock)continue
      const point={x:x+.5,y:y+.5}
      if(!reachable||reachable(point))best={point,water:{x:i,y:j},zone:z.id,stock}
    }
  }
  return best
}
export function fishCatch(s:GameState,w:World,b:Building,target:Point){
  if(!waterKind(w,target.x,target.y)||buildingAt(s,target.x,target.y))return 0
  const k=pool(w,target.x,target.y),stock=available(s,k)
  if(!stock)return 0
  const base=fishingClimate[seasonOf(s.day)].catch+(b.kind==='fish-pier'?1:0)
  const amount=Math.min(stock,Math.ceil(base*stock/k.cap))
  ;(s.fisheries??={})[k.id]={remaining:stock-amount,day:s.day}
  return amount
}
