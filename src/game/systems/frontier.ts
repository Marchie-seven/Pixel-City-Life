import type {Building,GameState,Point,Tile} from '../../types/game'
import {labelKey} from '../../types/localization'
import {addResidents} from './population'
import {populationLimit} from './stageProgress'
import {surveyDistricts} from '../naturalDistricts'
import {editZone} from './zones'
import {installStation} from '../../data/town'
import {stationPlan} from './station'
import {WORLD_SIZE as N,key,noise,type World} from '../world'
import {minerals} from '../../data/minerals'
import {villagePoint} from '../generation'

export interface Place extends Point {id:string;name:string;town:boolean;station?:string}
export interface Local extends Point {id:string;place:string;home:string;wallet:number;restUntil?:number;ride?:number;path:Point[]}
export interface Realm {
 households?:Record<string,string[]>
 places:Place[];lots:Building[];locals:Local[];office:string
 transfer?:{target:string;rank:number;reached:boolean;awarded?:boolean}
}
// A legacy appointment already paid the award. Resume at the field objective.
export function migrateTransfer(s:GameState){
 if(!s.departing||s.realm)return
 openFrontier(s)
 delete s.departing
 s.rank=1
 s.realm!.transfer={rank:2,target:'elm',reached:false,awarded:true}
}
export function openFrontier(s:GameState){
 if(s.realm)return
 installStation(s.content)
 if(!s.content.buildings.some(d=>d.id==='rail'))s.content.buildings.push({id:'rail',name:'Railway',description:'Steam railway',art:'road',width:1,height:1,walkable:true,stage:0,price:65,materials:{wood:2,stone:3},upkeep:0,housing:0,jobs:0,amenity:0,revenue:0,input:{},output:{}})
 const dictionary=s.content.translations?.['zh-CN']
 if(dictionary){
   dictionary[labelKey('buildings','rail','name')]='铁路'
   dictionary[labelKey('buildings','rail','description')]='连通车站供蒸汽列车通行，可与道路交叉。'
 }
 const old=s.buildings.find(b=>b.kind==='town-rail-station')
 const home:Place={id:'home',name:s.name,town:!!s.village,station:old?.uid,...villagePoint(s.seed,s.worldVersion,{x:63,y:64})}
 const places:Place[]=[home,{id:'elm',name:s.village?'白榆镇':'榆湾镇',town:true,x:178,y:65},{id:'port',name:'赤松镇',town:true,x:298,y:105},
 {id:'ford',name:'石渡村',town:false,x:159,y:212},{id:'pine',name:'青林村',town:false,x:308,y:276},{id:'reed',name:'芦湾村',town:false,x:74,y:302}]
 const realm:Realm=s.realm={places,office:'home',lots:[],locals:[]}
 s.rail={lines:[],next:1,stores:{},income:0,expenses:0,freight:0}
 if(!old){
   const plan=stationPlan({x:131,y:112})
   for(const b of plan.lots){
     const uid='halt-'+key(b.x,b.y)
     if(b.kind==='town-rail-station')home.station=uid
     s.buildings.push({...b,uid,kind:b.kind==='town-rail-end'?'town-rail-track':b.kind,condition:100,original:true,level:1})
   }
   for(let x=130;x<=159;x++)if(x<144||x>152)plan.roads.push({x,y:118})
   for(const q of plan.roads)realm.lots.push({...q,kind:'stone-road',uid:'halt-road-'+key(q.x,q.y),level:1,condition:100,original:true})
   const track=(x:number,y:number)=>s.buildings.push({kind:'rail',x,y,uid:'trunk-'+key(x,y),level:1,condition:100})
   for(let x=129;x<=160;x++)track(x,45)
   for(let y=46;y<=112;y++)track(129,y)
   track(130,112)
 }
 // Outlying districts stay outside the player ledger until the appointment.
 for(const p of places.slice(1)){
   const {x,y,id,town}=p
   const site=(kind:string,x:number,y:number,level=1,station=false)=>{
     const uid='region-'+id+'-'+x+'-'+y
     const b={uid,x,y,level,kind,condition:100,original:!kind.startsWith('town-terrace')&&!kind.startsWith('town-flats')}
     if(station)s.buildings.push(b)
     else realm.lots.push(b)
     return uid
   }
   const paving=new Map<string,Point>()
   const pave=(x:number,y:number)=>paving.set(key(x,y),{x,y})
   if(town||id==='ford'){
     const plan=stationPlan({x:x-17,y:y-20})
     for(const b of plan.lots){
       const uid=site(b.kind==='town-rail-end'?'town-rail-track':b.kind,b.x,b.y,1,true)
       if(b.kind==='town-rail-station')p.station=uid
     }
     for(const q of plan.roads)pave(q.x,q.y)
     for(let j=-12;j<=0;j++)for(const i of [0,1])pave(x+i,y+j)
   }
   if(town){
     site('builders-guild',x-21,y-5)
     site('roadworks',x+19,y-5)
     for(const j of [-7,0,7,14])for(let i=-21;i<=21;i++){pave(x+i,y+j);pave(x+i,y+j+1)}
     for(const i of [-17,-16,0,1,17,18])for(let j=-12;j<=15;j++)pave(x+i,y+j)
     for(const j of [-7,0,7,14])for(const [n,i] of [-15,-10,-5,2,7,12].entries()){
       const kind=j===-7?n%2?'town-flats':'town-terrace':j===0?['town-depot','town-infirmary','town-council','town-academy','town-arcade','town-grocer'][n]:
       j===7?['town-timber','town-tools','town-masonry','town-kiln','town-arcade','town-grocer'][n]:'town-terrace'
       site(kind,x+i,y+j-s.content.buildings.find(d=>d.id===kind)!.height,1)
     }
     for(const i of [-21,19])for(const j of [-7,0,7,14])site('market',x+i,y+j-2)
     for(const i of [-17,-16,0,1,17,18])for(let j=16;j<=22;j++)pave(x+i,y+j)
     for(let i=-21;i<=21;i++)for(const j of [21,22])pave(x+i,y+j)
     for(const [i,kind] of [[2,'town-terrace'],[7,'town-flats'],[12,'town-depot']] as const)site(kind,x+i,y+21-s.content.buildings.find(d=>d.id===kind)!.height)
     for(const i of [-21,19])for(const j of [17,19])site('park',x+i,y+j)
   }else{
     for(let i=-10;i<=10;i++)for(const j of [0,5])pave(x+i,y+j)
     for(let j=-3;j<=6;j++)pave(x,y+j)
     for(const i of [-9,-6,-3,2,5,8]){
       site(i===2?'market':'cottage',x+i,y-2)
       site(i===-3?'park':'farm',x+i,y+3)
     }
   }
   for(const q of paving.values())site(town?q.y===y?'town-lamps':q.y===y+1?'brick-road':'stone-road':'road',q.x,q.y)
   for(let i=0;i<(town?36:10);i++)realm.locals.push({id:id+'-'+i,place:id,home:id,wallet:48+i,path:[],x:x + (i*7)%17-8+.5,y:y+.5+(town?((i%5)-1)*7+Math.floor(i/5)%2:i%2*5)})
 }
}

