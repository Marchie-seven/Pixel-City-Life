import {canvas,rect,oval,poly,type Brush} from '../game/art/pixels'
import {propSprite} from '../game/art/sprites'
import {facade,ink,teal,ivory,line,random,glow} from '../preview/streets'
import {W,H} from './script'

const bronze='#b17241',gold='#f0b955',scarlet='#ac3c37',dark='#182838'
const trees=[propSprite('oak',1),propSprite('pine',2),propSprite('oak',0)]
export function foliage(g:Brush,x:number,base:number,h:number,index:number){
  const tree=trees[index%3]
  const w=Math.round(tree.width*h/tree.height)
  g.drawImage(tree,Math.round(x-w/2),Math.round(base-h),w,h)
}
export function station(){
  const c=canvas(1040,420),g=c.getContext('2d')!
  g.imageSmoothingEnabled=false
  const sky=g.createLinearGradient(0,0,0,142)
  sky.addColorStop(0,'#79b5ca');sky.addColorStop(1,'#ffdda0')
  g.fillStyle=sky;g.fillRect(0,0,1040,208)
  for(let i=0;i<22;i++){
    const x=i*51
    poly(g,i%2?'#809e86':'#7b9b9e',[[x-126,154],[x,38+random(i)*66],[x+110,154]])
  }
  rect(g,'#9b9e55',0,157,1040,120)
  for(let i=0;i<40;i++)foliage(g,i*27,185,60+Math.round(55*random(i)),i)
  facade(g,19,204,125,3,'shop',6)
  facade(g,173,196,109,2,'house',2)
  facade(g,308,194,184,3,'hall',7)
  facade(g,572,201,124,2,'shop',1)
  facade(g,710,204,147,3,'house',6)
  facade(g,895,210,112,3,'shop',5)
  for(const [i,x] of [5,154,283,512,551,703,846,873,1028].entries())foliage(g,x,234,112+i%4*29,i)
  rect(g,'#aa7758',0,208,1040,57)
  for(let y=208;y<255;y+=8)for(let x=-15+((y/8)%2)*9;x<1040;x+=19){
    rect(g,random(x+y)>.5?'#d6ab7c':'#dcb183',x,y,18,7)
  }
  rect(g,ivory,0,252,1040,3)
  rect(g,'#85493e',0,255,1040,4)
  rect(g,'#776165',0,259,1040,161)
  for(let i=0;i<1800;i++)rect(g,i%2?'#89706a':'#684e5b',Math.round(random(i*23)*1039),259+Math.round(random(i*2)*121),3+i%5,1)
  for(let x=0;x<1040;x+=48)rect(g,'#e9b575',x,325,26,2)
  for(const x of [57,229,319,529,743,890]){
    rect(g,ink,x-2,144,5,102)
    rect(g,teal,x-4,224,9,23)
    for(const y of [166,225,243])rect(g,gold,x-4,y,9,2)
    rect(g,ink,x-7,143,15,20)
    rect(g,ivory,x-5,145,11,15)
    rect(g,bronze,x,145,1,15)
    poly(g,ink,[[x-12,144],[x,132],[x+12,144]])
    glow(g,x,151,22)
  }
  for(const x of [85,247,310,473,705,927]){
    for(let i=0;i<6;i++)g.drawImage(propSprite('flowers',i%3),x+i*6,193+i%2*5,27,27)
    rect(g,'#884336',x+7,218,46,10)
    rect(g,'#e59551',x+5,217,50,3)
  }
  glow(g,618,13,230,'#ffe9a9')
  return c
}

