import { DAYS_PER_SEASON } from './calendar'
import { titles } from './leadership'
// Historical starting conditions for developer sessions and headless tests only.
import { createState, Valley } from '../engine'
import { GENERATOR_VERSION } from '../generation'
import { constructionObstacle, getTile, key, MAP_SIZE } from '../world'
import { appointNew } from '../../stores/session'
import { addResidents, removeResidents } from './population'
import { rehouse } from './housing'
import { listingPrice, reserve } from './residentEconomy'
import { editZone, legacyZones } from './zones'
import { refreshDailyQuest, metricKey } from './narrative'
import { cityStats, findBuilding, settle } from './economy'
import { technologies } from './research'
import { policies } from './governance'
import { regionState } from './region'
import { developerBuild, debugRules } from './debugRules'
import type { GameState, Point } from '../../types/game'
import type { Profession } from './residents'
import { MINUTE_MS } from './clock'

export const scenarioSeed = 'Foxglove-044'
const starter = { people:10, stage:0, rank:1, studies:0, laws:0, chapters:0, trade:0 }
const growth = {people:100,stage:1,rank:1,studies:4,laws:2,chapters:4,trade:20}
export const scenarios = {
  fisheries:starter, jobs: starter, payday: starter, poor: starter, buyer: starter, commission: starter,
  shortage:{...starter,people:12},
  stageGate:{people:titles[3].population,stage:titles[3].stage-1,rank:2,studies:6,laws:2,chapters:5,trade:titles[3].trade},
  economy100:growth,
  economy500:{people:500,stage:3,rank:3,studies:6,laws:4,chapters:5,trade:50},
  economy1000:{people:1000,stage:4,rank:4,studies:8,laws:7,chapters:6,trade:100},
  start:   { people:10, stage:0, rank:1, studies:0, laws:0, chapters:0, trade:0 },
  village: { people:80, stage:1, rank:1, studies:3, laws:2, chapters:4, trade:20 },
  town:    { people:260, stage:2, rank:2, studies:6, laws:3, chapters:5, trade:30 },
  city:    { people:600, stage:3, rank:3, studies:8, laws:5, chapters:6, trade:50 },
  stress:  { people:1000, stage:4, rank:4, studies:8, laws:7, chapters:6, trade:100 },
  score99: { people:titles[2].population, stage:titles[2].stage, rank:2, studies:8, laws:2, chapters:4, trade:20 },
  office:  { people:titles[2].population, stage:titles[2].stage, rank:1, studies:2, laws:2, chapters:4, trade:titles[2].trade-1 },
  paving:  { people:200, stage:2, rank:2, studies:6, laws:2, chapters:5, trade:20 },
} as const
export type Scenario = keyof typeof scenarios