export function expandWorld(w:World,s:GameState){
 if(!s.realm||w.size===N)return
 const base=w.tiles,water=w.surfaces
 w.tiles=new Array<Tile>(N*N)
 w.surfaces=[]
 w.size=N
 const phase=w.seed%47
 for(let y=0;y<N;y++){
   const river=243+Math.round(7*Math.sin(y/27)+3*Math.sin(y/9))
   const coast=352+Math.round(6*Math.sin(y/21+phase))
   for(let x=0;x<N;x++){
     const i=y*N+x
     if(x<128&&y<128){
       w.tiles[i]=base[y*128+x]
       const a=water?.[y*128+x]
       if(a)w.surfaces[i]=a
       continue
     }
     if(y>=128&&x<128&&base[127*128+x]==='water'&&y<133+Math.sin(x/8)*4){
       w.tiles[i]='water';w.surfaces[i]=water?.[127*128+x]??'sea';continue
     }
     const lake=((x-202)/22)**2+((y-284)/15)**2
     const sea=Math.min(coast-x,358-y+6*Math.sin(x/14))
     const channel=Math.abs(x-river)
     const route=y===65||y===105||y===212||x===159||x===298||x===130||y===302
     if(sea<0||lake<1||channel<2){
       w.surfaces[i]=sea<0?'sea':lake<1?'lake':'river'
       w.tiles[i]=route&&channel<2&&sea>=0?'bridge':'water'
       continue
     }
     // Feather the outskirts beyond the last street, preserving all reserved lots.
     const fringe=Math.sin(x*.41)+Math.cos(y*.35+phase)
     const plain=s.realm.places.some(p=>p.id!=='home'&&Math.abs(x-p.x)<25+fringe&&y>=p.y-24-fringe&&y<=p.y+(p.town?24:20)+fringe)
     if((!s.village&&x>=130&&x<=156&&y>=111&&y<=120)||plain){w.tiles[i]='grass';continue}
     if(y===45&&x>=128&&x<161||x===129&&y>=45&&y<=112||y===112&&x>=129&&x<131){w.tiles[i]=route?'road':'grass';continue}
     if(route){w.tiles[i]='road';continue}
     if(y===45&&x<=214||x===214&&y>=45&&y<=85||y===85&&x>=214&&x<=281||y===192&&x>=167&&x<=270||x===270&&y>=85&&y<=192){w.tiles[i]='grass';continue}
     const v=noise(x,y,w.seed),ridge=(v-.5)*.32+Math.sin((x+y)/16+phase)+Math.cos(x/10-y/25)+.6*Math.sin(y/6)
     const grove=ridge>.58
     w.tiles[i]=sea<3||lake<1.17?'sand':grove?'forest':'grass'
     if(grove&&v<.25)w.props.set(key(x,y),{x,y,kind:v<.12?'pine':'oak',variant:i%3})
     else if(ridge<-1.85&&v<.12)w.props.set(key(x,y),{x,y,kind:'rock',mineral:minerals[Math.floor(x/38+y/45)%5],variant:i%3})
   }
 }
 w.districts=surveyDistricts(w,true)
}

