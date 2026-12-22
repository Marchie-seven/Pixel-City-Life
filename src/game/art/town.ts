import {rect,oval,poly,type Brush} from './pixels'
import {townPlans} from '../../data/town'

const ids=new Set(townPlans.map(p=>p.def.id))
const ink='#493c42', shade='#734949', ivory='#ffdfaa', brass='#e9aa4c', glass='#487788'
const jade='#297675', mint='#62a493', slate='#394f60', frost='#e1f2ed'

// Same 16 px grid and bottom anchor as the village sprites.
export function townSprite(g:Brush,id:string,level:number,snow:number,full=false){
  if(id.startsWith('town-rail-')){stationPart(g,id,snow);return true}
  if(!ids.has(id))return false
  const w=g.canvas.width, c=w/2, y=g.canvas.height-4, r=w-6
  const box=(color:string,x:number,t:number,a:number,b:number)=>rect(g,color,x,t,a,b)
  const cap=snow?frost:ivory
  const lantern=(x:number,t:number)=>{
    box(slate,x-2,t-2,5,2);box(ink,x,t-14,2,13)
    box(ink,x-2,t-18,6,7);box(brass,x-1,t-17,4,5);box('#fff6b4',x,t-16,2,3)
    box(slate,x-3,t-19,8,2);box(ink,x,t-21,2,2)
  }
  if((id==='brick-road'||id==='town-lamps') && w===26 && y<30){
    box(ink,5,8,16,16)
    for(let j=0;j<5;j++)for(let i=0;i<3;i++)box(id==='brick-road'?'#c97955':'#cfbe99',6+i*5,9+j*3,4,2)
    if(id==='town-lamps')lantern(9,24)
    return true
  }
  if(id==='town-lamps'){
    const top=12
    box('#887565',5,top,w-10,y-top+2)
    for(let j=top;j<=y;j+=4)for(let i=5;i<r;i+=6)
      box(snow?frost:(i+j)%3?'#d7b78f':'#c69d79',i,j,Math.min(5,r-i+1),3)
    box(ink,c-5,y-4,11,4);box('#a85737',c-6,y-8,13,6)
    for(const t of [y-8,y-5,y-3])box(t===y-8?cap:'#eea85f',c-6,t,13,1)
    lantern(8,y);lantern(r-3,w===26?top+11:y)
    return true
  }
  if(full)return streetFacade(g,id,level,snow)
  if(['town-timber','town-kiln','town-masonry','town-tools'].includes(id)){
    const timber=id==='town-timber', kiln=id==='town-kiln', stone=id==='town-masonry'
    const wall=timber?'#b77544':stone?'#9b9892':kiln?'#bf5437':'#aa644a'
    const roof=timber?jade:kiln?shade:slate
    const e=y-27-(level-1)*6
    oval(g,'#30433855',3,y-5,w-6,9)
    // Banded brick stacks behind a pair of glazed sawtooth roof bays.
    for(const x of kiln?[r-13,r-24]:[r-15]){
      const t=x===r-24?e-20:e-28
      box(ink,x,t,8,e-t+3);box(wall,x+1,t+2,6,e-t)
      box(shade,x+5,t+2,2,e-t);box(ink,x-1,t,10,3)
      for(let i=t+5;i<e;i+=7)box(ivory,x+1,i,6,2)
    }
    box(ink,5,e,w-10,y-e+1);box(wall,6,e+1,w-12,y-e-2)
    for(let i=e+2;i<y-1;i+=4)for(let x=8+i%5;x<r-4;x+=9)box('#532f3455',x,i,5,1)
    for(const x of [5,c]){
      const end=x+c-5
      poly(g,ink,[[x-1,e],[end-2,e-14],[end,e-14],[end,e+1],[x-1,e+1]])
      poly(g,roof,[[x+2,e-1],[end-2,e-12],[end-2,e-1]])
      poly(g,snow?frost:ivory,[[x-1,e-2],[end-2,e-16],[end,e-14],[x,e]])
      box(glass,end-11,e-6,8,5);box('#bce4cf',end-10,e-5,6,1);box(ink,end-7,e-6,1,5)
    }
    for(let x=8;x<r-6;x+=9){
      box(ink,x,e+3,7,7);box(kiln?brass:glass,x+1,e+4,5,5)
      box(ivory,x+1,e+4,5,1);box(ink,x+3,e+4,1,5)
    }
    box(ink,5,y-2,w-10,3);box(ink,c-9,y-16,18,17)
    box(kiln?'#e97336':shade,c-7,y-14,14,14)
    for(let i=0;i<4;i++)box(kiln?brass:slate,c-7,y-14+i*3,14,2)
    box(cap,c-11,y-17,22,2)
    for(const x of [7,r-13]){
      if(timber){
        for(const j of [0,1,2]){
          const a=x+j%2*6+Math.floor(j/2)*3,t=y-5-Math.floor(j/2)*5
          oval(g,ink,a,t,7,7);oval(g,brass,a+1,t+1,5,5);box(shade,a+3,t+3,1,1)
        }
      }else if(kiln||stone){
        for(let j=0;j<3;j++)for(let k=0;k<2;k++){
          box(ink,x+6*k,y-3*j-3,6,4);box(stone?'#c8c7b7':'#ee905b',x+6*k+1,y-3*j-2,5,2)
        }
      }else{
        oval(g,ink,x,y-12,12,12);oval(g,brass,x+2,y-10,8,8);oval(g,slate,x+4,y-8,4,4)
        box(ink,x+5,y-14,2,15);box(ink,x-1,y-7,14,2)
      }
    }
    return true
  }
  const hall=id==='town-council', school=id==='town-academy', clinic=id==='town-infirmary'
  const flats=id==='town-flats', homes=id==='town-terrace', depot=id==='town-depot'
  const shop=id==='town-grocer'||id==='town-arcade'
  const wall=clinic?'#efd7ab':hall?'#e39c68':school||flats?'#b96049':depot?'#b59572':'#d88257'
  const trim=clinic||hall||id==='town-arcade'?jade:school||depot?slate:'#a84638'
  if(id==='brick-road'||id==='town-lamps')return false
  const large=w>=58 && y>=56
  const rows=(flats?3:school||hall&&y>=75?2:depot?0:1)+(homes||flats?level-1:0)
  const pitch=large?13:9
  const e=y-(large?19:14)-rows*pitch, top=Math.max(flats?5:1,e-(large?15:9))
  oval(g,'#30433855',3,y-6,w-6,10)
  box(ink,5,e,w-10,y-e+1);box(wall,6,e+1,w-12,y-e-2)
  for(let i=e+3;i<y-1;i+=4)for(let x=7+(i%3)*3;x<r-3;x+=13)box('#87443755',x,i,3,1)
  box(shade,r-3,e,4,y-e);box(ivory,6,e,2,y-e-1)
  box(shade,6,y-2,w-12,2)
  const pane=(x:number,t:number,lit:boolean)=>{
    box(ink,x-3,t,6,7);box(lit?'#f4b05f':glass,x-2,t+1,4,5)
    box(lit?'#fff1a8':'#91c4c1',x-2,t+1,1,4);box(ink,x-2,t+2,4,1)
    box(ivory,x-4,t+6,8,1)
  }
  const count=Math.floor((w-14)/(large?12:9))
  for(let j=0;j<rows;j++){
    for(let i=0;i<count;i++){
      const x=8+Math.floor((i+.5)*(w-16)/count), t=e+2+j*pitch
      if(large){
        box(shade,x-5,t-1,10,12);box(ink,x-4,t,8,10)
        box((i+j)%3===1?'#ffce78':glass,x-3,t+1,6,8)
        box('#fff1bc',x-3,t+1,1,6);box(ink,x,t,1,9);box(ink,x-3,t+4,6,1)
        box(ivory,x-5,t+9,10,1)
      }else pane(x,t,(i+j)%3===1)
    }
  }
  box(shade,5,y-13,w-10,2);box(ivory,5,y-14,w-10,1)
  for(const side of [-1,1]){
    const x=side<0?8:c+6
    if(shop){
      box(ink,x,y-10,c-14,9);box('#e69b55',x+1,y-9,c-16,7)
      for(let i=x+2;i<x+c-15;i+=5){box('#fff4ae',i,y-9,2,4);box(shade,i+2,y-9,1,7)}
    }else for(let i=9;i<=c-11;i+=10)pane(c+side*i,y-10,true)
  }
  box(ink,c-5,y-11,10,11);box('#945538',c-4,y-10,8,9)
  for(const x of [c-3,c+1])box('#ffc36c',x,y-9,2,5)
  box(ivory,c-6,y-1,12,2);box('#ae856b',c-7,y+1,14,1)
  if(shop){
    for(let x=4;x<w-4;x+=4){
      const a=Math.min(4,w-4-x)
      box(x%8?trim:ivory,x,y-14,a,5);box(x%8?shade:'#e9b982',x,y-9,a,2)
    }
    box(ink,r-1,y-19,6,1);box(brass,r+1,y-18,4,6)
  }
  if(id==='town-arcade'){
    for(let x=6;x<r-1;x+=10){
      box(ivory,x,y-7,2,8);box(cap,x-1,y-8,4,2)
      box(ivory,x+2,y-7,2,1);box(ivory,x-2,y-7,2,1)
      box(shade,x-1,y,4,1)
    }
  }
  if(depot){
    box(ink,c-9,y-13,18,13);for(let i=0;i<4;i++)box('#828886',c-8,y-12+i*3,16,2)
    for(const x of [7,14,r-7]){box(shade,x,y-6,7,7);box(brass,x+1,y-5,5,5);box('#ab683c',x+2,y-4,3,3)}
  }
  if(flats||shop||depot){
    const roof=depot?top-6:top
    box(ink,4,roof,w-8,e-roof+2);box(snow?frost:'#78737a',6,roof+2,w-12,e-roof-2)
    box(cap,5,roof+1,w-10,1)
    for(let x=9;x<r-5;x+=9){box(slate,x,roof+4,6,4);box('#95adb0',x,roof+3,6,2)}
    if(depot) for(let x=7;x<r;x+=4)box('#48465a',x,roof+9,1,e-roof-9)
    if(flats){
      box(ink,r-16,top-3,13,11);box('#ac6442',r-15,top-2,11,7)
      for(const t of [top-2,top+3])box(slate,r-16,t,13,1)
      box(cap,r-17,top-4,15,2)
    }
  }else{
    poly(g,ink,[[3,e],[9,top],[r-4,top],[w-3,e],[w-3,e+2],[3,e+2]])
    for(let j=1;j<e-top;j++){
      const a=10-Math.floor(j*.57)
      box(snow&&j<5?frost:j%3===0?ink:trim,a,top+j,w-2*a,1)
    }
    box(cap,9,top,w-18,1)
    if(homes){
      for(const x of [c-8,c+8]){
        poly(g,shade,[[x-6,e-2],[x,top-3],[x+6,e-2]])
        box(ivory,x-3,e-7,6,5);box(glass,x-2,e-6,4,4)
      }
    }
  }
  box(cap,4,e,w-8,1)
  if(hall){
    for(const x of [7,c-10,c+7,r-4]){box(ivory,x,y-13,3,13);box(cap,x-1,y-14,5,2)}
    poly(g,ivory,[[c-15,y-14],[c,y-22],[c+15,y-14]])
    box(brass,c-2,y-18,4,3)
    // Set the tower into the ridge, including on rotated lots.
    g.save()
    g.translate(0,top-15)
    box(ink,c-8,8,16,15);box(ivory,c-7,9,14,13)
    box(shade,c-8,21,16,2);box(brass,c-7,20,14,1)
    oval(g,slate,c-5,10,10,10);oval(g,'#fff3bd',c-4,11,8,8)
    box(ink,c,12,1,4);box(ink,c,15,3,1)
    oval(g,jade,c-9,2,18,9);box(mint,c-5,4,3,4)
    box(brass,c-1,0,2,5);box(cap,c-9,10,18,1)
    g.restore()
  }
  if(school){
    // Paired dormers, a school pennant and a book above the doors.
    for(const x of [c-14,c+14]){
      poly(g,ink,[[x-6,e-2],[x,top-4],[x+6,e-2]])
      box(cap,x-4,e-8,8,6);box(glass,x-3,e-7,6,5);box(slate,x,e-7,1,5)
    }
    box(ink,c,top-10,1,12);box('#b74535',c+1,top-10,9,5);box(brass,c+1,top-6,7,1)
    box(ink,c-8,y-19,16,7);box(brass,c-6,y-18,5,4);box(ivory,c+1,y-18,5,4)
    box(slate,c-11,y-12,22,2);box(cap,c-11,y-12,22,1)
    for(const x of [c-9,c+7])box(ivory,x,y-10,2,10)
  }
  if(clinic){
    box(ivory,c-6,e-4,12,12);box('#bd433b',c-2,e-3,4,10);box('#bd433b',c-5,e,10,4)
  }
  if(homes||flats||clinic||school||hall){
    for(const x of [6,r-7]){
      box(shade,x,y-2,7,3);box('#c06e41',x,y-2,6,2)
      oval(g,'#386448',x-1,y-6,9,5);oval(g,snow?frost:'#87ac4a',x,y-7,7,4)
      box('#ffd778',x+2,y-5,1,1);box('#e6734f',x+4,y-6,2,2)
    }
  }
  if(large&&!depot){
    box(ink,c-6,y-16,12,16);box('#975237',c-5,y-15,10,14)
    for(const x of [c-4,c+1]){box('#ffca70',x,y-14,3,7);box(shade,x,y-6,3,4)}
    box(brass,c-1,y-7,2,1);box(cap,c-7,y-17,14,2)
  }
  if(level>1&&!homes&&!flats){
    for(let i=0;i<level-1;i++)box(brass,8+i*4,e+1,3,3)
    lantern(5,y)
  }
  return true
}

