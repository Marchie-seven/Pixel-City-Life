import type Phaser from 'phaser'
import type {Valley} from '../engine'
import {pointOn,station} from '../systems/rail'
import {canvas,rect} from './pixels'

export function railTile(mask:number,cross:boolean,bridge:boolean){
 const c=canvas(16,16),g=c.getContext('2d')!
 if(!cross||bridge)rect(g,bridge?'#4b3b38':'#816553',0,0,16,16)
 if(!mask)mask=3
 for(const [bit,angle] of [[1,0],[2,2],[4,1],[8,3]]){
   if(!(mask&bit))continue
   g.save();g.translate(8,8);g.rotate(angle*Math.PI/2)
   rect(g,'#392f32',-7,-7,4,14);rect(g,'#925d41',-7,-7,3,13)
   for(const y of [-5,4]){
     rect(g,'#282935',-8,y,12,3);rect(g,'#d9bc86',-8,y,13,1)
   }
   if(bridge)for(const y of [-8,7])rect(g,'#d49556',-8,y,9,1)
   g.restore()
 }
 return c
}
export function drawTrain(g:Phaser.GameObjects.Graphics,v:Valley,view:Phaser.Geom.Rectangle,time:number){
 g.clear()
 const parked=new Set<string>()
 const lines=v.state.rail?.lines??[]
 for(const line of lines){
   if(!line.assigned)continue
   let path=line.path
   const distance=line.distance
   if(!path.length){
     const id=line.stops[line.index],p=station(v.state,id)
     if(!p||parked.has(id)||lines.some(l=>l.path.length&&l.path.slice(Math.max(0,Math.floor(l.distance)-7),Math.ceil(l.distance)+8).some(q=>Math.abs(q.x-p.x)<6&&q.y===p.y)))continue
     parked.add(id)
     path=[p,{x:p.x+1,y:p.y}]
   }
   for(let i=2;i>=0;i--){
     const d=distance-i*2.65
     const p=pointOn(path,d)
     if(d<0)p.x+=d*Math.sign(path[1].x-path[0].x)
     const x=Math.round(p.x*16),y=Math.round(p.y*16)
     if(x<view.left-48||x>view.right+48||y<view.top-60||y>view.bottom+60)continue
     const a=pointOn(path,d-.65),b=pointOn(path,Math.max(.1,d+.65))
     const dx=b.x-a.x,dy=b.y-a.y
     g.save().translateCanvas(x,y)
     if(Math.abs(dy)>Math.abs(dx)*2){
       g.scaleCanvas(1,Math.sign(dy))
       g.fillStyle(0x393138).fillRect(-10,-20,20,40)
       g.fillStyle(i===2?0x915538:0x29726c).fillRect(-8,-18,16,36)
       g.fillStyle(0xe2b875).fillRect(-8,-16,16,2)
       if(i===0){
         g.fillStyle(0x273943).fillRect(-7,-5,14,21).fillCircle(0,10,5)
         g.fillStyle(0xffd979).fillRect(-2,17,4,2)
         for(let k=0;k<5;k++){
           const age=(time/1200+k/5)%1
           g.fillStyle(0xeae2d1,.65*(1-age)).fillCircle(-3,10-age*32,2+age*4)
         }
       }else for(let j=-12;j<=14;j+=6)g.fillStyle(0xdeb780).fillRect(-7,j,14,1)
       g.restore();continue
     }
     g.rotateCanvas(Math.atan2(dy,dx))
     if(dx<0)g.scaleCanvas(1,-1)
     const box=(color:number,X:number,Y:number,w:number,h:number)=>g.fillStyle(color).fillRect(X,Y,w,h)
     box(0x312932,-21,-8,42,17);box(0xa53b2e,-19,5,38,3)
     for(const j of [-14,-5,5,14]){
       g.fillStyle(0x202232).fillCircle(j,7,4)
       box(0xd69f56,j-1,5,2,3)
       box(0xe9d0a6,j+Math.round(2*Math.sin(d*5)),7+Math.round(2*Math.cos(d*5)),2,2)
     }
     if(!i){
       box(0x273943,-17,-13,34,17);box(0x267371,-19,-18,14,18);box(0xf9bd68,-16,-15,8,9)
       box(0x282a36,-20,-21,17,4)
       for(const j of [-4,5,14])box(0xd49640,j,-13,2,16)
       box(0x262934,9,-21,5,10);box(0x433641,7,-24,9,4);box(0xffe588,17,-7,3,5)
       for(let k=0;k<6;k++){
         const age=(time/1200+k/6)%1
         g.fillStyle(0xeae2d1,.65*(1-age)).fillRect(10-Math.floor(age*32),-26-Math.floor(age*15),3+age*7,3+age*7)
       }
     }else{
       box(i===1?0x26726c:0x985336,-19,-15,38,19)
       for(let j=-17;j<17;j+=7)box(i===1?0xffdc8f:0x673927,j,-11,i===1?5:2,i===1?8:14)
       box(i===1?0xeed6a6:0x674239,-20,-18,40,5)
     }
     g.restore()
   }
 }
}