export function targetPlace(s:GameState){return s.realm?.places.find(p=>p.id===(s.realm?.transfer?.target??'elm'))}
export function atOffice(s:GameState){
 const p=targetPlace(s)
 return !!p&&Math.abs(s.player.x-p.x+2.5)<3&&Math.abs(s.player.y-p.y-.5)<1.6
}
export function checkArrival(s:GameState){
 const p=targetPlace(s),t=s.realm?.transfer
 if(p&&t&&!t.reached&&Math.hypot(s.player.x-p.x,s.player.y-p.y)<22){
   t.reached=true;s.counters['visit-'+p.id]=1
 }
}
export function assumeOffice(s:GameState){
 const r=s.realm!,p=targetPlace(s)!
 if(!r.transfer||!atOffice(s)||!s.departing)throw Error('Invalid transfer')
 r.office=p.id
 // Enrol only residents already here. Passengers in transit keep their itinerary.
 const locals=r.locals.filter(n=>n.home===p.id&&n.place===p.id&&!n.ride&&!s.residents[n.id])
 const count=addResidents(s,Math.min(locals.length,populationLimit(s)-s.population),false,locals.map(n=>n.id))
 const enrolled=new Set(locals.slice(0,count))
 for(const n of enrolled){
   s.residents[n.id]={origin:p.id,x:n.x,y:n.y,direction:'down',profession:null,workplace:null,activity:'free',
     hunger:18,fatigue:14,satisfaction:s.satisfaction,cargo:{},lastMeal:0,lastShop:0,lastWork:s.day*1440+s.minute,
     account:{savings:n.wallet,workedMinutes:0,lastWage:0,lifetimeWages:0}}
 }
 r.locals=r.locals.filter(n=>!enrolled.has(n))
 const local=(b:Building)=>b.uid.startsWith('region-'+p.id+'-')
 s.buildings.push(...r.lots.filter(local))
 r.lots=r.lots.filter(b=>!local(b))
 editZone(s,'industry',{x:p.x-15,y:p.y+2,width:22,height:5})
 editZone(s,'industry',{x:p.x+2,y:p.y-5,width:5,height:5})
 editZone(s,'commerce',{x:p.x+7,y:p.y-5,width:10,height:12})
 editZone(s,'housing',{x:p.x-15,y:p.y+16,width:15,height:5},undefined,false,2)
 delete r.transfer;delete s.departing
}
