import type {Building,GameState,Point} from '../../types/game'
import type {Zone} from './zones'
import {getTile,isBlocked,buildingAt,type World} from '../world'
import {surfaceAt} from '../hydrology'
import {seasonOf} from './calendar'
import {fishery} from '../../data/fishing'
import {empty} from './payroll'
import {money} from './economy'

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
export function landing(s:GameState,w:World,b:Pick<Building,'kind'|'x'|'y'|'workZone'>){
  const inside=(x:number,y:number)=>x>=b.x&&x<b.x+2&&y>=b.y&&y<b.y+2
  let touches=false
  let best:{point:Point;water:Point;zone:number;stock:number}|undefined
  for(let y=b.y-1;y<=b.y+2;y++)for(let x=b.x-1;x<=b.x+2;x++){
    if(inside(x,y))continue
    if(getTile(w,x,y)==='water'&&(inside(x,b.y)||inside(b.x,y)))touches=true
    if(isBlocked(w,s,x,y)||getTile(w,x,y)==='water')continue
    for(const [dx,dy] of [[0,-1],[1,0],[0,1],[-1,0]]){
      const i=x+dx,j=y+dy
      if(getTile(w,i,j)!=='water'||buildingAt(s,i,j))continue
      const z=s.zones.find(z=>z.kind==='fishing'&&(b.workZone===undefined||b.workZone===z.id)&&z.bounds.some(r=>i>=r.x&&i<r.x+r.width&&j>=r.y&&j<r.y+r.height))
      if(!z)continue
      const stock=available(s,pool(w,i,j))
      if(!best||stock>best.stock)best={point:{x:x+.5,y:y+.5},water:{x:i,y:j},zone:z.id,stock}
    }
  }
  if(b.kind!=='fish-pier'||touches)return best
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
export function openFisheries(s:GameState){
  for(const b of s.buildings){
    if(!fishery(b.kind)||b.construction||s.units?.['site:'+b.uid])continue
    const advance=Math.min(80,Math.floor(s.gold/8))
    money(s,-advance,true)
    ;(s.units??={})['site:'+b.uid]={...empty(),balance:advance}
  }
}
