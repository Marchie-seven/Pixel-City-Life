import * as T from 'three'
import {canvas,rect} from '../game/art/pixels'
import {Blocks,brass,choose,cream,ink,rand,red,verdigris} from './geometry'

const stone=[0xe6b478,0xebcd9c,0xb9684f,0xce815c,0x9ba49a,0xe5a571,0xb9573e,0xffdcac]
const edges=[0x6a4141,0x3e6472,0x2f454f,0x744945,0x8b4234]
// Brick, carved stone, sash windows and lit rooms all share one small pixel atlas.
// Four rows are a facade repeat. Cornices, shopfronts and setbacks are geometry.
export function facadeMaterial(){
  const c=canvas(512,512),g=c.getContext('2d')!
  for(let i=0;i<16;i++){
    g.save()
    g.translate(i%4*128,Math.floor(i/4)*128)
    const base='#'+stone[i%8].toString(16)
    rect(g,base,0,0,128,128)
    for(let y=0;y<128;y+=4)for(let x=0;x<128;x+=12){
      const shade=rand(31*i+y*8+x)
      rect(g,shade<.5?'#fff0bd1c':'#4b243118',x+(y%8?0:6),y,11,3)
    }
    for(let y=0;y<128;y+=32)for(let x=0;x<128;x+=32){
      const a=rand(i*12+x*7+y),light=a>.66
      if(i>=8){
        rect(g,'#7c543f77',x,y,3,32)
        rect(g,'#ffebbb88',x+3,y,2,32)
      }else{
        rect(g,'#4e32334d',x,y,32,2)
        rect(g,'#ffedbfad',x,y+3,32,2)
      }
      const glass=light?choose(['#ffdc81','#ffc061','#ffefad'],a*23):choose(['#19374c','#213c4a','#142c3a','#293847'],a*24)
      const h=i>=8?27:19,dx=i>=8?9:6,dy=i>=8?2:7,w=32-2*dx
      rect(g,'#66444166',x+dx,y+dy,w+4,h+3)
      rect(g,'#242430',x+dx,y+dy,w,h)
      rect(g,glass,x+dx+2,y+dy+2,w-4,h-3)
      rect(g,light?'#ffffff82':'#79b1b5a6',x+dx+2,y+dy+3,w-4,4)
      if(a<.46)rect(g,'#e3c29380',x+dx+2,y+dy+2,w-4,Math.round(a*h))
      rect(g,'#47363b',x+15,y+dy,2,h)
      rect(g,'#453a40',x+dx,y+dy+7,w,2)
      rect(g,'#795441',x+dx-2,y+dy+h+1,w+4,2)
      rect(g,'#ffedbc',x+dx-2,y+dy+h-1,w+4,2)
      if(i<8&&a<.16){
        rect(g,'#354e45',x+dx-1,y+dy+h-2,w+1,4)
        for(let j=0;j<5;j++)rect(g,j%2?'#729453':'#ef734d',x+dx+j*3,y+dy+h-3-j%3,3,3)
      }
    }
    g.restore()
  }
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  map.magFilter=T.NearestFilter;map.minFilter=T.LinearMipMapLinearFilter
  map.anisotropy=8
  return new T.MeshLambertMaterial({map,vertexColors:true})
}

function panels(b:Blocks,w:number,h:number,z:number,base:number,style:number){
  const u=style%4*.25,v=.75-Math.floor(style/4)*.25
  const n=Math.max(1,Math.round(w/2.6)),m=Math.max(1,Math.round(h/3))
  const pw=w/n,ph=h/m
  for(let i=0;i<n;i+=4)for(let j=0;j<m;j+=4){
    const x=-w*.5+i*pw,y=base+j*ph
    const a=Math.min(4,n-i),c=Math.min(4,m-j),r=x+a*pw,t=y+c*ph
    const x0=u+.001,x1=u+a*.0625-.001,y0=v+.001,y1=v+c*.0625-.001
    b.face([x,y,z],[r,y,z],[r,t,z],[x,t,z],0xffffff,1,[x0,y0,x1,y0,x1,y1,x0,y1])
  }
}

