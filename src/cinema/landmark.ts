import type { Group, Material } from 'three'
import { Blocks, brass, cream, ink, verdigris } from './geometry'

// One site on the eastern bank of the avenue. Both the distant reveal and
// the crane shot use this mesh and this world coordinate, never a sky card.
export const tower = { x:48, z:-318.5, gallery:68, tip:103 }
const patina=0x1f6266, slate=0x17394a, sandstone=0xdf9e61, sun=0xffcc52, gilt=0xc47a23
const turn=Math.PI*2

// A clock in a cast surround, on each of the four faces below the gallery.
function dial(b:Blocks){
  for(let i=0;i<16;i++){
    const a=i*turn/16,k=(i+1)*turn/16
    const x=Math.sin(a),y=Math.cos(a),u=Math.sin(k),v=Math.cos(k)
    b.face([0,0,0],[u*3,v*3,0],[x*3,y*3,0],[0,0,0],0xffefb0)
    b.beam([3*x,3*y,.02],[3*u,3*v,.02],.38,brass)
  }
  for(let j=0;j<12;j++){
    const x=Math.sin(j*turn/12),y=Math.cos(j*turn/12)
    b.beam([x*2.14,y*2.14,.1],[x*2.59,y*2.59,.1],.16,ink)
  }
  b.beam([0,0,.2],[-1.36,.84,.2],.31,ink)
  b.beam([0,0,.2],[1.67,1.01,.2],.22,ink)
  b.box(0,-.22,.35,.44,.44,.16,gilt)
}

function foundation(b:Blocks){
  b.box(0,.3,0,19.2,1,22,ink)
  b.box(0,1.3,0,18.9,6.7,21,sandstone)
  for(const s of [-1,1]){
    for(let j=0;j<4;j++)b.box(0,.32+j*.28,s*(12.23-j*.45),9-j*.36,.29,.75,cream)
  }
  for(let side=0;side<4;side++)b.at(0,1.3,0,side*Math.PI/2,()=>{
    const f=side%2?9.45:10.5
    for(let i=-3;i<=3;i++){
      b.box(i*2.5,0,f+.06,1.9,5.6,.15,slate)
      b.box(i*2.5,.12,f+.16,.09,5.4,.1,brass)
      b.box(i*2.5,4,f+.16,1.9,.18,.1,brass)
      b.box(i*2.5,5.12,f+.2,2.33,.45,.48,sun)
    }
    b.box(0,4.36,f+.32,7.2,.32,.84,patina)
  })
  b.box(0,7.72,0,19.6,.74,21.4,patina)
  b.box(0,8.46,0,19.8,.32,21.6,brass)
}

// Stepped limestone piers around uninterrupted vertical strips of blue glass.
// Each terrace ends in a copper ledge and a narrower set of fins.
function terraces(b:Blocks){
  for(const [y,h,r,bays] of [[8.78,13,8.6,7],[21.78,12,7.42,6],[33.78,11,6.2,5],[44.78,13.5,5.1,4]]){
    b.box(0,y,0,2*r,h,2*r,sandstone)
    for(let i=0;i<4;i++)b.at(0,y,0,i*Math.PI/2,()=>{
      const w=(r*2-1.6)/bays
      for(let j=0;j<bays;j++){
        const x=(j+.5-bays/2)*w
        b.box(x,0,r+.035,w-.21,h-1,.1,slate)
        b.box(x-.14,.1,r+.13,w-.65,h-1.3,.1,verdigris)
        for(let m=1;m<h-1.5;m+=2.6){
          b.box(x,m,r+.16,w-.15,.28,.27,slate)
          if((j+i+Math.floor(m))%4===0)b.box(x,m+.23,r+.215,w-.55,1.35,.1,brass)
        }
        b.box(x-w*.5,0,r+.22,.36,h,.57,cream)
      }
      for(const s of [-1,1]){
        b.box(s*(r-.32),0,r+.14,.98,h+1.3,.84,cream)
        b.box(s*(r-.32),.2,r+.61,.25,h+.66,.18,brass)
        b.box(s*(r-.32),h+1.3,r+.18,.61,.86,.53,patina)
      }
      if(y>40){
        b.box(0,2.64,r+.29,7.2,7.2,.94,slate)
        b.at(0,6.25,r+.88,0,()=>dial(b))
      }
    })
    b.box(0,y+h-1.17,0,r*2+.91,.87,r*2+.91,patina)
    b.box(0,y+h-.3,0,r*2+1,.3,r*2+1,brass)
  }
}