function windowArch(g:Brush,x:number){
  const glass=['#ffbc73','#ffe397','#f5c791','#ffedb2']
  for(const [i,c] of [ink,bronze,ivory,teal,dark].entries()){
    const r=50-i*3
    oval(g,c,x-r,34+i*3,2*r,2*r)
    rect(g,c,x-r,84,2*r,101)
  }
  for(let i=-3;i<=3;i++)for(let j=0;j<9;j++){
    const p=x+i*10-4,q=51+j*15
    if(q<84-Math.sqrt(35**2-(i*10)**2))continue
    rect(g,glass[(j+i+4)%4],p,q,8,13)
    rect(g,'#ffeebd',p,q,2,13)
  }
  for(let i=-3;i<4;i++)line(g,bronze,x,91,x+i*9,66+Math.abs(i)*5,2)
  rect(g,bronze,x-37,93,74,6)
  rect(g,ivory,x-37,93,74,1)
  rect(g,ink,x-51,183,102,6)
  rect(g,gold,x-53,181,106,3)
  glow(g,x,86,77,'#ffe7a6')
}
// The commission room is drawn just once. Characters and the sunlight
// motes move over this painted stage, with a separate foreground gallery.
export function chamber(){
  const c=canvas(W,H),g=c.getContext('2d')!
  rect(g,dark,0,0,W,H)
  for(let i=0;i<10;i++){
    const x=i*78
    rect(g,teal,x+1,14,74,183)
    rect(g,'#223d44',x+5,17,66,178)
  }
  for(const x of [77,217,551,691])windowArch(g,x)
  for(const y of [4,12,22,173,187,199,203]){
    rect(g,bronze,0,y,W,4);rect(g,ivory,0,y,W,1)
  }
  for(const x of [11,145,283,485,623,757]){
    rect(g,ink,x-16,0,32,213)
    rect(g,bronze,x-11,0,22,208)
    rect(g,'#d99655',x-9,0,15,209)
    for(let i=-8;i<7;i+=4)rect(g,ivory,x+i,35,2,138)
    for(const y of [18,22,29,174,180,196,205]){
      rect(g,'#8c5040',x-16,y,32,6);rect(g,gold,x-17,y,34,3);rect(g,ivory,x-17,y,34,1)
    }
  }
  rect(g,'#783432',303,0,162,206)
  rect(g,'#a63734',308,0,152,194)
  for(let i=-7;i<=7;i++)rect(g,i%2?'#b44435':'#8d2d31',381+i*10,0,6,188)
  for(const x of [312,456]){
    rect(g,gold,x-1,0,3,188)
    rect(g,ivory,x+4,0,1,188)
  }
  for(const [i,fill] of [ink,gold,ivory,bronze,dark,teal].entries()){
    const r=52-i*2
    oval(g,fill,384-r,94-r,r*2,r*2)
  }
  for(let i=0;i<28;i++){
    const a=i*Math.PI/14
    rect(g,ivory,382+Math.round(37*Math.sin(a)),92+Math.round(37*Math.cos(a)),3,3)
  }
  for(const k of [-1,0,1]){
    const x=384+k*16,y=75+Math.abs(k)*13
    rect(g,gold,x-6,y,12,37-13*Math.abs(k))
    rect(g,ivory,x-6,y,4,37-13*Math.abs(k))
    poly(g,ivory,[[x-9,y],[x,y-10],[x+9,y]])
    for(let j=y+3;j<=108;j+=5)rect(g,bronze,x-2,j,5,2)
  }
  rect(g,ivory,360,113,48,3)
  rect(g,gold,364,119,40,2)
  for(const x of [247,521]){
    rect(g,gold,x,86,3,125)
    rect(g,bronze,x-6,207,16,6)
    oval(g,ivory,x-3,82,9,9)
    for(const sign of [-1,1])for(let i=0;i<23;i++){
      rect(g,i%9===0?bronze:scarlet,x+sign*i*1.6,93,2,77-i/2)
      rect(g,gold,x+sign*i*1.6,164-i/2,2,3)
    }
    rect(g,ivory,x-16,119,34,3)
    rect(g,gold,x-8,114,18,13)
  }
  rect(g,'#ba7850',0,212,W,160)
  for(let i=-16;i<=16;i++)line(g,'#925042',384+i*31,212,384+i*58,H,2)
  for(let j=0;j<5;j++)rect(g,'#995138',0,220+j*j*8,W,2)
  for(const k of [0,1,2,3]){
    const r=k===0?149:k===1?144:k===2?140:128
    poly(g,[ink,gold,ivory,'#aa3432'][k],[[384-r,212],[384+r,212],[384+r*1.55,H],[384-r*1.55,H]])
  }
  for(const x of [77,217,551,691]){
    poly(g,'#ffce6926',[[x-38,75],[x+38,75],[x-73,290],[x-193,290]])
  }
  return c
}
