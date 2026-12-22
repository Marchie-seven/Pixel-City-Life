import {Blocks,brass,choose,cream,ink,rand,red,verdigris} from './geometry'
import {bend,riverEnd,riverStart} from './lens'

export function tree(b:Blocks,x:number,z:number,h:number,pine=false){
  b.box(x,0,z,h*.076,h*.56,h*.076,0x684537)
  const dark=choose([0x23534b,0x285946,0x345940,0x386447],x+z)
  if(pine){
    for(let i=0;i<3;i++){
      const r=h*(.26-i*.045)
      b.ring(x,h*(.26+i*.18),z,r,.045,h*.4,[dark,0x326b53,0x589057][i],7)
    }
  }else{
    const mid=choose([0x7fa94e,0x739542,0x498259,0xc78835,0xe79a34],x*51+z)
    const lit=mid>0xb00000?0xffc64e:0xa8bd53
    b.ring(x,h*.32,z,h*.17,h*.31,h*.19,dark,7)
    b.ring(x,h*.51,z,h*.31,h*.22,h*.25,mid,7)
    b.ring(x,h*.76,z,h*.22,h*.12,h*.15,lit,7)
    for(const s of [-1,1])b.box(x+s*h*.19,h*(s<0?.47:.57),z+h*.06,h*.29,h*.22,h*.35,mid)
    b.box(x-h*.05,h*.82,z+h*.06,h*.32,h*.15,h*.29,mid)
  }
}
export function lamp(b:Blocks,x:number,z:number,side:number){
  b.box(x,0,z,.44,.78,.44,ink)
  b.box(x,.75,z,.15,4.2,.15,0x284149)
  b.box(x,4.4,z,.25,.16,.25,brass)
  b.box(x-side*.41,4.85,z,1.18,.16,.15,ink)
  b.beam([x,4.16,z],[x-side*.69,4.88,z],.1,ink)
  b.box(x-side*.94,4.28,z,.44,.55,.46,0xffe78a)
  b.box(x-side*.94,4.8,z,.64,.14,.66,ink)
  b.box(x-side*.94,4.2,z,.49,.1,.49,brass)
}

function farmhouse(b:Blocks,x:number,z:number){
  b.at(x,0,z,x<0?1.57:-1.57,()=>{
    b.box(0,.02,0,9,4.7,6,0xeeba70)
    b.box(0,0,0,9.2,.8,6.2,0x924935)
    for(let i=0;i<8;i++)b.box(0,4.65+i*.34,0,10,.36,7.4-i*.93,i%2?0xb04436:0xd05838)
    b.box(0,4.45,0,10,.23,7.4,0x693739)
    b.box(-2,6,1,.83,2.7,.83,0xaa5042)
    b.box(0,.1,3.1,1.5,2.9,.16,0x374b4b)
    for(const s of [-1,1]){
      b.box(2.7*s,1.6,3.14,1.75,1.5,.32,0x3e5055)
      b.box(2.7*s,1.7,3.34,1.44,1.21,.11,0xf5a746)
      b.box(2.7*s,1.6,3.44,.12,1.55,.12,0x72413b)
    }
  })
}