export function block(b:Blocks,windows:Blocks,x:number,z:number,w:number,l:number,floors:number,seed:number,front=false,partyWall=-1){
  const h=3*floors+1,style=Math.floor(rand(seed*23)*8)+(floors>7?8:0)
  const trim=choose(edges,seed+3),wall=stone[style%8],base=front?4:0
  b.box(x,0,z,w,h,l,wall)
  for(let side=0;side<4;side++){
    const face=side%2?l:w,depth=side%2?w:l,angle=side*Math.PI/2
    windows.at(x,0,z,angle,()=>panels(windows,face,h-base,depth/2+.035,base,style))
    if(front&&side!==partyWall)b.at(x,0,z,angle,()=>{
      const f=depth/2
      b.box(0,0,f+.06,face,4,.1,trim)
      for(const sign of [-1,1]){
        b.box(sign*face*.287,.6,f+.18,face*.34,2.65,.15,0x274259)
        b.box(sign*face*.287,.79,f+.285,face*.32,1.8,.15,choose([0xffc165,0x85b7b2,0xe0975e],seed*sign))
        for(const a of [-.11,0,.11])b.box(sign*face*.287+a*face,.7,f+.37,.12,2,.1,trim)
      }
      b.box(0,.02,f+.18,face*.17,2.65,.25,ink)
      b.box(0,.6,f+.34,face*.13,1.8,.12,0xffc178)
      b.box(0,0,f+.42,.09,2.6,.09,trim)
      const count=Math.ceil(face/.68),cloth=choose([red,verdigris,0xd1822f,0x2f5569],seed+side)
      for(let i=0;i<count;i++)b.box((i+.5)*face/count-face/2,2.77,f+.81,face/count,.36,1.62,i%2?cloth:cream)
      b.box(0,3.85,f+.3,face,.26,.66,cream)
      for(const sign of [-1,1])b.box(sign*(face/2-.23),0,f+.21,.48,h,.45,wall)
      if(side===1||side===3){
        b.box(0,5.15,f+.88,.12,.15,1.8,ink)
        b.box(0,3.67,f+1.35,.27,1.44,1.04,trim)
        for(let a=0;a<3;a++)b.box(0,3.84+a*.38,f+1.35,.32,.16,.65,brass)
      }
    })
  }
  b.box(x,h-.14,z,w+.6,.36,l+.6,trim)
  b.box(x,h+.22,z,w+.85,.22,l+.85,cream)
  b.box(x,h+.44,z,w,.15,l,0x565465)
  // A raised parapet and a shadow course keep adjacent rooflines separate.
  for(const s of [-1,1]){
    b.box(x+s*(w/2-.14),h+.59,z,.3,.42,l,trim)
    b.box(x,h+.59,z+s*(l/2-.14),w,.42,.3,trim)
  }
  if(floors>=7)for(let j=4;j<h-2;j+=12){
    b.box(x,j-.2,z,w+.27,.24,l+.27,trim)
    b.box(x,j+.04,z,w+.36,.15,l+.36,cream)
  }
  if(floors>=9||seed%4===0){
    for(let j=0;j<(floors>=9?3:1);j++){
      const k=.78-j*.20
      b.box(x,h+.6+j*2,z,w*k,2,l*k,wall)
      b.box(x,h+2.1+j*2,z,w*k+.22,.38,l*k+.22,trim)
    }
    if(floors>10 && seed%3===0){
      b.ring(x,h+6.5,z,1.6,.45,5,verdigris)
      b.box(x,h+11,z,.18,5,.18,brass)
      b.box(x,h+16,z,.55,.45,.55,cream)
    }else if(floors>=9){
      if(seed%3===1){
        // Riveted rooftop water tank, on a short steel stand.
        for(const dx of [-1,1])for(const dz of [-1,1])b.box(x+dx,h+6.6,z+dz,.21,1.55,.21,ink)
        b.ring(x,h+8.15,z,1.72,1.72,2.7,0x91543e,10)
        for(const y of [8.36,10.46])b.ring(x,h+y,z,1.8,1.8,.18,ink,10)
        b.ring(x,h+10.85,z,1.91,.16,.92,verdigris,10)
      }else{
        b.box(x,h+6.6,z,3.46,.75,2.58,ink)
        for(let j=-1;j<=1;j++)b.box(x+j*1.05,h+7.35,z,.8,.19,2.37,0x729fa2)
      }
    }
  }else{
    b.box(x-w*.19,h+.6,z-1,3.2,1.7,3.5,trim)
    b.box(x-w*.19,h+2.3,z-1,3.55,.2,3.8,0x89817b)
    if(seed%2)b.box(x+w*.31,h+.6,z+1,1,2,1,0x884239)
  }
  if(floors>=8)for(const sign of [-1,1])for(const s of [-1,1])
    b.box(x+sign*w/2,0,z+s*l/2,.8,h+1,.8,cream)
}

