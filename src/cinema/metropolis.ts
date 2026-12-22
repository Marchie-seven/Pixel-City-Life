import * as T from 'three'
import {block,civicHall,facadeMaterial} from './architecture'
import {country,lamp,tree,waterside} from './valley'
import {brass,Blocks,choose,cream,ink,rand,red,verdigris} from './geometry'
import {tower, towerOfCivilization} from './landmark'
import {square} from './script'

function crossing(b:Blocks,x:number,z:number){
  for(const side of [-1,1]){
    for(let k=-5;k<=5;k++){
      b.flat(x+k,.055,z+side*6.54,.58,1.56,0xf2d49c)
      b.flat(x+side*6.54,.055,z+k,1.56,.58,0xf2d49c)
    }
  }
}
function plaza(b:Blocks){
  b.box(0,0,square.edge-16,53,.07,32,0xdcb383)
  for(const x of [-14.85,14.85]){
    b.flat(x,.08,square.edge-.25,22,.35,cream)
    b.flat(x,.08,square.edge-.64,22,.16,0xa26749)
  }
  b.flat(0,.09,-377,6,13,0xd3925d)
  for(const sign of [-1,1]){
    b.flat(sign*3,.11,-377,.27,13,cream)
    for(let i=0;i<3;i++)lamp(b,sign*9,-369.7-i*4.9,sign)
    for(let j=0;j<7;j++)tree(b,sign*24,-370.3-j*4.45,5+rand(j)*2.35)
    // Keep the carriage lane open. Planting beds sit on raised islands.
    b.box(sign*16,0,-355.75,21,.26,18,0xcab698)
    for(const x of [12,20])for(const z of [-355.75,-380.95]){
      const length=z<-380?2.2:7.9
      b.box(sign*x,0,z,2.55,.6,length,0xedcca2)
      b.box(sign*x,.6,z,2.28,.89,length-.28,0x336842)
      b.box(sign*x,1.49,z,2,.32,length-.52,0x86a24e)
    }
    const x=sign*square.fountainX,z=square.fountainZ,r=square.radius
    b.ring(x,.09,z,r,r,.62,cream,16)
    b.ring(x,.71,z,r-.43,r-.43,.05,0x4aadc2,16)
    b.ring(x,.76,z,1.2,.48,2,0xb68654)
    b.ring(x,2.76,z,.48,1.84,.5,cream)
    b.ring(x,3.26,z,1.54,1.55,.04,0x5eadc1,12)
    b.ring(x,3.3,z,.4,.13,1.12,0x79bac4)
    // The eight narrow jets all land inside the basin, clear of the walkway.
    for(let i=0;i<8;i++)b.at(x,0,z,i*Math.PI/4,()=>{
      const height=(u:number)=>4.4+u*1.91-5.54*u*u
      for(let k=0;k<7;k++){
        const u=k/7,v=(k+1)/7
        b.beam([0,height(u),.08+2.76*u],[0,height(v),.08+2.76*v],.055,k%2?0xa0d9dc:0xe6fff4)
      }
      b.ring(0,.764,2.84,.19,.14,.06,0xc8eeea,6)
    })
  }
  civicHall(b)
}
function street(b:Blocks) {
  b.box(0,-6,-376,558,5.92,348,0x82965d)
  b.flat(0,0,-323,359,242,0x625e65)
  for(let j=0;j<4;j++){
    const z=-221-39*j
    for(let i=-152;i<=152;i+=6)if(j!==1&&Math.abs(i-Math.round(i/32)*32)>7.9)b.flat(i,.027,z,2.35,.16,cream)
    for(let i=-4;i<=4;i++)crossing(b,i*32,z)
  }
  for(let x=-128;x<=128;x+=32){
    for(let d=204;d<348;d+=4)if(Math.min(...[221,260,299,338].map(a=>Math.abs(d-a)))>6)
      b.flat(x,.031,-d,.18,2.25,brass)
    for(const side of [-1,1]){
      for(let i=0;i<16;i++){
        // The last curb bay is the passenger drop-off, not a lamp island.
        if(x===0&&i===15)continue
        const z=-229-i*9
        if([221,260,299,338].some(d=>Math.abs(z+d)<7.8))continue
        lamp(b,x+side*5.86,z,side)
        if(i%2===0&&[221,260,299,338].every(d=>Math.abs(z+2.6+d)>8.6))tree(b,x+side*7.6,z+2.6,3.6+rand(z+x*side)*1.52)
      }
    }
  }
  for(const s of [-1,1]){
    b.flat(0,.068,-260+s*.84,358,.17,0xe8be90)
    b.box(0,5.15,-260+s*.5,335,.047,.047,ink)
  }
  for(let i=-10;i<=10;i++){
    const x=i*16+8
    b.box(x,0,-265.9,.18,5.6,.18,ink)
    b.box(x,5.24,-262.5,.12,.12,7,ink)
  }
  // One quay between consecutive bridge landings, no coincident pavements.
  const banks=[-175,-96,0,96,175]
  for(let i=1;i<banks.length;i++){
    const from=banks[i-1]+6.4,to=banks[i]-6.4
    b.box((from+to)/2,-.01,-208,to-from,.27,10,0xcba77a)
    for(let x=from+5;x<to-2;x+=8){
      tree(b,x,-205.6,3.5+rand(x)*2)
      lamp(b,x,-211.9,1)
    }
  }
}

