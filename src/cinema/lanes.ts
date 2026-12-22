import {bend} from './lens'
import {roadDistance} from './script'

// All traffic uses the same absolute playhead. Give crossing traffic a time
// slot at the intersection instead of hiding cars as the sedan approaches.
const oncoming=7, widthClearance=3.9
function distance(i:number,t:number) {
  return 146+i*29-(t-35)*6.7-Math.max(0,35-t)*i*.8
}
export const tramX=(t:number)=>(t-50.55)*8

function freeSlot(time:number,speed:number,d:number) {
  const lead=widthClearance/Math.abs(speed)
  const at=time+1.8/speed
  if(roadDistance(at-lead)<d+widthClearance&&roadDistance(at+lead)>d-widthClearance)return false
  const opposite=time-2.15/speed
  for(let i=0;i<oncoming;i++){
    if(distance(i,opposite-lead)>d-widthClearance&&distance(i,opposite+lead)<d+widthClearance)return false
  }
  return true
}
function timetable(){
  const cars=[]
  for(let row=0;row<4;row++)for(const side of [-1,1]){
    const d=221+row*39-side*3,speed=side*6.4
    for(let t=6+side*2+row*.71;t<104;t+=6.9){
      for(let offset=0;offset<4;offset+=.25){
        if(!freeSlot(t+offset,speed,d))continue
        cars.push({time:t+offset,speed,d})
        break
      }
    }
  }
  return cars
}
const crossings=timetable()
export const fleetSize=oncoming+crossings.length
export function motorTraffic(t:number,visit:(id:number,x:number,z:number,yaw:number)=>void){
  for(let i=0;i<oncoming;i++){
    const d=distance(i,t)
    if(d>=-30)visit(i,bend(d)-2.15,-d,Math.PI+Math.atan2(bend(d-.5)-bend(d+.5),1))
  }
  for(let i=0;i<crossings.length;i++){
    const {speed,time,d}=crossings[i],x=(t-time)*speed
    if(Math.abs(x)<177)visit(i+oncoming,x,-d,-Math.sign(speed)*Math.PI/2)
  }
}

// Walking lanes lie entirely between the curb, trees and shopfronts.
// Neighbours keep their order even when they turn back at a crossing.
function promenades(){
  const list=[]
  for(const avenue of [0,-32,32,-64,64])for(let row=0;row<4;row++)for(const side of [-1,1]){
    if(row===2&&((avenue===32&&side===1)||(avenue===64&&side===-1)))continue
    const length=row===3?15:22
    const count=avenue===0?row===3?5:7:4
    for(const lane of avenue===0?[6.66,8.49]:[6.63]){
      const tempo=.31+.053*Math.sin(lane+row*5+avenue)
      for(let j=0;j<count;j++){
        list.push({
          x:avenue+side*lane,d:(row===3?347:229+39*row)+2.83+j*(length-5.66)/(count-1),
          phase:row*7+lane*2+side*13+avenue+j*.37,tempo
        })
      }
    }
  }
  return list
}
export const walkers=promenades()