// Expand from existing streets, keeping obstacles, plots and entrances intact.
function planBlocks(v: Valley) {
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
    const x=i%size,y=Math.floor(i/size), uid='lab-'+s.serial++
    reserve(kind,x,y)
    s.buildings.push({uid,kind,x,y,level,condition:100})
    if(kind==='road') streets.add(i)
    return uid
  }
  return (kind:string,level:number) => {
    const def=findBuilding(s,kind)!
    while(lots.length) {
      const i=lots.shift()!, cells=new Set<number>()
      for(let j=0;j<def.height;j++) for(let k=0;k<def.width;k++) cells.add(i+j*size+k)
      if([...cells].some(n=>!free.has(n))) continue
      const door=i+size*def.height+1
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

export function scenario(id:Scenario, seed=scenarioSeed) {
  if(!developerBuild || !Object.hasOwn(scenarios,id)) throw Error('Developer session required')
  const cfg=scenarios[id]
  const s=appointNew(createState(undefined,seed.trim()||scenarioSeed,undefined,GENERATOR_VERSION))
  s.speed=0
  const v=new Valley(s)
  if(id==='start') return s
  if(id==='fisheries'){
    s.tutorial.status='skipped'
    s.autoManage=true
    const cx=Math.floor(s.player.x),cy=Math.floor(s.player.y)
    for(let r=1;r<54;r++)for(let x=cx-r;x<=cx+r;x++)for(let y=cy-r;y<=cy+r;y++){
      if(Math.max(Math.abs(x-cx),Math.abs(y-cy))!==r||x<1||y<1||x>=MAP_SIZE-1||y>=MAP_SIZE-1||getTile(v.world,x,y)!=='water')continue
      const z=editZone(s,'fishing',{x,y,width:1,height:1})
      if(!z)continue
      for(let i=x-3;i<=x+2;i++)for(let j=y-3;j<=y+2;j++){
        if(v.build('fish-pier',i,j).ok)return s
      }
      s.zones=s.zones.filter(zone=>zone.id!==z.id)
    }
    throw Error('No accessible shore')
  }
  if(!cfg.stage){
    s.tutorial.status='skipped'
    s.autoManage=true
    if(id==='shortage'){ addResidents(s,cfg.people-s.population); rehouse(s); v.refresh() }
    if(id==='buyer'||id==='poor'){
      const house=s.buildings.find(b=>b.uid==='riverside')!
      house.forSale=true
      const p=s.residents.mira
      p.account!.savings=id==='poor'?1:listingPrice(s,house)+reserve(p)+100
    }
    if(id==='commission'){
      const origin=s.buildings.find(b=>b.uid==='homestead')!
      editZone(s,'housing',{x:origin.x-2,y:origin.y,width:2,height:2})
      s.residents.nora.account!.savings=1500
    }
    if(id==='payday'){
      const store=s.buildings.find(b=>b.uid==='supply')!
      editZone(s,'commerce',{x:store.x,y:store.y,width:2,height:2})
      v.refresh()
      v.setSpeed(1)
      for(let i=0;i<720;i++) v.tick(MINUTE_MS)
      v.setSpeed(0)
    }
    return s
  }
  s.rank=cfg.rank
  s.stage=cfg.stage
  s.governance.active=policies.slice(0,cfg.laws).map(p=>p.id)
  s.governance.points=id==='paving'?3:12
  s.research.unlocked=technologies.slice(0,cfg.studies).map(t=>t.id)
  s.satisfaction=88
  s.tutorial.status='skipped'
  // The prosperity boundary needs a day of actual harvest-season production.
  s.day = id === 'score99' ? 2 * DAYS_PER_SEASON + 10 : 10 + cfg.stage * 40
  s.region.alder={...regionState(s,'alder'),shipments:cfg.trade,relation:Math.floor(cfg.trade/5)}
  const build=planBlocks(v)
  const jobs: {uid:string; role:Profession; pos:Point}[]=[]
  function site(kind:string,role?:Profession,level=3) {
    const uid=build(kind,level), b=s.buildings.at(-1)!, def=findBuilding(s,kind)!
    if(role) for(let i=0;i<def.jobs*level;i++) jobs.push({uid,role,pos:{x:b.x+1.5,y:b.y+def.height+.5}})
  }
  while(cityStats(s).housing<cfg.people+3) site(s.stage>=2?'apartment':'cottage')
  if(s.stage>=1){
    for(let i=0;i<Math.ceil(cfg.people/100);i++) site('warehouse','hauler')
    site('workshop','artisan')
  }
  if(s.stage>=2) site('school','teacher')
  if(s.stage>=3) site('clinic')
  site('farm','farmer')
  site('market','merchant')
  while(jobs.length<cfg.people) {
    if(s.stage>=1) site('workshop','artisan')
    site('market','merchant')
    site('farm','farmer')
  }
  s.zones=legacyZones(s); s.zoneSerial=s.zones.length+1
  s.gold=15000+cfg.people*80
  s.bag={...s.bag,wood:40,stone:40,food:cfg.people*5}
  s.dayStock={...s.bag}
  // Actual previous-day production drives the prosperity report.
  addResidents(s,cfg.people-s.population)
  settle(s); s.day++
  removeResidents(s,s.population-cfg.people,true)
  rehouse(s)
  s.quests={}
  const story=s.content.quests.filter(q=>q.type==='main')
  for(const q of story.slice(0,cfg.chapters)){
    s.quests[q.id]={day:s.day-1,status:'complete',start:{}}
    for(const obj of q.objectives) if(obj.metric!=='population') s.counters[metricKey(obj.metric,obj.target)]=obj.count
    for(const reward of q.reward) if(reward.flag) s.flags.push(reward.flag)
  }
  s.trackedQuest=story[cfg.chapters]?.id??null
  refreshDailyQuest(s)
  v.refresh()
  let index=0
  for(const person of Object.values(s.residents)){
    if(person.profession || index>=Math.floor(cfg.people*.85)) continue
    const job=jobs[index++]
    const role = job.role==='hauler' ? (['hauler','logger','miner'] as const)[index%3]
      : job.role==='teacher' && index%2 ? 'researcher' : job.role
    Object.assign(person,job.pos,{profession:role,workplace:job.uid})
    const savings=20+index%30*11
    Object.assign(person.account!,{savings,lifetimeWages:savings+50})
  }
  s.autoManage=true
  return s
}

export function stepMinute(v:Valley) {
  const s=v.state, rules=debugRules(s)
  if(!rules) return
  const rate=rules.rate
  rules.rate=undefined
  s.speed=1
  try { v.tick(MINUTE_MS-s.clockCarry) }
  finally { s.speed=0; rules.rate=rate }
}

export function unlockPolicy(s:GameState,id:typeof policies[number]['id']) {
  if(!debugRules(s)) return
  const seen=new Set<string>()
  function grant(key:string) {
    const policy=policies.find(p=>p.id===key)
    if(!policy || seen.has(key)) return
    seen.add(key)
    policy.requires.forEach(grant)
    if(!s.governance.active.includes(policy.id)) s.governance.active.push(policy.id)
  }
  grant(id)
}
