import type {Valley} from '../game/engine'
import {rect,oval,type Brush} from '../game/art/pixels'
import {actorSprite} from '../game/art/sprites'
import {applause,gesture,wave,type Pose} from '../preview/gesture'
import {sole,walkFrame} from '../preview/footwork'
import {Cast} from '../preview/motion'
import {glow,ink,ivory,random} from '../preview/streets'
import type {CityWorld} from './world'
import {TownTour} from './town'
import {station,foliage,chamber} from './interiors'
import {W,H,ease,mix,pulse,square,stop} from './script'
import {tower} from './landmark'

const colors=['#768c96','#396375','#3f605b','#9a3d38','#bf8354','#47637c','#4c7c72','#815164','#c77138','#435054']
type Dir='right'|'left'|'down'|'up'
const round=Math.round

export class Scenes {
  private tour:TownTour
  private street=station()
  private room=chamber()
  private cast=new Cast()
  private actors=new Map<string,HTMLCanvasElement>()
  constructor(v:Valley){this.tour=new TownTour(v)}
  // Prime the 2D canvas paint paths before the soundtrack starts. On a cold
  // GPU, the first scaled headlamp and radial light can stall the film.
  prepare(g:Brush){
    if(typeof createImageBitmap!=='function')return
    g.save()
    g.imageSmoothingEnabled=false
    this.depart(g,12)
    g.globalAlpha=.5
    glow(g,200,140,120.5,'#ffda83')
    g.globalCompositeOperation='lighter'
    glow(g,200,140,26,'#ffbb4c')
    g.restore()
    // Request a snapshot so the browser doesn't discard these commands on
    // the next clearRect. No pixel readback or retained copy is needed.
    void createImageBitmap(g.canvas).then(bitmap=>bitmap.close(),()=>{})
  }
  private actor(g:Brush,id:number,dir:Dir,x:number,y:number,h:number,walk=0,pose?:Pose){
    const frame=walkFrame(walk,h),k=id+dir+frame
    const color=colors[id%colors.length]
    if(!this.actors.has(k))this.actors.set(k,actorSprite(dir,frame,color,id===0,'citizen'+id))
    const width=round(h*22/29)
    oval(g,'#2a192659',round(x-width*.44),round(y-h*.052),round(width*.88),round(h*.104))
    gesture(g,this.actors.get(k)!,color,round(x-width/2),round(y-sole*h),width,round(h),pose)
  }
  private note(g:Brush,x:number,y:number,s:number){
    rect(g,ink,x-7*s,y-5*s,14*s,10*s)
    rect(g,'#fff2c6',x-6*s,y-4*s,12*s,8*s)
    rect(g,'#e4b054',x-6*s,y-s,12*s,2*s)
    rect(g,'#be382b',x-2*s,y-2*s,4*s,4*s)
    rect(g,ivory,x-s,y-s,s,s)
  }
  private depart(g:Brush,t:number){
    const depart=ease(t,17.9,22.8)
    const zoom=1.21+.46*ease(t,9.5,12.8)-.53*ease(t,14,19.8)
    const x=400+106*ease(t,13.8,17.8)+depart*290
    const y=168+65*ease(t,9.6,17)
    g.save()
    g.translate(W/2,H/2);g.scale(zoom,zoom);g.translate(-round(x),-round(y))
    g.drawImage(this.street,0,0)
    const out=ease(t,9.65,11.26),walk=ease(t,14,16.92)
    const open=pulse(t,9.52,10.76,.3)
    rect(g,ink,400-round(14*open),153,2*round(14*open),36)
    const receive=ease(t,11.53,12.25),retract=ease(t,12.45,13.14),away=ease(t,13.5,15.1)
    const post=367-25*away
    const greet=receive-retract
    this.actor(g,1,t>13.56&&t<15.1?'left':'down',post,228+11*away,42,away<1?25*away:0,
      t>15.12?wave(t*5):greet?{right:[greet*1.34,greet*1.78]}:undefined)
    if(t<17.13){
      const seat=ease(t,16.78,17.14)
      const hx=400+91*walk,hy=192+36*out+45*walk-11*seat
      const pose:Pose|undefined=t<13.48?{left:[greet*1.32,greet*1.86]}:t<14?wave(t*5):undefined
      this.actor(g,0,walk>0?'right':out===1&&t<11.55?'left':'down',hx,hy,42+walk*3,
        out<1?out*36:walk<1?walk*102:0,pose)
    }
    if(t<13.28){
      const px=mix(post+10,383.5,receive)+10*retract
      this.note(g,round(px),round(218-7*receive+6*retract),1)
    }
    this.cast.car(g,round(510+720*depart),284,t+55,true,{
      occupied:t>=17.12,door:pulse(t,16.24,17.78,.38),moving:t>17.92
    })
    for(let i=0;i<6;i++){
      const a=i%2,walk=(t-9.5)*14
      this.actor(g,3+i,a?'left':'right',a?770+i*33-walk:38+i*29+walk,249,39,walk)
    }
    for(const px of [128,318,646,903])foliage(g,px-depart*99,398,118,px)
    g.restore()
  }
  private arrive(g:Brush,t:number,world:CityWorld){
    if(t<71.65)return
    // Follow the door hinge, walk round the bonnet, then cross the curb.
    // The character is on the original sprite layer, projected from the same
    // coordinates as the car and the seven stone treads beneath the portico.
    const step=ease(t,72.08,72.82),around=ease(t,72.6,73.9)
    const toCarpet=ease(t,73.35,75.32),toDoor=ease(t,74.62,77.75)
    const x=(stop.x+1+1.53*step)*(1-toCarpet)
    const d=stop.distance-1.07-.23*step+5.26*around+4.15*toCarpet+8.85*toDoor
    const curb=ease(d,-square.edge-.17,-square.edge+.17)
    const steps=Math.max(0,Math.min(7,(d-376.03)/.61))
    const floor=.095*curb+1.54*(Math.floor(steps)+ease(steps%1,0,.33))/7
    const pos=world.project(x,floor,-d)
    const h=round(Math.abs(world.project(2,0,-371).x-world.project(0,0,-371).x))
    const stride=step*1.55+around*5.26+toCarpet*7.26+toDoor*8.85
    const alpha=pulse(t,72.08,77.68,.25)
    if(alpha>0){
      g.save()
      g.globalAlpha=alpha
      const lintel=world.project(0,8.95,-378.35)
      g.beginPath()
      g.rect(0,lintel.y,W,H)
      g.clip()
      const dir=t<72.8?'right':t>73.5&&t<74.97?'left':'up'
      this.actor(g,0,dir,pos.x,pos.y,h,stride*h/2)
      g.restore()
    }
    const light=world.project(0,3,-381)
    g.save()
    g.globalAlpha=ease(t,76.32,77.77)
    glow(g,light.x,light.y,mix(22,394,ease(t,76.7,77.95)),'#ffda83')
    g.restore()
  }
  private oath(g:Brush,t:number){
    const near=ease(t,78,81.95)-ease(t,83.62,88.6)
    const z=1+near*.72
    g.save()
    g.translate(W/2,H/2);g.scale(z,z);g.translate(-384,-(186+near*28))
    g.drawImage(this.room,0,0)
    const walk=ease(t,78.05,80.18)
    const extend=ease(t,80.33,81.47),take=ease(t,81.5,82.33),down=ease(t,82.4,83.17)
    const x=254+97*walk
    const presenter=extend-take,hero=extend-down
    this.actor(g,2,t<80.32?'left':'down',417,258,86,0,
      t>83.7?applause(t*10):{left:[.48+.89*presenter,.87+1.03*presenter]})
    this.actor(g,0,t<80.32?'right':'down',x,258,86,walk===1?0:97*walk,
      {right:[.16+1.23*hero,1.9*hero],left:t>83.3&&t<85.4?[.29,-2.19]:undefined})
    const px=round(392-8*extend-12*down)
    this.note(g,px,round(237-12*extend+13*down),2)
    for(const side of [-1,1])for(let row=0;row<3;row++){
      for(let j=0;j<5;j++){
        const i=4+j+row*5+(side>0?15:0)
        const tx=384+side*(112+row*39+j*64),ty=277+row*44+j*6
        const clap=t>82.55+random(i)*.97
        this.actor(g,i,side>0?'left':'right',tx,ty-(clap?Math.max(0,Math.sin(i+6*t))*3:0),74+row*14,0,clap?applause(t*(7+random(i)*4)+i*3):undefined)
      }
    }
    g.restore()
  }
  draw(g:Brush,t:number,world:CityWorld){
    g.clearRect(0,0,W,H)
    g.imageSmoothingEnabled=false
    if(t<9.5)this.tour.draw(g,t)
    else if(t<20)this.depart(g,t)
    else if(t<78){
      world.draw(t)
      // A brief reflected glint on the D major downbeat, pinned to the finial.
      if(t>32.83&&t<33.86){
        const {x,y}=world.project(tower.x,tower.tip-.96,tower.z)
        const intensity=ease(t,32.83,33.2)*(1-ease(t,33.2,33.86))
        g.save()
        g.globalAlpha=intensity
        g.globalCompositeOperation='lighter'
        glow(g,x,y,26,'#ffbb4c')
        for(const d of [1,2,3]){
          const r=round((23-5*d)*intensity)
          rect(g,'#ffdf7a96',x-r,y-d+1,2*r,2*d-1)
          rect(g,'#ffe29670',x-d+1,y-r/2,2*d-1,r)
        }
        g.restore()
      }
      this.arrive(g,t,world)
    }else this.oath(g,t)
    if(t<20||t>=78){
      for(let i=0;i<58;i++){
        const x=round((random(i)*W+t*(4+i%5))%W)
        const y=round((random(i*7)*H+t*(i%6+1))%H)
        rect(g,'#ffefaa94',x,y,1+Number(i%4===0),1)
      }
    }
    if(t>19.24&&t<20.73){
      const x=round(1440-(t-19.24)*1416)
      for(let i=0;i<6;i++)foliage(g,x+i*163-378,582+i%2*75,764,i)
    }
    for(const [a,r] of [[4.6,.24],[9.5,.36],[78,.52]]){
      const opacity=1-ease(Math.abs(t-a),0,r)
      if(opacity>0){g.globalAlpha=opacity;rect(g,'#ffe6b2',0,0,W,H);g.globalAlpha=1}
    }
    const fade=1-pulse(t,0,89,.96)
    if(fade){g.globalAlpha=fade;rect(g,'#0b171f',0,0,W,H);g.globalAlpha=1}
  }
}