// One grid cell is 16 px. An adult occupies about 24 px, a doorway 28 px.
// Build every course, lintel and window directly on the native pixel grid.
function streetFacade(g:Brush,id:string,level:number,snow:number){
  const w=g.canvas.width,c=w/2,y=g.canvas.height-6
  const hall=id==='town-council', clinic=id==='town-infirmary', academy=id==='town-academy'
  const flats=id==='town-flats', terrace=id==='town-terrace', shop=id==='town-arcade'||id==='town-grocer'
  const depot=id==='town-depot', mill=['town-timber','town-tools','town-kiln','town-masonry'].includes(id)
  const trim=hall||clinic||id==='town-arcade'||id==='town-timber'?jade:terrace||id==='town-kiln'?'#a74636':slate
  const wall=clinic?'#ffdfa5':hall?'#eabc84':id==='town-masonry'?'#aba9a1':depot?'#bd9266':academy||flats||mill?'#bb6048':'#db895b'
  const cap=snow?frost:ivory
  const box=(color:string,x:number,t:number,a:number,b:number)=>rect(g,color,x,t,a,b)
  const rows=flats?2:1
  const e=y-(mill?52:depot?46:34+rows*28)
  oval(g,'#46372f55',3,y-5,w-6,9)
  box(ink,5,e,w-10,y-e+2);box(wall,7,e+2,w-14,y-e-2)
  for(let t=e+3;t<y;t+=4)for(let x=9+t%7;x<w-13;x+=12)box('#743f3950',x,t,5,1)
  for(const x of [7,w-11]){
    box(shade,x,e,4,y-e)
    for(let t=e;t<y-4;t+=6)box(mill?'#cc8a69':ivory,x,t,3,5)
  }
  box(shade,6,y-4,w-12,4)
  function windowAt(x:number,t:number,a:number,h:number,lit:boolean){
    box(shade,x-1,t-1,a+2,h+3);box(ink,x,t,a,h)
    box(lit?'#ffca73':glass,x+1,t+1,a-2,h-2)
    box(lit?'#fff1af':'#96ced0',x+1,t+1,2,h-2)
    box(ink,x+Math.floor(a/2),t,1,h);box(ink,x,t+5,a,1)
    box(ivory,x-1,t+h,a+2,2)
  }
  if(mill||depot){
    if(mill){
      for(const x of id==='town-kiln'?[w-32,w-20]:[w-20]){
        const t=x===w-32?e-27:e-35
        box(ink,x,t,10,e-t);box(wall,x+1,t+2,7,e-t)
        box(shade,x+6,t+2,3,e-t);box(ink,x-1,t,12,3)
        for(let i=t+5;i<e;i+=8)box(ivory,x+1,i,7,2)
      }
      for(const x of [5,c]){
        const r=x+c-5
        poly(g,ink,[[x-1,e],[r-2,e-19],[r,e-19],[r,e+1],[x-1,e+1]])
        poly(g,trim,[[x+2,e-1],[r-2,e-17],[r-2,e-1]])
        poly(g,cap,[[x-1,e-2],[r-2,e-21],[r,e-19],[x,e]])
        for(let j=0;j<3;j++)box('#8bbbc1',r-7-j*5,e-9+j*2,4,7-j*2)
      }
    }else{
      box(ink,4,e-16,w-8,18);box(snow?frost:'#80888b',5,e-15,w-10,15)
      for(let x=7;x<w-5;x+=4)box(slate,x,e-14,1,14)
    }
    for(let x=13;x<=w-22;x+=12)windowAt(x,e+4,9,depot?8:12,id==='town-kiln')
    box(ink,c-15,y-30,30,31)
    for(let i=0;i<7;i++)box(id==='town-kiln'?'#ed843a':'#72818a',c-13,y-28+i*4,26,3)
    box(cap,c-17,y-32,34,2)
    for(const x of [9,w-25]){
      if(id==='town-timber'){
        for(const [a,t] of [[x,y-8],[x+8,y-8],[x+4,y-15]]){
          oval(g,ink,a,t,9,9);oval(g,brass,a+1,t+1,7,7);box(shade,a+3,t+3,3,3)
        }
      }else if(id==='town-tools'){
        oval(g,ink,x,y-17,16,16);oval(g,brass,x+2,y-15,12,12);oval(g,slate,x+5,y-12,6,6)
        box(ink,x+7,y-18,2,18);box(ink,x-1,y-10,18,2)
      }else for(let i=0;i<3;i++)for(let j=0;j<2;j++){
        box(ink,x+j*8,y-i*5-5,8,6);box(depot?brass:id==='town-kiln'?'#eb8451':'#cbc4ae',x+j*8+1,y-i*5-4,7,4)
      }
    }
  }else{
    for(let row=0;row<rows;row++){
      const t=e+5+row*28,n=Math.floor((w-20)/14)
      for(let i=0;i<n;i++)windowAt(Math.floor(10+(i+.5)*(w-20)/n)-5,t,10,16,(i+row+level)%3===0)
      box(shade,6,t+20,w-12,3);box(ivory,6,t+20,w-12,1)
    }
    for(const x of [12,w-26])windowAt(x,y-23,14,18,shop||clinic)
    box(ink,c-10,y-28,20,29);box('#85402e',c-8,y-26,16,26)
    for(const x of [c-7,c+1]){
      box(brass,x,y-25,6,13);box('#fff1ac',x+1,y-24,4,9)
      box(shade,x,y-20,6,1);box('#ad6344',x,y-10,6,8)
    }
    box(brass,c-2,y-13,2,2);box(cap,c-12,y-30,24,2)
    box('#ba936b',c-12,y,24,3);box(ivory,c-11,y,22,1)
    if(shop){
      for(let x=4;x<w-4;x+=6){
        const a=Math.min(6,w-4-x)
        box((x-4)%12?ivory:trim,x,y-34,a,7);box((x-4)%12?'#ca985a':shade,x,y-27,a,3)
      }
      if(id==='town-arcade')for(const x of [8,c-14,c+11,w-11]){box(ivory,x,y-24,3,24);box(cap,x-1,y-24,5,3)}
    }
    if(hall||academy){
      for(const x of [c-16,c+13])box(ivory,x,y-30,3,30)
      poly(g,ivory,[[c-20,y-28],[c,y-40],[c+20,y-28]])
      box(brass,c-4,y-34,8,4)
    }
    if(flats||shop){
      box(ink,4,e-13,w-8,15);box(snow?frost:'#807b7b',6,e-11,w-12,10)
      for(let x=10;x<w-12;x+=12){box(slate,x,e-8,9,6);box('#a0c5cc',x,e-8,9,2)}
      if(flats){
        box(ink,w-29,e-22,18,17);box('#ab6444',w-28,e-21,16,14)
        for(const t of [e-18,e-10])box(slate,w-29,t,18,2)
        box(cap,w-30,e-23,20,2)
      }
    }else{
      for(let j=0;j<18;j++){
        const x=13-Math.floor(j*.55)
        box(ink,x,e-18+j,w-2*x,1);box(snow&&j<5?frost:j%4?trim:shade,x+2,e-18+j,w-2*x-4,1)
      }
      box(cap,12,e-18,w-24,2)
      if(terrace||academy)for(const x of [c-17,c+17]){
        poly(g,ink,[[x-10,e-2],[x,e-22],[x+10,e-2]])
        box(ivory,x-5,e-12,10,10);box(glass,x-3,e-11,6,8);box(ink,x,e-11,1,8)
      }
    }
    if(hall){
      box(ink,c-12,e-30,24,32);box(ivory,c-10,e-29,20,28)
      oval(g,jade,c-13,e-40,26,16);box(brass,c-1,e-42,2,6)
      oval(g,ink,c-9,e-23,18,18);oval(g,'#fff1bf',c-7,e-21,14,14)
      box(ink,c-1,e-20,2,7);box(ink,c,e-15,6,2)
    }
    if(academy){box(ink,c,e-27,2,24);box('#ba4132',c+2,e-27,13,8);box(brass,c+2,e-21,13,2)}
    if(clinic){
      box(ink,c-10,e-16,20,20);box(ivory,c-9,e-15,18,18)
      box('#bc3930',c-3,e-13,6,14);box('#bc3930',c-7,e-9,14,6)
    }
  }
  box(ink,4,e,w-8,2);box(cap,5,e,w-10,1)
  for(let i=1;i<level;i++)box(brass,7+i*4,e+2,3,3)
  return true
}

