import { canvas, rect, oval } from './pixels'
import type { Species } from '../systems/animals'

const colors:Record<Species,string>={
  deer:'#d99853',rabbit:'#e4c6a2',boar:'#795449',chicken:'#ffefbf',cow:'#fcf3df',sheep:'#eee4ca',pig:'#f69e95'
}
export function faunaSprite(k:Species,frame:number){
  const node=canvas(20,20),g=node.getContext('2d')!
  const ink='#493631',c=colors[k],small=k==='rabbit'||k==='chicken'
  const x=small?5:2,y=small?11:8,head=frame===2?12:y-3
  oval(g,'#29283550',x,16,16-x,3)
  for(const i of [x+2,11]){
    const dx=frame===1?(i===11?-1:1):0
    rect(g,ink,i+dx,14,2,4)
    rect(g,k==='chicken'?'#d4833e':c,i+dx,14,1,3)
  }
  oval(g,ink,x,y,16-x,16-y)
  oval(g,c,x+1,y,14-x,15-y)
  if(k==='sheep')for(let i=3;i<13;i+=3)oval(g,'#fff8e5',i,7+(i%2),5,5)
  if(k==='cow'){rect(g,ink,5,8,4,4);rect(g,ink,8,11,3,3)}
  if(k==='deer'){rect(g,'#ffe1ae',5,10,2,1);rect(g,'#ffe1ae',9,11,1,1)}
  if(k==='boar')for(let i=4;i<12;i+=2)rect(g,ink,i,7,2,2)
  if(k==='chicken')rect(g,'#995744',4,10,3,3)
  rect(g,c,12,head+2,3,12-head)
  const face=k==='sheep'?ink:c
  rect(g,ink,12,head,6,6);rect(g,face,12,head,6,5)
  rect(g,k==='chicken'?'#f49c33':k==='pig'?'#ca6864':face,16,head+3,4,2)
  rect(g,k==='sheep'?'#fffbee':'#281d2a',15,head+1,1,2)
  for(const i of [12,16]){
    if(k==='deer'){rect(g,ink,i,head-4,1,4);rect(g,ink,i-1,head-3,1,2)}
    if(k==='rabbit'){rect(g,c,i,head-5,2,6);rect(g,'#dd9985',i,head-4,1,3)}
    if(k==='cow')rect(g,'#d5ae68',i,head-2,2,2)
  }
  if(k==='chicken')rect(g,'#d34b30',13,head-2,4,2)
  if(k==='boar')rect(g,'#fff4d2',18,head+2,1,3)
  if(k==='pig'){rect(g,ink,17,head+3,1,1);rect(g,ink,19,head+3,1,1);rect(g,'#b36665',12,head-2,2,3)}
  if(k==='cow'||k==='deer'){
    rect(g,ink,1,10,2,1);rect(g,ink,0,11+frame%2,1,3)
    rect(g,'#f4c571',12,head+5,2,2)
  }
  if(k==='chicken'){rect(g,'#de9b60',9,13,3,1);rect(g,'#ffcf8c',8,12,4,1)}
  if(k==='rabbit')oval(g,'#fff4db',4,12,4,3)
  return node
}