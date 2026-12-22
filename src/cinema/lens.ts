import * as T from 'three'
import {W,H,ease,mix,roadDistance,stop} from './script'
import {tower} from './landmark'

export const riverStart=144, riverEnd=202
export function bend(d:number){
  return 5*Math.sin((d+10)*.063)*(1-ease(d,87,123))
}
export function driver(t:number){
  const d=roadDistance(t)
  return {x:bend(d)+1.8+(stop.x-1.8)*ease(t,63.3,68),z:-d,angle:Math.atan2(bend(d-.5)-bend(d+.5),1)}
}

// Clockwise orbital angle, elevation, length, vertical field of view,
// and point of interest relative to the car. Smooth piecewise Hermite
// eases brake and turn independently, including the departing crane.
type Shot=[number,number,number,number,number,number,number,number]
const rail:Shot[]=[
  [20,90,76,21,39,0,0,-4],
  [23,90,81,25,38,0,0,-4],
  [26,66,69,28,40,0,0,-4],
  [29,21,35,19,46,0,1,-3],
  [32,1,10,11,50,0,1.6,-1],
  [34,-4,5,9.2,48,0,1.4,-1],
  [37,2,10,12,50,0,1.8,-3],
  [40,-3,4,10,55,0,1.8,-2],
  [43,2,9,11,51,0,2,-3],
  [46,7,14,14,48,-.3,2,-2],
  [48,1,5,11,52,0,1.7,-1],
  [50,-6,8,12,54,.5,2,-3],
  [52,-8,18,21,54,.5,5,-9],
  [54,-22,24,38,52,2,13,-11],
  [57,-53,31,74,48,4,15,-6],
  [60,-74,32,139,47,1,13,22],
  [62,-43,35,152,47,0,11,37],
  [64,-13,43,106,44,-2,7,23],
  [66,0,49,62,42,-3,3,5],
  [68,0,50,38,42,-3.45,3,-8.2],
  [71,0,51,33,42,-3.45,3,-9.15],
  [74,0,51,30,42,-3.45,3,-10.6],
  [78,0,51,23,42,-3.45,2.4,-13.95],
]
function spline(t:number,k:number){
  let i=0
  while(i<rail.length-2 && rail[i+1][0]<t)i++
  const a=rail[i],b=rail[i+1],prev=rail[i-1]??a,next=rail[i+2]??b
  const span=b[0]-a[0],u=Math.max(0,Math.min(1,(t-a[0])/span))
  const m=(b[k]-prev[k])*span/(b[0]-prev[0]),n=(next[k]-a[k])*span/(next[0]-a[0])
  return mix(a[k],b[k],u*u*(3-2*u))+u*(1-u)*((1-u)*m-u*n)
}
export function aim(camera:T.PerspectiveCamera,t:number){
  const car=driver(t),deg=Math.PI/180
  const orbit=spline(t,1)*deg+car.angle*ease(t,25,32)
  const reveal=ease(t,30.55,33.2)*(1-ease(t,34.55,38.7))
  const crane=ease(t,52.35,55.95)*(1-ease(t,60.85,64.38))
  const lift=spline(t,2)*deg,r=spline(t,3)
  const fov=spline(t,4)+6*reveal-5*crane*(1-ease(t,56.1,58.6))
  const focus=new T.Vector3(car.x+spline(t,5),spline(t,6),car.z+spline(t,7))
  camera.position.set(Math.sin(orbit)*Math.cos(lift),Math.sin(lift),Math.cos(orbit)*Math.cos(lift))
    .multiplyScalar(r).add(focus)
  // Keep the approved travelling rail. The camera looks up on the D chord,
  // then follows the observation deck before opening out to the square.
  if(crane>0){
    const pullback=ease(t,56.35,61.85)
    const target=new T.Vector3(tower.x-15*pullback,tower.gallery+1-23*pullback,tower.z-8*pullback)
    const direction=target.sub(camera.position).setLength(r)
    focus.lerp(direction.add(camera.position),crane)
  }
  camera.lookAt(focus)
  camera.rotateX(11.6*deg*reveal)
  camera.rotateZ(.028*Math.sin(t*1.4)*ease(t,26,32)*(1-ease(t,36,40))+.055*Math.sin((t-53)*.42)*ease(t,50,54)*(1-ease(t,60,65)))
  const perspective=ease(t,23,32)*(1-ease(t,65,72))
  // At focus depth r, both projections have the same framing. Blend the
  // homogeneous divisors, not two images. Adjust depth to keep both clip planes.
  const h=r*Math.tan(fov*deg/2),w=h*W/H,near=.25,far=720
  const a=perspective/r,b=1-perspective
  const f=(a*(far+near)+2*b)/(far-near)
  camera.projectionMatrix.set(1/w,0,0,0,0,1/h,0,0,0,0,-f,-a*near-b-f*near,0,0,-a,b)
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  camera.updateMatrixWorld()
  return {car,focus,perspective}
}