export function metropolis(root:T.Group,mat:T.Material){
  const farms=new Blocks(),water=new Blocks(),streetBase=new Blocks(),square=new Blocks()
  country(farms);farms.put(root,mat)
  waterside(water);water.put(root,mat)
  street(streetBase);streetBase.put(root,mat)
  plaza(square);square.put(root,mat)
  const facades=facadeMaterial()
  towerOfCivilization(root,mat)
  for(let row=0;row<6;row++)for(let side=-5;side<5;side++){
    const x=side*32+16,z=-240.5-row*39
    const b=new Blocks(),windows=new Blocks(),seed=row*73+side+16
    if(row>=3&&Math.abs(x)<25)continue
    b.box(x,0,z,21,.26,28,0xc9a779)
    b.box(x,.26,z,20.6,.05,27.5,0xc7ad92)
    if(x===tower.x&&z===tower.z){
      b.put(root,mat)
      continue
    }
    if((side===-2&&row===2)||(side===1&&row===1)){
      b.box(x,.32,z,18,.12,25,0x799245)
      for(let i=0;i<9;i++)tree(b,x+6*Math.cos(i*2.4),z+10*Math.sin(i*2.4),5+rand(i)*6)
    }else{
      const near=Math.abs(x)<55&&row<4
      for(let i=0;i<2;i++){
        const k=seed+83*i
        const height=(Math.abs(x)<=20&&row<3?3:4)+Math.floor(rand(k)*((row>=2?12:6)+1))
        block(b,windows,x,z+(i?6.56:-6.56),near?13:16,12.15,height,k,near,i?2:0)
      }
    }
    b.put(root,mat)
    if(!windows.empty)windows.put(root,facades,false)
  }
  // A receding ridge behind the last street. Leave the two river mouths
  // clear and keep the near slopes behind the ends of the paved avenues.
  const ridge=new Blocks()
  for(const side of [-1,1]){
    for(let i=0;i<22;i++){
      const d=245+i*13
      const k=side*(i+1)
      const x=side*(227+rand(k)*32)
      ridge.ring(x,-6,-d,36+rand(k+.3)*13,6+rand(k+4)*16,15+rand(k+1)*20,choose([0x718b77,0x638076,0x678d82],k),8)
      ridge.ring(side*307,-9,-d,69,9+rand(k)*16,40+rand(k*5)*37,choose([0x72949b,0x647d92,0x73939b],k+1),7)
    }
    for(let i=0;i<15;i++){
      // Further foothills close the horizon well beyond both river mouths.
      const d=41+19*i
      ridge.ring(side*(379+rand(d)*26),-8,-d,84,3+rand(d)*9,24+rand(i+30)*38,0x88a1a0,7)
      ridge.ring(side*489,-10,-d,122,6+rand(i)*14,75+rand(i+20)*33,0x819ba9,8)
    }
    for(let j=0;j<17;j++){
      const x=side*(10+j*15)
      ridge.ring(x,-6,-504,55,8+rand(x)*17,17+rand(x*31)*28,choose([0x749176,0x53786a,0x658783],x),7)
      ridge.ring(x,-8,-565,75,9,36+rand(x*13)*48,0x637e8c,8)
    }
    for(let i=0;i<110;i++){
      const x=side*(8+rand(i*side)*176)
      tree(ridge,x,-449-rand(x)*37,4+rand(i*7)*11,true)
      tree(ridge,side*(182+rand(i)*25),-211-i*2.21,5+rand(x*3)*9,true)
    }
  }
  ridge.put(root,mat,false)
}
