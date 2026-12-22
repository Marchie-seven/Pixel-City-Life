import type {Valley} from '../game/engine'
import type {Point} from '../types/game'
import {canvas,rect,type Brush} from '../game/art/pixels'
import {CHUNK,terrainChunk} from '../game/art/terrain'
import {recolor} from '../game/art/seasons'
import {landscapePhase} from '../game/systems/calendar'
import {buildingSprite,actorSprite,cropSprite,propSprite} from '../game/art/sprites'
import {actorArtKey} from '../game/art/actors'
import {footprint} from '../game/footprint'
import {roadSprite} from '../game/art/roads'
import {getTile,key,MAP_SIZE,propAt,roadCorners,roadMask,roadType,treeProp} from '../game/world'
import {clamp,ease,H,W,mix} from './script'
import {random} from '../preview/streets'

type Stamp = { x:number; y:number; img:HTMLCanvasElement; anchor:number; sway?:number }
const size = 16
// Two small tracking windows over the real world. No camera teleport, engine ticks
// or save deserialisation in the in-game film. Copy the current walks at cut time.
export class TownTour {
  private clips: ReturnType<typeof this.window>[]
  private sprites = new Map<string,HTMLCanvasElement>()
  private stamp(id:string, make:()=>HTMLCanvasElement){
    if(!this.sprites.has(id))this.sprites.set(id,make())
    return this.sprites.get(id)!
  }
  constructor(v:Valley){
    const s=v.state
    const homes=s.buildings.filter(b=>s.content.buildings.find(d=>d.id===b.kind)?.housing)
    const mean=(pts:Point[],fallback:Point)=>pts.length ? {
      x:pts.reduce((n,p)=>n+p.x,0)/pts.length, y:pts.reduce((n,p)=>n+p.y,0)/pts.length
    }:fallback
    const local=(pts:Point[],fallback:Point)=>{
      if(!pts.length)return fallback
      const bins=new Map<string,Point[]>()
      let best:Point[]=[]
      for(const p of pts){
        const id=key(Math.floor(p.x/10),Math.floor(p.y/10))
        if(!bins.has(id))bins.set(id,[])
        const list=bins.get(id)!
        list.push(p)
        if(list.length>best.length)best=list
      }
      return mean(best,fallback)
    }
    const heart=local(homes,s.player)
    const beds=local(Object.values(s.plots),heart)
    this.clips=[this.window(v,beds),this.window(v,heart)]
  }
  private window(v:Valley,center:Point) {
    const {world,state:s}=v, season=landscapePhase(s.day,s.minute)
    const ox=clamp(Math.floor(center.x)-16,0,MAP_SIZE-32),oy=clamp(Math.floor(center.y)-9,0,MAP_SIZE-18)
    const land=canvas(32*size,18*size),g=land.getContext('2d')!
    g.translate(-ox*size,-oy*size)
    for(let j=Math.floor(oy/CHUNK);j<=Math.floor((oy+17)/CHUNK);j++)
      for(let i=Math.floor(ox/CHUNK);i<=Math.floor((ox+31)/CHUNK);i++){
        const tile=this.stamp('chunk'+key(i,j),()=>{
          const c=terrainChunk(world,i,j); recolor(c,season,false); return c
        })
        g.drawImage(tile,i*CHUNK*size,j*CHUNK*size)
      }
    const stamps:Stamp[]=[],water:Point[]=[]
    const within=({x,y}:Point)=>x>=ox-4&&x<=ox+34&&y>=oy-3&&y<=oy+21
    const built=new Set<string>()
    for(const b of s.buildings.filter(within)){
      const d=s.content.buildings.find(t=>t.id===b.kind)
      if(!d||d.art==='road')continue
      const {width:w,height:h}=footprint(d,b.orientation)
      for(let j=0;j<h;j++)for(let i=0;i<w;i++) built.add(key(b.x+i,b.y+j))
      const img=this.stamp([b.kind,b.orientation,b.level,!!b.construction].join(':'),()=>{
        if(!b.construction)return buildingSprite(d.art,w,h,b.level,b.kind,b.orientation)
        const c=canvas(w*16,h*16+6),p=c.getContext('2d')!
        for(let x=0;x<w*16;x+=8)rect(p,'#634937',x,2,2,c.height)
        for(let y=6;y<c.height;y+=8)rect(p,'#c5965f',0,y,c.width,3)
        return c
      })
      stamps.push({img,x:(b.x+w/2)*size,y:(b.y+h)*size-1,anchor:.94})
    }
    for(let y=oy;y<oy+20;y++)for(let x=ox;x<ox+32;x++){
      if(y>=MAP_SIZE)continue
      const k=key(x,y),road=roadType(world,s,x,y),plot=s.plots[k]
      if(road){
        const mask=roadMask(world,s,x,y),corners=roadCorners(world,s,x,y,mask)
        g.drawImage(this.stamp(road+':'+key(mask,corners),()=>roadSprite(road,mask,corners)),x*size,y*size)
      }else if(plot){
        const def=s.content.crops.find(c=>c.id===plot.crop)
        const growth=def?clamp(Math.max(.25,Math.floor(plot.growth/def.days*4)/4)):0
        const img=this.stamp([plot.crop,growth,plot.watered].join(':'),()=>cropSprite(def?.color??'#c7a174',growth,plot.watered))
        g.drawImage(img,(x+.5)*size-img.width/2,(y+1)*size-img.height)
      }else if(!built.has(k)){
        if(getTile(world,x,y)==='water')water.push({x,y})
        const pr=propAt(world,s,x,y)
        if(!pr)continue
        const tree=treeProp(pr.kind)
        const img=this.stamp([pr.kind,pr.variant,pr.mineral].join(':'),()=>{
          const c=propSprite(pr.kind,pr.variant,pr.mineral)
          if(tree||['flowers','grass','berry','reeds'].includes(pr.kind))recolor(c,season,true)
          return c
        })
        stamps.push({img,x:(x+.5)*size,y:(y+.85)*size,anchor:.9,sway:tree?x+y:0})
      }
    }
    const people=Object.values(v.actors).filter(within).map(({npc,x,y,path,step,direction,walking})=>({
      id:npc.id,color:npc.color,direction,path:[{x,y},...(walking?path.slice(step,step+12):[])]
    }))
    return {land,stamps,people,ox,oy,water}
  }
  draw(g:Brush,t:number){
    const second=t>=4.6
    const {land,stamps,people,ox,oy,water}=this.clips[Number(second)]
    const k=second?(t-4.6)/4.9:t/4.6
    const scale=second?mix(1.64,2.38,ease(k,-.18,1.22)):mix(3,2.05,ease(k,-.15,1.15))
    const cx=ox*size+256+(second?20-42*k:-67+108*k)
    const cy=oy*size+144+(second?13-27*k:28-38*k)
    g.save()
    g.translate(Math.round(W/2-cx*scale),Math.round(H/2-cy*scale))
    g.scale(scale,scale)
    g.drawImage(land,ox*size,oy*size)
    for(const p of water){
      const f=(p.x+p.y*7+t)*2
      rect(g,'#ffeeb380',p.x*16+6+Math.round(Math.sin(f)*3),p.y*16+8,Math.round(2+2*Math.sin(f)),1)
    }
    const sprites=stamps.slice()
    for(const [i,p] of people.entries()){
      const step=Math.min(p.path.length-1,t*(.9+random(i)*.5)),j=Math.floor(step)
      const a=p.path[j],b=p.path[j+1]??a
      const dir=a===b?p.direction:b.x>a.x?'right':b.x<a.x?'left':b.y>a.y?'down':'up'
      const f=a===b?(t+i)%4<.13?4:0:Math.floor(t*8)%4
      const img=this.stamp(['npc',actorArtKey(p.id),p.color,dir,f].join(':'),()=>actorSprite(dir,f,p.color,false,p.id))
      sprites.push({x:mix(a.x,b.x,step-j)*size,y:mix(a.y,b.y,step-j)*size,img,anchor:.88})
    }
    for(const p of sprites.sort((a,b)=>a.y-b.y)){
      g.drawImage(p.img,Math.round(p.x-p.img.width/2+(p.sway?Math.sin(t*2+p.sway)*.6:0)),Math.round(p.y-p.img.height*p.anchor))
    }
    g.restore()
  }
}
