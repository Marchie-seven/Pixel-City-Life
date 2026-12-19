import type {Building,GameState,Point} from '../../types/game'
import type {ResidentLife,Resident,Profession} from './residents'
import {entrance,footprint} from '../footprint'
import {roadType} from '../world'
import {landing} from './fishing'
import {banks} from './bridges'
import {demand,recipeOrder} from './operations'
import {eligibleDistrict,occupationDistrict} from './worksites'
import {openFields} from './fieldClimate'
import {rate,type hiringPlan} from './payroll'
import {professionTerms} from './career'

export type Blocker='district'|'unreachable'|'unavailable'|'budget'|'qualification'|'season'|'full'|'road'|'inactive'
export interface Offer {
  site:Building; role:Profession; point:Point; alternate?:Point
  capacity:number; slots:number; blocker?:Blocker; training:number
}
export function offer(s:GameState,life:ResidentLife,site:Building,role:Profession,capacity:number):Offer{
  const d=s.content.buildings.find(b=>b.id===site.kind)!
  const job:Offer={site,role,point:entrance(site,d),capacity,slots:capacity,training:d.minTraining??0}
  if(site.construction){
    job.training=0
    if(site.bridge)[job.point,job.alternate]=banks(site,site.bridge)
    return job
  }
  const closed=(blocker:Blocker)=>({...job,blocker,slots:0})
  if(!site.condition||site.suspended)return closed('inactive')
  if(role==='farmer'&&!openFields(s.day))return closed('season')
  if(d.requiresRoad){
    const {width,height}=footprint(d,site.orientation)
    let road=false
    for(let x=site.x;x<site.x+width;x++)if(roadType(life.world,s,x,site.y-1)||roadType(life.world,s,x,site.y+height))road=true
    for(let y=site.y;y<site.y+height;y++)if(roadType(life.world,s,site.x-1,y)||roadType(life.world,s,site.x+width,y))road=true
    if(!road)return closed('road')
  }
  const district=occupationDistrict(role)
  if(district&&!(role==='farmer'&&site.workZone===undefined)&&!eligibleDistrict(s,site,district))return closed('district')
  if(role==='miner'||role==='logger'){
    const issue=life.gatheringSite(site,role)
    if(issue!=='open')return closed(issue)
  }
  if(role==='farmer'&&!life.farms.hasFields())return closed('district')
  if(role==='herder'){
    const count=s.ecology?.animals.reduce((n,a)=>n+Number(a.pen===site.uid),0)??0
    job.slots=demand(d,capacity,count)
  }
  if(role==='fisher'){
    const shore=landing(s,life.world,site)
    if(!shore)return closed('district')
    job.point=shore.point
    job.slots=demand(d,capacity,shore.stock)
  }
  if(!job.slots)return closed('unavailable')
  if(d.operation==='recipe'){
    if(Object.entries(d.input).some(([id,n])=>(s.bag[id]??0)<n))return closed('unavailable')
    if(!recipeOrder(s,site,d))return closed('budget')
  }
  return job
}
export function assess(job:Offer,occupied:number,budget:ReturnType<typeof hiringPlan>,reserve=false){
  const wage=professionTerms[job.role].wage
  const standby=reserve&&(job.blocker==='season'||job.blocker==='district'&&['farmer','artisan','logger','miner'].includes(job.role))
  const room=Math.max(0,(standby?job.capacity:job.slots)-occupied)
  const cash=budget.available(job.site,job.role)
  const affordable=Math.min(job.capacity,Math.floor(budget.totalBudget(job.site,job.role)/wage))
  const vacancies=job.blocker&&!standby?0:Math.min(room,Math.floor(cash/wage))
  const reason:Blocker|undefined=(standby?undefined:job.blocker)??(!room?'full':!vacancies?'budget':undefined)
  return {cash,affordable,vacancies,reason,standby}
}
export function candidate(life:ResidentLife,job:Offer,p:Resident,cash:number):Blocker|undefined{
  if((p.training??0)<job.training)return 'qualification'
  if(rate(p,job.role)>cash)return 'budget'
  if(life.nav.canReach(p,job.point,job.site.bridge||job.role==='fisher'?0:3))return
  // A peninsula can offer two independent banks. Use the same fallback as work.
  if(job.role==='fisher'&&landing(life.state,life.world,job.site,point=>life.nav.canReach(p,point))?.stock)return
  if(job.alternate&&life.nav.canReach(p,job.alternate))return
  return 'unreachable'
}
