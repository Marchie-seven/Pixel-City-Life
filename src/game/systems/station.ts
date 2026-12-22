import type { GameState, Point } from '../../types/game'
import { installStation } from '../../data/town'
import { villagePoint, worldFor } from '../generation'
import { buildingAt, constructionObstacle, getTile, key, type World } from '../world'
import { clearingQuote, landCells, removeVegetation } from './landClearing'
import { entrance } from '../footprint'
import { zoned } from './zones'

// Origin is the western rail end. New appointments and upgrades share one plan.
export function stationPlan(origin:Point){
  const lots:{kind:string,x:number,y:number}[]=[]
  const site=(kind:string,x:number,y:number)=>lots.push({kind,x:origin.x+x,y:origin.y+y})
  for(let x=0;x<20;x+=5)site('town-rail-track',x,0)
  site('town-rail-end',20,0)
  for(let x=10;x<25;x+=5)site('town-rail-platform',x,1)
  site('town-rail-station',15,3)
  for(const x of [12,22])site('town-rail-signal',x,3)
  const roads=landCells(origin.x+13,origin.y+6,9,2)
  for(const x of [13,20])roads.push(...landCells(origin.x+x,origin.y+3,2,3))
  return {lots,roads}
}

export function stationOrigin(s:GameState){
  return villagePoint(s.seed,s.worldVersion,{x:25,y:39})
}

export function clearStation(s:GameState,world:World,{x,y}:Point,roads:Point[]=[]){
  const verge=[...landCells(x-1,y,27,3),...landCells(x+9,y+3,17,5),...roads]
  const cells=verge.filter(p=>!s.plots[key(p.x,p.y)]&&!zoned(s,p.x,p.y)&&!(key(p.x,p.y) in s.depleted))
  removeVegetation(s,clearingQuote(world,s,cells).vegetation)
}

// Schema 1: reserve an entire site before changing any saved entity. An incomplete
// existing railway or an incompatible content pack is left for manual inspection.
export function retrofitStation(s:GameState){
  if(!s.village || s.buildings.some(b=>b.kind.startsWith('town-rail-')))return
  const content={...s.content,buildings:[...s.content.buildings]}
  const existing=content.buildings.filter(d=>d.id.startsWith('town-rail-'))
  content.buildings=content.buildings.filter(d=>!d.id.startsWith('town-rail-'))
  installStation(content)
  if(content.buildings.length>240)return
  const defs=new Map(content.buildings.map(d=>[d.id,d]))
  if(existing.some(d=>{
    const plan=defs.get(d.id)
    return !plan||plan.width!==d.width||plan.height!==d.height||!!plan.walkable!==!!d.walkable
      ||plan.art!==d.art||d.jobs||d.housing||d.upkeep||d.revenue
  }))return
  // Keep existing labels and compatible authored definitions.
  if(existing.length){
    const ids=new Set(s.content.buildings.map(d=>d.id))
    content.buildings=[...s.content.buildings,...content.buildings.filter(d=>!ids.has(d.id))]
    content.translations={...content.translations,'zh-CN':{...content.translations?.['zh-CN'],...s.content.translations?.['zh-CN']}}
  }
  const stone=defs.get('stone-road')
  if(stone?.art!=='road'||!stone.walkable||stone.width!==1||stone.height!==1)return
  const world=worldFor(s.seed,s.worldVersion,s.worldType,true)
  const origin=stationOrigin(s)
  const pins=new Set(s.pins.map(p=>key(p.x,p.y)))
  const protectedCells=new Set<string>()
  // Never put a solid rail section across an existing door, including a worksite.
  for(const b of s.buildings){
    const d=defs.get(b.kind)!
    if(d.walkable||b.bridge)continue
    const door=entrance(b,d)
    const dx=b.orientation===1?-1:b.orientation===3?1:0
    const dy=b.orientation===2?-1:dx===0?1:0
    protectedCells.add(key(Math.floor(door.x)+dx,Math.floor(door.y)+dy))
  }
  for(const p of [s.player,...Object.values(s.residents),...(s.ecology?.animals??[])]){
    for(let x=Math.floor(p.x-.22);x<=Math.floor(p.x+.22);x++)
      for(let y=Math.floor(p.y-.22);y<=Math.floor(p.y+.22);y++)protectedCells.add(key(x,y))
  }
  const road=(x:number,y:number)=>{
    const b=buildingAt(s,x,y)
    return b&&!b.construction&&b.condition>0&&!b.bridge&&defs.get(b.kind)?.art==='road'
  }
  function free({x,y}:Point,walkable=false){
    const id=key(x,y),prop=world.props.get(id)
    return !pins.has(id)&&(walkable||!protectedCells.has(id))&&!buildingAt(s,x,y)&&!s.plots[id]&&!zoned(s,x,y)
      &&['grass','forest','soil','sand'].includes(getTile(world,x,y))
      &&!(prop&&(constructionObstacle(prop.kind)||prop.kind==='sign'))
  }
  // Try the original site first, then move inland. Join an existing street
  // with a two-wide L, reusing finished road cells without replacing them.
  for(let north=0;north<=8;north++)for(let west=0;west<=12;west++){
    const start={x:origin.x-west,y:origin.y-north}
    const {lots,roads}=stationPlan(start)
    if(!lots.every(b=>{
      const d=defs.get(b.kind)!
      return landCells(b.x,b.y,d.width,d.height).every(p=>free(p,d.walkable))
    }))continue
    for(let y=origin.y+8;y<=origin.y+15;y++)for(let x=origin.x+16;x<=origin.x+29;x++){
      if(!road(x,y)||!road(x+1,y))continue
      const cells=new Map<string,Point>()
      const link=[...roads,...landCells(start.x+16,start.y+6,x-start.x-14,2),...landCells(x,start.y+8,2,y-start.y-8)]
      if(!link.every(p=>road(p.x,p.y)||free(p,true)))continue
      for(const p of link)if(!road(p.x,p.y))cells.set(key(p.x,p.y),p)
      const ids=new Set(s.buildings.map(b=>b.uid))
      s.content=content
      for(const b of [...lots,...Array.from(cells.values(),p=>({...p,kind:'stone-road'}))]){
        let uid='preset-rail-'+key(b.x,b.y)
        while(ids.has(uid))uid+='-'
        ids.add(uid)
        s.buildings.push({...b,uid,level:1,condition:100,...(b.kind==='stone-road'?{}:{original:true})})
      }
      clearStation(s,world,start,[...cells.values()])
      return
    }
  }
}