// Fixed south-facing buildings use the same .94 baseline as the street facades.
function stationPart(g:Brush,id:string,snow:number){
  const w=g.canvas.width-10,c=w/2,y=g.canvas.height-7
  const box=(color:string,x:number,t:number,a:number,b:number)=>rect(g,color,x+5,t+y,a,b)
  const cap=snow?frost:ivory
  if(id==='town-rail-track'||id==='town-rail-end'){
    box('#6d5148',0,-16,w,16)
    for(let x=0;x<w;x+=8){
      box('#352d39',x,-15,4,14);box('#946351',x,-15,3,13)
      box(snow?'#c5d2d1':'#a48168',x+5,-9,2,2)
      box(snow?frost:'#816656',x+4,-16,4,2)
    }
    for(const row of [-13,-4]){
      box('#302d37',0,row,w,3);box('#e5b680',0,row,w,1)
      for(let x=1;x<w;x+=8)box(slate,x,row+1,2,1)
    }
    if(id==='town-rail-end'){
      for(const t of [-14,-5]){
        box(ink,w-14,t,12,4);box('#be513d',w-13,t,9,2)
      }
      box(ink,w-8,-21,6,20);box('#c64331',w-7,-20,4,18)
      for(let t=-18;t<-2;t+=7)box(ivory,w-7,t,4,3)
      box(cap,w-9,-22,8,2)
    }
    return
  }
  if(id==='town-rail-platform'){
    box('#91614c',0,-32,w,32)
    for(let j=0;j<5;j++)for(let i=-1;i<8;i++){
      const x=i*10+(j%2)*5
      if(x+9<=0)continue
      box((i+j)%3?'#d7a678':'#edbe8b',Math.max(0,x),-29+j*5,Math.min(w,x+9)-Math.max(x,0),4)
    }
    box(cap,0,-32,w,2);box(ink,0,-3,w,3);box('#b77d58',0,-3,w,1)
    for(let x=0;x<w;x+=8)box('#fff0bb',x,-26,6,1)
    return
  }
  if(id==='town-rail-signal'){
    oval(g,'#342c3c55',4,y-5,18,6)
    box(ink,4,-5,9,5);box(slate,6,-39,5,36)
    box(ivory,7,-36,2,30);box(ink,-3,-35,16,6)
    box('#bd3e30',-2,-34,12,4);box(ivory,0,-34,2,4)
    box(ink,5,-30,7,10);box('#ff6941',7,-28,3,3)
    box(brass,6,-11,5,2);box(cap,5,-40,7,2)
    return
  }
  // A low brick waiting room with a glazed clock gable and iron canopy.
  box(ink,1,-44,78,44);box('#bc5b41',3,-42,74,38)
  for(let row=0;row<9;row++)for(let i=0;i<9;i++)
    box('#db7953',3+i*8+(row%2)*3,-40+row*4,6,1)
  box('#865342',0,-5,80,4);box(ivory,0,-6,80,2)
  for(const x of [5,61]){
    box(ink,x,-27,14,18);box(glass,x+2,-25,10,14)
    box('#ffcb78',x+2,-19,10,8);box(ink,x+6,-25,2,15)
    box(slate,x,-21,14,2);box(ivory,x-1,-10,16,2)
  }
  box(ink,c-10,-30,20,30);box('#965135',c-8,-28,16,26)
  for(const x of [c-7,c+1]){
    box('#ffce79',x,-26,6,15);box('#fff0bf',x,-25,2,13)
    box(shade,x,-9,6,6);box(brass,x+2,-12,2,2)
  }
  box('#ac9584',c-12,-2,24,2)
  for(let i=0;i<13;i++){
    const x=12-i
    box(i%4===0?slate:jade,x,-53+i,80-2*x,1)
    if(i<3)box(cap,x,-53+i,80-2*x,1)
  }
  box(ink,-1,-41,82,4);box(brass,0,-40,80,1)
  for(const x of [21,56]){
    box(slate,x,-36,3,35);box(mint,x,-33,1,27)
    box(ink,x-1,-5,5,5);box(brass,x-1,-7,5,2)
    box(ink,x-2,-31,7,8);box('#ffdb88',x,-30,3,5)
  }
  box(jade,-1,-37,82,5);box(mint,-1,-36,82,1)
  box(ink,-2,-33,84,3);box(cap,-2,-33,84,1)
  box(ink,28,-54,24,23);box('#ce8152',30,-54,20,20)
  for(let i=0;i<=14;i++){
    box(slate,c-i,-66+i,i*2+1,3);box(cap,c-i,-67+i,2,2);box(cap,c+i,-67+i,2,2)
  }
  oval(g,ink,36,y-54,18,18);oval(g,'#ffe5ae',38,y-52,14,14)
  box(ink,c-1,-50,2,6);box(ink,c,-45,5,2);box(brass,c-1,-46,3,3)
}
