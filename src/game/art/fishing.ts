import {rect,poly,type Brush} from './pixels'

export function shoreHouse(g:Brush,id:string,c:number,y:number,level:number){
  const pier=id==='fish-pier',store=id==='fish-store'
  const ink='#473d3a',pine='#87573a',sun='#f3cf87'
  const roof=store?'#476598':pier?'#a34e39':'#26776e'
  const base=y-6,top=base-15-2*level
  for(let i=0;i<4;i++){
    rect(g,ink,c-16,base+i*2,32,2)
    rect(g,i%2?'#c88e5f':'#dca974',c-15,base+i*2,30,1)
  }
  const x=c-(pier?13:12),w=pier?18:24
  rect(g,ink,x,top,w,base-top)
  for(let j=top+1;j<base-1;j+=3)rect(g,store?'#93b8be':'#f2d19f',x+1,j,w-2,2)
  rect(g,pine,x+3,base-10,6,10)
  rect(g,sun,x+7,base-6,1,1)
  rect(g,ink,x+10,base-10,w-12,6)
  rect(g,'#7ac7cd',x+11,base-9,w-14,4)
  poly(g,ink,[[x-3,top+2],[x+3,top-8],[x+w-3,top-8],[x+w+3,top+2]])
  for(let j=0;j<8;j++)rect(g,j%3?roof:'#594847',x+3-j/2|0,top-7+j,w-6+j,1)
  rect(g,sun,x+3,top-8,w-6,1)
  rect(g,ink,x+4,top-3,11,5)
  rect(g,'#a8edef',x+8,top-2,5,3)
  rect(g,'#a8edef',x+6,top-2,2,1)
  rect(g,'#a8edef',x+6,top,2,1)
  rect(g,ink,x+11,top-1,1,1)
  if(pier){
    rect(g,pine,c+7,top-6,2,base-top+7)
    rect(g,ink,c+6,top-5,11,2)
    for(let j=0;j<10;j+=2)rect(g,'#ead4a3',c+10+j%6,top-3,1,12-j/2)
    rect(g,'#416c74',c+10,base-5,4,6)
  }
  for(const i of [-15,13]){
    rect(g,ink,c+i,base-2,3,9)
    rect(g,sun,c+i,base-2,3,2)
  }
  if(store)for(const i of [3,9]){
    rect(g,pine,c+i,base-4,6,6)
    rect(g,'#cbe8e7',c+i+1,base-4,4,2)
  }
}