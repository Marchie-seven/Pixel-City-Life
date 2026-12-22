import type {Valley} from '../engine'
import type {Point} from '../../types/game'
import {roadType,buildingAt,key,getTile} from '../world'

// Offset each directed segment by one tile. Fill the outside bend, but
// leave the existing centre line and all bridge decks untouched.
export function widening(v:Valley,path:Point[],side:1|-1, fresh=false){
  const lane=new Map<string,Point>(),invalid:Point[]=[]
  const surface=new Map<string,string>()
  const type=(p:Point)=>roadType(v.world,v.state,p.x,p.y)
  const add=(p:Point,dx:number,dy:number)=>{
    if(type(p)==='bridge'||fresh&&getTile(v.world,p.x,p.y)==='water')return
    const x=p.x+dx,y=p.y+dy,id=key(x,y)
    if(roadType(v.world,v.state,x,y))return
    lane.set(id,{x,y})
    surface.set(id,fresh?'road':type(p)==='paved'?'stone-road':type(p)==='lit'?'town-lamps':type(p)==='brick'?'brick-road':'road')
    if(getTile(v.world,x,y)==='water'||buildingAt(v.state,x,y))invalid.push({x,y})
  }
  let prior:Point|undefined
  for(const [i,p] of path.entries()){
    if(!fresh&&(!type(p)||buildingAt(v.state,p.x,p.y)?.construction))invalid.push(p)
    if(!i)continue
    const a=path[i-1],dx=p.x-a.x,dy=p.y-a.y
    if(Math.abs(dx)+Math.abs(dy)!==1){invalid.push(p);continue}
    const x=-side*dy,y=side*dx
    add(a,x,y);add(p,x,y)
    if(prior&&prior.x*dx+prior.y*dy<0)add(a,x+prior.x,y+prior.y)
    prior={x,y}
  }
  if(path.length===1){
    if(fresh)add(path[0],0,side)
    else invalid.push(path[0])
  }
  return {cells:[...lane.values()],surface,invalid}
}