export function country(b:Blocks){
  b.box(0,-6,57,550,5.85,402,0x8da74b)
  for(let d=-44;d<riverStart;d+=2){
    const a=bend(d),c=bend(d+2)
    const strip=(left:number,right:number,h:number,color:number)=>{
      b.face([a+left,h,-d],[a+right,h,-d],[c+right,h,-d-2],[c+left,h,-d-2],color)
    }
    strip(-5.72,5.72,-.065,0xd3ab6e)
    strip(-4.5,4.5,.01,0x655b55)
    strip(-4.28,4.28,.018,0x81756a)
    for(const s of [-4,4])strip(s-.075,s+.075,.032,0xffdb95)
    if(d%6===0)strip(-.09,.09,.032,cream)
    for(const s of [-1,1]){
      if(d%6===0&&d<82)b.box(a+s*5.66,-.2,-d,.23,1.24,.23,0x764535)
      if(d<82)b.beam([a+s*5.66,.65,-d],[c+s*5.66,.65,-d-2],.14,0xcf9453)
      const j=s*49.3+d
      for(let i=0;i<9;i++){
        const x=a+s*(4.7+rand(j+i)*3)
        b.box(x,-.16,-d-rand(j*9+i)*2,.17,.18+rand(j-i)*.36,.13,choose([0x678036,0xd8b63d,0xb9c663,0xffda70],j*2-i))
      }
      if(d>=58&&d<118&&d%4===0)tree(b,a+s*(7.5+rand(j)*3),-d,6+rand(d-s)*5,true)
      if(d<57&&d%16===0)tree(b,a+s*8.4,-d,5+rand(j)*2)
    }
  }
  for(const side of [-1,1]){
    for(let i=0;i<15;i++){
      const d=-23+i*8
      if(d>57)break
      const x=bend(d)+side*21
      const c=choose([0xbcd15e,0xdf9d36,0xf3c549,0xaaa43e],d*side)
      b.flat(x,-.12,-d,24,7.6,c)
      for(let j=0;j<9;j++)b.box(x,-.14,-d-3.4+j*.82,23,.26,.46,j%2?c:0xffda63)
    }
    for(let i=0;i<5;i++)farmhouse(b,side*(17+rand(i)*4)+bend(21*i),-21*i+9)
    for(let i=0;i<135;i++){
      const d=40+rand(side*67+i)*98
      tree(b,bend(d)+side*(12+rand(17*i+side)*74),-d,3+rand(i+side)*9,i%3!==2)
    }
    for(let i=0;i<30;i++){
      const d=rand(i*.08)*108-18
      const x=side*(86+rand(i+7)*82)
      b.ring(x,-6,-d,36+rand(i)*15,8,14+rand(i-5)*28,choose([0x657b64,0x507466,0x66845a],i*55),7)
    }
  }
}

export function bridge(b:Blocks,x:number,z:number,length:number,main=true){
  b.at(x,0,z,0,()=>{
    const w=main?13.5:10
    b.box(0,-1.5,0,w,1.48,length,0x724840)
    b.flat(0,.018,0,w,length,0x5a5555)
    for(const s of [-1,1]){
      const side=s*(w/2-1.5)
      b.box(side+s*.65,.01,0,2,.24,length,0xbb9773)
      b.box(side+s*1.29,.24,0,.19,1.06,length,0x294756)
      b.box(side+s*1.29,1.3,0,.25,.15,length,brass)
      b.flat(side-s*.8,.044,0,.15,length,cream)
      for(let i=-length/2+2;i<length/2;i+=4){
        b.box(side+s*1.29,.24,i,.32,1.42,.32,ink)
        if((i+length/2-2)%12===0&&main)lamp(b,side+s*.09,i,s)
      }
      for(const end of [-1,1]){
        const start=end*(length/2-5)
        b.box(side,-6,start,1.65,7,2.7,0xc3885c)
        if(!main)continue
        b.box(side,1,start,1.45,11,1.62,red)
        b.box(side,12,start,1.65,.6,2.02,cream)
        b.box(side,12.6,start,.68,2.2,1,red)
        b.box(side,14.8,start,.85,.34,1.18,brass)
        b.beam([side,12,start],[side,2,end*length/2],.4,red)
        const base=start/12
        for(let i=0;i<12;i++){
          const z=base*i,y=4+8*(i/12)**2
          b.beam([side,y,z],[side,4+8*((i+1)/12)**2,z+base],.33,red)
          b.box(side,.2,z,.14,y-.2,.14,0xab5238)
        }
      }
    }
    for(let j=-length/2;j<length/2;j+=4)b.flat(0,.042,j,.16,1.88,cream)
    if(main)for(const side of [-1,1]){
      const at=side*(length/2-5)
      for(const y of [8.8,11.35])b.box(0,y,at,10.5,.41,.78,red)
      for(let i=-4;i<4;i+=2){
        b.beam([i,9,at],[i+2,11.5,at],.25,0xce6243)
        b.beam([i,11.5,at],[i+2,9,at],.25,0xce6243)
      }
    }
  })
}

export function waterside(b:Blocks){
  const z=-(riverStart+riverEnd)/2
  for(const x of [-96,0,96])bridge(b,x,z,riverEnd-riverStart,x===0)
  for(let i=0;i<3;i++){
    const x=[-96,0,96][i]
    b.box(x,-5,z-24,15,4,3,0x9c7153)
    b.box(x,-5,z+24,15,4,3,0x9c7153)
  }
  for(const d of [riverEnd,riverStart])for(let i=0;i<94;i++){
    const x=i*6-279
    b.box(x,-5,-d,6,4.95,1.3,0x88665b)
    b.box(x,-.12,-d,6,.12,1.45,0xd79d67)
  }
}
