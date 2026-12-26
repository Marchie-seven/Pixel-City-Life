import {removeResidents} from './population'
import {editZone} from './zones'
import {Valley} from '../engine'
import {assignCareers} from './employment'
import {scenario} from './scenarios'
import {openFrontier,assumeOffice} from './frontier'
import {createLine,runRail} from './rail'
import {attachDebugRules,detachDebugRules,developerBuild} from './debugRules'
import {applyPlan,pathSegment} from './planning'
import {MINUTE_MS} from './clock'

export const templates={growth:'城镇发展',explore:'大地图探索',rail:'铁路交通',upgrade:'住房升级',combined:'千人综合',admin:'行政建设'}
export function lab(id:keyof typeof templates|'town',seed?:string){
 if(!developerBuild)throw Error('developer only')
 const s=scenario(id==='combined'?'stress':id==='town'?'town':'office',seed)
 if(id==='town')removeResidents(s,36,true)
 openFrontier(s)
 if(id==='explore'){s.region.alder!.shipments+=1;return s}
 s.rank=2;s.stage=Math.max(2,s.stage)
 s.realm!.transfer={target:'elm',rank:2,reached:true};s.departing=true
 Object.assign(s.player,{x:175.5,y:65.5})
 assumeOffice(s)
 Object.assign(s.bag,{brick:140,wood:500,stone:500})
 const v=new Valley(s)
 v.refresh()
 if(s.autoManage)assignCareers(v,true)
 if(id==='admin'){
   s.speed=1
   s.zoneOverlay=true
 }
 if(id==='upgrade'){
   const land=s.zones.find(z=>z.kind==='housing'&&z.grade===2)!
   editZone(s,'housing',{x:163,y:81,width:5,height:5},land.id,true)
   editZone(s,'housing',{x:163,y:81,width:5,height:5},undefined,false,1)
   editZone(s,'housing',{x:173,y:81,width:5,height:5},land.id,true)
   editZone(s,'housing',{x:173,y:81,width:5,height:5},undefined,false,3)
   s.autoManage=true
   const people=Object.values(s.residents)
   people.forEach((p,i)=>p.householdSize=1+i%4)
   people.forEach((p,i)=>Object.assign(p.account!,{savings:i%4===0?3800:(i+s.day*80)%people.length>=80&&i%8===3?7500:i%2?200:900,lastWage:i%4===0?66:14}))
   Object.assign(s.buildings.filter(b=>b.kind==='town-terrace').at(-1)!,{forSale:true,level:2})
 }
 if(id==='rail'||id==='combined'||id==='town'){
   attachDebugRules(s).switches={instantBuild:true,freeBuild:true}
   for(const [x,y,u,w] of [[186,45,214,45],[214,45,214,85],[214,85,281,85],[167,192,215,192],[215,192,270,192],[270,192,270,139],[270,139,270,85]]){
     const out=applyPlan(v,'road',pathSegment({x,y},{x:u,y:w}),'rail')
     if(!out.ok)throw Error(JSON.stringify([x,y,out.text]))
   }
   detachDebugRules(s)
   createLine(v,['home','elm'],12)
   createLine(v,['ford','port'],16)
   for(let i=0;i<24;i++)runRail(v,MINUTE_MS)
   const p=s.rail!.lines[0].path[8]
   if(id!=='town')Object.assign(s.player,{x:p.x+.5,y:p.y+2.5})
   s.speed=1
 }
 return s
}
