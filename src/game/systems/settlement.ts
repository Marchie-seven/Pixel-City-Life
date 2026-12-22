import {stationOrigin,stationPlan,clearStation} from './station'
import {installStation} from '../../data/town'
import {createState,Valley} from '../engine'
import {GENERATOR_VERSION,villagePoint} from '../generation'
import {constructionObstacle,getTile,key,MAP_SIZE,region} from '../world'
import {findBuilding} from './economy'
import {legacyZones,editZone} from './zones'
import {addResidents} from './population'
import {assignCareers} from './employment'
import {rehouse} from './housing'
import type {GameState} from '../../types/game'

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

// The original settlement is frozen in the same slot. Only the new town ticks.
export function takeOffice(village:GameState){
  if(!village.departing || village.rank!==2 || village.village)throw Error('Invalid appointment')
  const seed=village.seed==='Alder-Harbour9'?'Alder-Harbour3':'Alder-Harbour9'
  const s=createState('榆湾镇',seed,undefined,GENERATOR_VERSION)
  s.rank=2;s.stage=2;s.day=village.day;s.minute=village.minute;s.weather=village.weather
  s.speed=village.speed;s.resumeSpeed=village.resumeSpeed;s.player.energy=village.player.energy
  s.governance=structuredClone(village.governance)
  s.research=structuredClone(village.research)
  s.region=structuredClone(village.region)
  s.flags=[...village.flags];s.reputation=village.reputation
  s.tutorial.status='skipped'
  s.quests=Object.fromEntries(Object.entries(structuredClone(village.quests)).filter(([id])=>s.content.quests.some(q=>q.id===id)))
  s.trackedQuest=village.trackedQuest && s.quests[village.trackedQuest]?village.trackedQuest:null
  for(const [key,n] of Object.entries(village.counters))if(!['sitePay','publicPay','privatePay','startupToday','retainedToday','consumptionDay'].includes(key))s.counters[key]=n
  s.notices=structuredClone(village.notices)
  s.autoManage=village.autoManage
  s.village=structuredClone(village)
  delete s.village.departing
  layOutTown(s)
  addResidents(s,200-s.population)
  rehouse(s)
  const v=new Valley(s)
  clearStation(s,v.world,stationOrigin(s))
  v.refresh()
  assignCareers(v,true)
  return s
}

// Local coordinates follow the promotion film from west to east. These are
// starting lots in a new world only. Loading a save never respawns them.
function layOutTown(s:GameState){
  const at=(x:number,y:number)=>villagePoint(s.seed,s.worldVersion,{x,y})
  s.buildings=[];s.plots={};s.homes={}
  const site=(kind:string,x:number,y:number,level=1,uid='town-'+s.serial++)=>{
    s.buildings.push({uid,kind,...at(x,y),level,condition:100,...(kind.startsWith('town-rail-')?{original:true}:{})})
  }
  // Lots are aligned by their south door, never by the top of the roof.
  function front(kind:string,x:number,streetY:number,level=1,uid?:string){
    site(kind,x,streetY-findBuilding(s,kind)!.height,level,uid)
  }
  for(const x of [43,48,55,60,65,72])front('town-terrace',x,52,2)
  for(const x of [55,60,65,72])front('town-flats',x,59,2)
  front('warehouse',77,52,3);front('warehouse',77,59,2)
  front('town-timber',43,59);front('town-kiln',48,59)
  front('town-masonry',43,66);front('town-tools',48,66)
  front('town-depot',43,72,3)
  front('builders-guild',48,72,1,'village-guild')
  front('roadworks',51,72,1,'village-roads')
  front('town-infirmary',55,66);front('town-council',60,66);front('town-academy',65,66)
  front('town-grocer',72,66,2);front('town-grocer',76,66,2)
  front('town-arcade',55,72,2);front('town-arcade',65,72,2)
  front('town-grocer',72,72,2,'supply')
  for(const x of [76,78])front('market',x,72,2)
  for(const x of [55,58,61,64,67,72])front('farm',x,76,2,x===55?'cooperative':undefined)
  for(let x=76;x<=81;x++)for(let y=74;y<=76;y++){
    const p=at(x,y)
    s.plots[key(p.x,p.y)]={...p,crop:s.content.crops[0].id,growth:1,watered:false,planted:s.day}
  }
  // Paint paired lanes into one cell map so intersections bill and render once.
  const paving=new Map<string,string>()
  function street(x:number,y:number,w:number,h:number,kind='stone-road'){
    for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)paving.set(key(i,j),kind)
  }
  for(const x of [41,53,70])street(x,47,2,31)
  for(const y of [52,59,72])street(41,y,39,2)
  street(53,76,22,2,'road')
  street(41,66,39,1,'town-lamps')
  street(41,67,39,1,'brick-road')
  // The lake lies east of x=49. Leave the western alignment open for extension.
  installStation(s.content)
  const station=stationPlan({x:25,y:39})
  for(const b of station.lots)site(b.kind,b.x,b.y)
  for(const p of station.roads)street(p.x,p.y,1,1)
  // A recessed square leaves the through lanes clear of both gardens.
  street(60,68,5,4)
  for(const x of [60,63]){
    site('park',x,69)
    for(let i=x;i<x+2;i++)for(let j=69;j<71;j++)paving.delete(key(i,j))
  }
  for(const [point,kind] of paving){
    const [x,y]=point.split(',').map(Number)
    site(kind,x,y)
  }
  // Avoid the legacy migration's overlapping 47-tile resource buffers.
  s.zones=legacyZones(s).filter(z=>z.kind!=='forestry'&&z.kind!=='mining'&&z.kind!=='agriculture')
  s.zoneSerial=Math.max(...s.zones.map(z=>z.id))+1
  editZone(s,'agriculture',{...at(76,74),width:6,height:4})
  editZone(s,'housing',{...at(80,50),width:3,height:22})
  editZone(s,'industry',{...at(43,74),width:10,height:5})
  editZone(s,'forestry',{...at(25,48),width:14,height:12})
  editZone(s,'mining',{...at(25,61),width:14,height:12})
  s.zoneOverlay=false
  s.bag={...s.bag,wood:485,stone:335,food:420,brick:36,lumber:16}
  s.dayStock={...s.bag}
  Object.assign(s.player,at(62.5,67.5))
  s.discovered=[region(s.player.x,s.player.y)]
}