export function civicHall(b:Blocks){
  const light=0xffdda2,stone=0xe19a69,roof=0x237878
  b.at(0,0,-390,0,()=>{
    b.box(0,0,0,38,11.5,15,stone)
    for(let i=0;i<4;i++)b.box(0,11.5+i*.64,0,39-i*1.6,.64,16-i*3,roof)
    for(const side of [-1,1]){
      for(let j=0;j<5;j++){
        const x=side*(8.25+j*2.2)
        for(const y of [1.45,5.9]){
          b.box(x,y,7.6,1.36,3.3,.27,ink)
          b.box(x,y+.27,7.77,1.1,2.7,.14,brass)
          b.box(x,y+.21,7.88,.16,2.8,.1,ink)
          b.box(x,y+3,7.75,1.7,.24,.6,light)
        }
      }
      for(const x of [7,18])b.box(x*side,0,7.7,1,11,.83,light)
      b.box(side*5.2,1.7,9.2,3,8,.3,red)
      b.box(side*5.2,2,9.44,.5,6,.16,brass)
    }
    for(let i=0;i<7;i++)b.box(0,.23*i,13.2-.61*i,16-i*.55,.23,1.4,light)
    b.box(0,0,8.6,13,1.63,2.3,light)
    b.box(0,1.56,7.76,4,6,.32,ink)
    for(const x of [-1,1]){
      b.box(x,1.56,8,1.85,5,.3,verdigris)
      b.box(x,3.3,8.18,1.4,2.5,.1,brass)
    }
    for(const x of [-6,-4,-2.45,2.45,4,6]){
      b.box(x,1.36,10.3,1.1,.94,1.1,cream)
      b.ring(x,2.3,10.3,.48,.42,6.1,light,8)
      b.box(x,8.4,10.3,1,.63,1,cream)
    }
    b.box(0,8.95,9,14,.83,5,light)
    for(let j=0;j<9;j++)b.box(0,9.78+j*.42,9,15-j*1.5,.42,5.3,j%2?stone:light)
    b.ring(0,13,0,6,6,4,light,16)
    b.ring(0,17,0,6.6,6.6,.75,verdigris,16)
    for(let j=0;j<8;j++)b.ring(0,17.75+j*.84,0,Math.sqrt(64-j*j)*.8,Math.sqrt(64-(j+1)**2)*.8,.84,j%3?roof:verdigris,16)
    b.ring(0,24,0,1.3,1.1,1.7,light)
    b.ring(0,25.7,0,1.65,.2,2,verdigris)
    b.box(0,27.7,0,.15,4.3,.15,brass)
    b.box(1.55,30.25,0,3,1.75,.15,red)
  })
}
