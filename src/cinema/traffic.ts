import * as T from 'three'
import {Blocks,brass,choose,cream,ink,rand,red,verdigris} from './geometry'
import {driver} from './lens'
import {ease} from './script'
import {fleetSize,motorTraffic,tramX,walkers} from './lanes'

const black=0x222331
function sedan(body:number,official=false){
  const b=new Blocks()
  b.box(0,.27,0,1.88,.27,4.54,ink)
  b.box(0,.52,0,1.83,.59,4.46,body)
  b.box(0,1.1,0,1.88,.055,4.44,brass)
  b.box(0,1.15,.3,1.72,.9,2.82,body)
  b.box(0,1.24,.3,1.76,.73,2.7,0x386278)
  b.box(0,1.7,.3,1.77,.17,2.71,0x85b9bf)
  b.box(0,1.24,.3,1.45,.7,2.86,0x35515c)
  b.box(0,1.82,.3,1.49,.11,2.87,0x9cd0c4)
  b.box(0,2.02,.3,1.94,.15,3.03,ink)
  b.box(0,2.17,.3,1.78,.06,2.85,body)
  b.box(0,1.15,-1.68,1.27,.11,1.04,body)
  b.box(0,.53,-2.25,.98,.67,.09,ink)
  for(let j=-3;j<=3;j++)b.box(j*.125,.55,-2.307,.049,.56,.035,brass)
  b.box(0,.53,2.25,1.1,.31,.08,cream)
  for(const side of [-1,1]){
    b.box(0,.33,side*2.31,2,.16,.15,0xc79b6b)
    b.box(.72*side,.82,-2.25,.31,.25,.13,0xfff6b7)
    b.box(.72*side,.7,2.25,.32,.24,.16,red)
    for(const z of [-1.06,.28,1.66])b.box(.89*side,1.16,z,.11,.92,.13,body)
    for(const z of [.14,1.48])b.box(.94*side,.94,z,.07,.063,.235,cream)
    for(const z of [-1.49,1.43]){
      b.box(.92*side,.8,z,.4,.14,1.22,ink)
      b.box(.92*side,.94,z,.38,.06,1.18,body)
    }
  }
  if(official){
    b.box(0,1.23,2,.012,1.19,.035,brass)
    b.box(-.73,1.09,-2.06,.03,.9,.03,brass)
    b.box(-.73,1.59,-1.82,.04,.33,.48,red)
    b.box(0,.93,2.185,1.54,.3,.15,body)
  }
  return b.geometry()
}
function tram(){
  const b=new Blocks()
  b.box(0,.03,0,2.5,.61,12,ink)
  b.box(0,.64,0,2.72,1.05,12.2,0xb2362b)
  b.box(0,1.69,0,2.75,1.48,12.12,cream)
  b.box(0,3.17,0,2.9,.26,12.45,ink)
  b.box(0,3.43,0,2.48,.28,11,0x627572)
  for(const side of [-1,1]){
    for(let i=0;i<9;i++)b.box(side*1.39,1.86,i*1.31-5.24,.08,1.08,1.13,i%3?0x345465:brass)
    b.box(0,1.85,side*6.08,2.36,1.1,.08,0x385c6c)
    b.box(0,1.83,side*6.15,.14,1.17,.07,cream)
    b.box(0,.97,side*6.13,.49,.39,.1,0xfff7be)
    b.beam([0,3.7,0],[0,4.4,1.2*side],.09,ink)
    b.beam([0,4.4,1.2*side],[0,5.15,0],.09,ink)
  }
  return b.geometry()
}
export class Traffic {
  hero=new T.Group()
  door:T.Mesh
  private wheels:T.Mesh[]=[]
  private vehicles:T.InstancedMesh[]
  private tyres:T.InstancedMesh
  private wheelPose=new T.Object3D()
  private wheelWorld=new T.Matrix4()
  private walkers:T.InstancedMesh
  private transform=new T.Object3D()
  private rail:T.Mesh
  constructor(root:T.Object3D,mat:T.Material){
    root.add(this.hero)
    this.hero.add(new T.Mesh(sedan(0x16615a,true),mat))
    const panel=new Blocks()
    panel.box(.08,.53,.65,.11,.64,1.31,verdigris)
    panel.box(.08,1.17,.65,.12,.07,1.31,brass)
    panel.box(.08,1.24,.65,.09,.69,1.31,0x355565)
    panel.box(.08,1.93,.65,.11,.07,1.31,ink)
    this.door=panel.put(this.hero,mat)
    this.door.position.set(.868,0,.29)
    const disc=new Blocks()
    disc.ring(0,-.16,0,.43,.43,.32,black,12)
    for(const sign of [-1,1])disc.ring(0,sign*.16,0,.23,.23,.025,0xd8b98a,10)
    const wheel=disc.geometry()
    for(const x of [-1,1])for(const z of [-1.49,1.43]){
      const m=new T.Mesh(wheel,mat)
      m.position.set(x,.44,z);m.rotation.z=Math.PI/2
      this.hero.add(m);this.wheels.push(m)
    }
    this.hero.traverse(o=>{o.castShadow=o.receiveShadow=true})
    const models=[0xd05d39,0xe4ac51,0x3e6274,0x556a42,0xe3ccb1].map(c=>sedan(c))
    const batch=(geometry:T.BufferGeometry,n:number)=>{
      const mesh=new T.InstancedMesh(geometry,mat,n)
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      mesh.frustumCulled=false
      mesh.castShadow=true
      mesh.receiveShadow=true
      root.add(mesh)
      return mesh
    }
    this.vehicles=models.map(model=>batch(model,Math.ceil(fleetSize/models.length)))
    this.tyres=batch(wheel,4*fleetSize)
    this.wheelPose.rotation.z=Math.PI/2
    this.rail=new T.Mesh(tram(),mat)
    this.rail.rotation.y=-Math.PI/2
    this.rail.castShadow=true
    root.add(this.rail)
    this.walkers=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial({flatShading:true}),walkers.length*7)
    this.walkers.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.walkers.frustumCulled=false;this.walkers.castShadow=true
    root.add(this.walkers)
  }
  draw(t:number){
    const car=driver(t)
    this.hero.position.set(car.x,car.z<-202?0:.018,car.z)
    this.hero.rotation.y=car.angle
    this.door.rotation.y=(ease(t,71.6,72.25)-ease(t,73.2,73.68))*1.17
    for(const wheel of this.wheels)wheel.rotation.x=car.z/.43
    this.rail.position.set(tramX(t),.01,-260)
    this.rail.visible=Math.abs(tramX(t))<173
    this.tyres.count=0
    for(const m of this.vehicles)m.count=0
    motorTraffic(t,this.placeCar)
    for(const m of this.vehicles)m.instanceMatrix.needsUpdate=true
    this.tyres.instanceMatrix.needsUpdate=true
    this.drawPeople(t)
  }
  private placeCar=(id:number,x:number,z:number,yaw:number)=>{
    const car=this.transform,body=this.vehicles[id%this.vehicles.length]
    car.scale.setScalar(1)
    car.position.set(x,z<-202?0:.018,z)
    car.rotation.y=yaw
    car.updateMatrix()
    body.setMatrixAt(body.count++,car.matrix)
    for(const sign of [-1,1])for(const axle of [-1.49,1.43]){
      this.wheelPose.position.set(sign,.44,axle)
      this.wheelPose.updateMatrix()
      this.tyres.setMatrixAt(this.tyres.count++,this.wheelWorld.multiplyMatrices(car.matrix,this.wheelPose.matrix))
    }
  }
  private drawPeople(t:number){
    let n=0
    const obj=this.transform,m=this.walkers,tint=new T.Color()
    const bit=(x:number,y:number,z:number,w:number,h:number,d:number,c:number)=>{
      obj.position.set(x,y,z);obj.scale.set(w,h,d);obj.updateMatrix()
      m.setMatrixAt(n,obj.matrix);m.setColorAt(n++,tint.setHex(c))
    }
    obj.rotation.set(0,0,0)
    for(let i=0;i<walkers.length;i++){
      const {x,d,phase,tempo}=walkers[i]
      const sway=phase+t*tempo
      const z=-d-2.54*Math.sin(sway)
      const swing=Math.sin(t*(4+rand(i)*1.5)+phase)*.21*Math.cos(sway)
      const y=(z<-345&&Math.abs(x)<9?.26:.31)+Math.abs(swing)*.12
      const skin=choose([0x96583e,0xffbc82,0xce8d57,0xf8c68f],i*17)
      const coat=choose([0xc8543d,0x305870,0xe6a64d,0x377869,0x683b59,0xe4dbc4],i)
      for(const s of [-1,1]){
        bit(x+s*.115,y+.26,z+s*swing,.18,.52,.235,ink)
        bit(x+s*.295,y+.85,z-s*swing,.13,.54,.17,coat)
      }
      bit(x,y+.81,z,.49,.68,.37,coat)
      bit(x,y+1.36,z,.46,.46,.42,skin)
      bit(x,y+1.58,z,.53,.18,.57,i%3===0?brass:0x473335)
    }
    m.count=n;m.instanceMatrix.needsUpdate=true;m.instanceColor!.needsUpdate=true
  }
}
