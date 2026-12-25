import type {Valley} from '../engine'
import {constructionObstacle,getTile,key,MAP_SIZE} from '../world'
import {findBuilding} from './economy'

// Expand from existing streets, keeping obstacles, plots and entrances intact.
export function planBlocks(v: Valley) {
  const s = v.state, size = MAP_SIZE
  const free = new Set<number>(), streets = new Set<number>()
  for (let i=0; i<size*size; i++) {
    const x=i%size, y=Math.floor(i/size), tile=getTile(v.world,x,y)
    const id=key(x,y), prop=v.world.props.get(id)
    if (tile==='road' || tile==='bridge') streets.add(i)
    else if (['grass','forest','soil'].includes(tile) && !s.plots[id] && !(prop && constructionObstacle(prop.kind))) free.add(i)
  }
  function reserve(kind:string,x:number,y:number) {
    const def=findBuilding(s,kind)!
    for(let j=0;j<def.height;j++) for(let i=0;i<def.width;i++) free.delete((y+j)*size+x+i)
  }
  for(const b of s.buildings) reserve(b.kind,b.x,b.y)
  free.delete(Math.floor(s.player.y)*size+Math.floor(s.player.x))
  const center = s.player
  const distance = (i:number) => Math.abs(i%size-center.x)+Math.abs(Math.floor(i/size)-center.y)
  const lots=Array.from(free).filter(i=>i%size%4===1 && Math.floor(i/size)%4===1 && i%size<size-4 && i<size*(size-4)).sort((a,b)=>distance(a)-distance(b))
  function place(kind:string,i:number,level:number) {
    const x=i%size,y=Math.floor(i/size), uid='block-'+s.serial++
    reserve(kind,x,y)
    s.buildings.push({uid,kind,x,y,level,condition:100})
    if(kind==='road') streets.add(i)
    return uid
  }
  return (kind:string,level:number) => {
    const def=findBuilding(s,kind)!
    for(const i of lots) {
      const cells=new Set<number>()
      for(let j=0;j<def.height;j++) for(let k=0;k<def.width;k++) cells.add(i+j*size+k)
      if([...cells].some(n=>!free.has(n))) continue
      if(i%size+def.width>size || Math.floor(i/size)+def.height>=size)continue
      const door=i+size*def.height+Math.floor(def.width/2)
      if(!free.has(door) && !streets.has(door)) continue
      const queue=[door], parents=new Map([[door,-1]])
      for(const cur of queue) {
        if(streets.has(cur)){
          for(let n=parents.get(cur)!;n!==-1;n=parents.get(n)!) place('road',n,1)
          return place(kind,i,level)
        }
        if(queue.length>600) break
        for(const n of [cur-1,cur+1,cur-size,cur+size]){
          if(Math.abs(n%size-cur%size)>1 || parents.has(n) || cells.has(n) || !(free.has(n)||streets.has(n))) continue
          parents.set(n,cur); queue.push(n)
        }
      }
    }
    throw Error('No accessible lot')
  }
}
