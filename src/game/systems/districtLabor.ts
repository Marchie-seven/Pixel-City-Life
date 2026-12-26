import type {GameState,Point} from '../../types/game'
import type {Profession,Resident} from './residents'
export function jurisdiction(s:GameState,p:Point) {
 let closest='',best=Infinity
 for(const place of s.realm?.places??[]){
   const d=(p.x-place.x)**2+(p.y-place.y)**2
   if(d<best){best=d;closest=place.id}
 }
 return closest
}

export interface Posting {
 origin:string;work:string;living:string;role:Profession;day:number
 status:'travelling'|'working'|'returning';bed:string
}
export function originOf(s:GameState,id:string,n:Resident){
 return n.origin??s.realm?.places.find(p=>id.startsWith(p.id+'-'))?.id??'home'
}
export function census(s:GameState){
 const rows=(s.realm?.places??[]).map(p=>({...p,registered:0,present:0,out:0,incoming:0,free:0}))
 const map=new Map(rows.map(p=>[p.id,p]))
 for(const [id,n] of Object.entries(s.residents)){
   const origin=originOf(s,id,n)
   const a=map.get(origin),b=map.get(n.posting?.living??origin)
   if(a){a.registered++;if(n.posting)a.out++;else if(!n.profession&&!n.manualJob&&!n.journey)a.free++}
   if(b){b.present++;if(n.posting?.status==='working')b.incoming++}
 }
 for(const n of s.realm?.locals??[]){
   const a=map.get(n.home),b=map.get(n.place)
   if(a)a.registered++
   if(b)b.present++
 }
 return rows
}