function observatory(b:Blocks){
  // Curved public promenade on radial iron trusses. Windows are inset so
  // the gallery silhouette reads both from street level and from above.
  b.ring(0,58.28,0,5.5,4.3,5.72,patina,12)
  for(let i=0;i<16;i++)b.at(0,0,0,i*turn/16,()=>{
    b.beam([0,56.8,5.16],[0,64.8,10.44],.45,gilt)
    b.beam([0,60.5,4.7],[0,64.8,9.3],.38,slate)
    b.beam([0,61.4,8.1],[0,64.8,7.1],.34,cream)
  })
  for(const [y,lo,hi,h,c] of [
    [63.5,5.4,10.65,1.2,patina],[64.7,10.65,11.2,.46,gilt],
    [65.16,11.25,11.25,.63,cream],[65.79,11.26,11.26,.41,sun],
    [66.2,8.4,8.4,4.7,slate],[70.9,10.78,10.78,.41,sun],
    [71.31,10.8,10.44,.94,patina],[72.25,10.44,7.1,1.25,verdigris],
    [73.5,7.1,7.1,.45,brass]
  ])b.ring(0,y,0,lo,hi,h,c,32)
  for(let i=0;i<32;i++)b.at(0,0,0,i*turn/32,()=>{
    b.box(0,66.6,8.41,1.34,3.67,.13,i%4===0?brass:0x65a4a2)
    b.box(.8,66.2,8.52,.17,4.7,.34,cream)
    b.box(0,66.2,10.95,.09,1.07,.12,slate)
    b.box(0,67.27,10.95,2.19,.14,.18,brass)
    if(i%2===0)b.box(0,66.2,9.77,.26,4.74,.25,patina)
  })
}

function crown(b:Blocks){
  b.ring(0,73.95,0,5.9,4.2,5.5,slate,12)
  b.ring(0,79.45,0,4.68,2.45,4.76,patina,12)
  for(let i=0;i<12;i++)b.at(0,0,0,i*turn/12,()=>{
    const h=i%3===0?11.6:8
    b.beam([0,74,6.2],[0,74+h,3.42],.59,sun)
    b.beam([0,74,5.28],[0,74+h,2.83],.91,cream)
    b.ring(0,73.95,6.6,.41,.15,3.3,brass)
    if(i%3===0)b.ring(0,84.8,3.5,.54,.06,3.43,gilt)
  })
  b.ring(0,83.4,0,3.23,3.23,.89,sun,12)
  b.ring(0,84.29,0,3,1.43,5.9,gilt,12)
  for(let i=0;i<8;i++)b.at(0,0,0,i*turn/8,()=>{
    b.beam([0,84.15,3],[0,90.2,1.36],.37,sun)
  })
  b.ring(0,90.18,0,1.81,1.81,.69,sun)
  b.ring(0,90.87,0,1.45,.33,8.98,brass)
  b.ring(0,99.85,0,.31,1.24,1.01,sun)
  b.ring(0,100.86,0,1.24,0,tower.tip-100.86,0xffe278)
}

export function towerOfCivilization(parent:Group,material:Material){
  const b=new Blocks()
  foundation(b)
  terraces(b)
  observatory(b)
  crown(b)
  const building=b.put(parent,material)
  building.name='文明之塔'
  building.position.set(tower.x,0,tower.z)
}
