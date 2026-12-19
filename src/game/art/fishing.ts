import {canvas,rect,oval,type Brush} from './pixels'

const ink='#433738',timber='#895036',oak='#be7845',honey='#efb764',cream='#ffe6ac',foam='#d3f3e9'
const teal=['#21454b','#2a6466','#378689','#59afa5']
const clay=['#623436','#9b4537','#cb603c','#ef9052']
const indigo=['#303958','#405178','#596e9e','#8c9fbd']

// Work in whole sprite pixels. Share slate courses, posts and rigging across the quay.
export function shoreHouse(g:Brush,id:string,c:number,y:number,level:number,snow=0){
  g.save();g.translate(c-16,y-39)
  const r=(x:number,y:number,w:number,h:number,col:string)=>rect(g,col,x,y,w,h)
  const pier=id==='fish-pier',store=id==='fish-store'
  const ramp=store?indigo:pier?clay:teal
  const top=(store?14:pier?19:16)-(level-1)*2
  const left=pier?1:2,w=pier?18:28
  oval(g,'#2b2c396b',-1,30,36,11)
  for(let i=0;i<5;i++){
    r(0,30+i*2,32,2,ink);r(1,30+i*2,30,1,i%2?oak:'#d49958')
    r(3+i*5,30+i*2,1,1,timber)
  }
  for(const x of [0,29]){
    r(x,32,3,7,ink);r(x+1,33,1,5,oak);r(x,32,3,1,cream);r(x,35,3,1,honey)
  }
  r(left,top,w,34-top,ink)
  for(let j=top+1;j<33;j+=3){
    r(left+1,j,w-2,2,store?'#87a8b5':'#eac087')
    r(left+1,j,w-2,1,store?'#b8cdd0':'#ffe2ab')
  }
  for(const x of [left+1,left+w-3,10]){
    r(x,top,2,34-top,timber);r(x,top,1,32-top,oak)
  }
  const door=store?12:4
  r(door,22,store?14:7,12,ink)
  for(let i=0;i<(store?6:3);i++)r(door+1+i*2,23,1,10,oak)
  if(store){
    for(let i=0;i<6;i++){r(13+i,24+i,1,2,honey);r(19+i,29-i,1,2,honey)}
    r(18,23,2,10,timber)
  }else r(door+5,28,1,2,cream)
  for(const x of store?[4]:pier?[12]:[13,21]){
    r(x,23,6,7,ink);r(x+1,24,4,5,'#487e89')
    r(x+1,24,3,2,foam);r(x+2,24,1,5,timber);r(x,26,6,1,timber);r(x-1,30,8,1,oak)
  }
  if(!pier){
    r(23,top-13,5,10,ink);r(24,top-12,2,8,clay[2]);r(22,top-13,7,2,timber)
  }
  // Stepped eaves with staggered glazed shingles.
  for(let j=0;j<11;j++){
    const x=left+3-Math.floor(j/2),size=w+2*(left-x)
    r(x,top-9+j,size,2,ink)
    r(x+1,top-9+j,size-2,1,ramp[j%3===2?0:2])
    for(let i=x+2+(Math.floor(j/3)%2)*2;i<x+size-2;i+=5){
      r(i,top-9+j,1,1,ramp[1])
      if(j%3===0)r(i+1,top-9+j,2,1,ramp[3])
    }
  }
  r(left+2,top-10,w-4,1,ink);r(left+3,top-9,w-6,1,honey)
  r(left,top+2,w,2,'#492d3655')
  if(snow){
    g.globalAlpha=snow
    for(let j=0;j<4;j++)r(left+3-Math.floor(j/2),top-10+j,w-6+2*Math.floor(j/2),1,j===3?'#acc9de':'#f6ffff')
    for(let x=left;x<left+w;x+=4)r(x,top,3,1+x%3,foam)
    g.globalAlpha=1
  }
  // Carved fish trade sign.
  const sx=left+Math.floor(w/2)-6
  r(sx,top-3,12,7,ink);r(sx+1,top-2,10,5,'#295062')
  r(sx+4,top-1,5,3,foam);r(sx+3,top,7,1,'#7cc3c5');r(sx+2,top-1,1,3,foam);r(sx+7,top-1,1,1,ink)
  if(pier){
    r(21,6,3,28,ink);r(22,6,1,27,oak)
    for(let i=0;i<10;i++){r(22+i,14-i,2,2,timber);r(22+i,14-i,1,1,honey)}
    r(20,5,13,2,ink);r(21,5,11,1,oak)
    r(30,7,1,10,ink);r(29,16,3,3,honey)
    for(let j=0;j<9;j++){
      const x=26+Math.floor(j/3),width=9-2*Math.floor(j/3)
      r(x,19+j,width,1,j%2?'#44777a':'#79aaa2')
      for(let i=j%2;i<width;i+=3)r(x+i,19+j,1,1,cream)
    }
    r(20,6,1,9,ink);r(16,6,5,3,'#cb4936');r(17,7,3,1,cream)
  }
  if(!store&&!pier){
    for(let i=0;i<6;i++){
      r(11+3*i,20,3,3,i%2?cream:'#cd5b36')
      r(11+3*i,23,2,1,i%2?honey:'#9c4133')
    }
  }
  for(const x of store?[3,9,24]:[22]){
    const y=x===9?31:29
    r(x,y,6,6,ink);r(x+1,y+1,4,4,oak);r(x+1,y+2,4,1,timber);r(x,y,6,1,honey)
    if(store)r(x+1,y,4,1,foam)
  }
  r(1,24,3,6,ink);r(2,25,1,3,'#ffd65e')
  if(level>1){r(6,top-13,2,7,timber);r(8,top-13,6,3,clay[2]);r(9,top-12,4,1,cream)}
  if(level>2){r(15,1,2,6,timber);r(14,1,4,3,ink);r(15,1,2,2,honey)}
  g.restore()
}

export function skiff(){
  const node=canvas(16,16),g=node.getContext('2d')!
  const colors=[ink,timber,oak,honey,cream,'#40848a',foam,'#c84832']
  const rows=['         0','        40','       440','      4440','     44440','    777770','   4444440','  0000000000000','  032255532330','   0111111110','    02222220',' 66  000000  6','     5555  66']
  rows.forEach((row,y)=>[...row].forEach((s,x)=>{if(s!==' ')rect(g,colors[+s],x,y+2,1,1)}))
  return node
}

export function jetty(){
  const node=canvas(16,16),g=node.getContext('2d')!
  rect(g,'#2a404e80',0,5,16,10)
  rect(g,ink,0,3,16,10)
  for(let x=0;x<16;x+=3){
    rect(g,x%2?oak:'#d2965b',x,4,2,8)
    rect(g,honey,x,4,2,1)
  }
  for(const x of [1,12])for(const y of [2,10]){
    rect(g,ink,x,y,3,5);rect(g,timber,x+1,y+2,1,2);rect(g,cream,x,y,3,2)
  }
  return node
}
