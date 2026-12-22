import * as T from 'three'
import { expect, it } from 'vitest'
import { aim, driver } from '../src/cinema/lens'
import { motorTraffic, tramX, walkers } from '../src/cinema/lanes'
import { arrival, chapters, duration, square, stop, roadDistance } from '../src/cinema/script'
import { tower, towerOfCivilization } from '../src/cinema/landmark'
import { disposeTree, paint } from '../src/cinema/geometry'

it('projects the very same spire and deck in both reveals, with a continuous lens',()=>{
  const root=new T.Group()
  towerOfCivilization(root,paint())
  const bounds=new T.Box3().setFromObject(root)
  expect(root.children).toHaveLength(1)
  expect(bounds.max.y).toBeCloseTo(tower.tip)
  expect(bounds.getCenter(new T.Vector3()).x).toBeCloseTo(tower.x)
  expect(bounds.getCenter(new T.Vector3()).z).toBeCloseTo(tower.z)
  disposeTree(root)
  const camera=new T.PerspectiveCamera(),q=new T.Quaternion()
  let last=-1,turn=0
  for(let frame=20*60;frame<=78*60;frame++){
    const time=frame/60
    const {perspective}=aim(camera,time)
    if(last!==-1){
      turn=Math.max(turn,q.angleTo(camera.quaternion))
      if(Math.abs(perspective-last)>.005)throw Error('Projection jump at '+time)
    }
    q.copy(camera.quaternion)
    last=perspective
    if(time>=32.3&&time<=35.36||time>=55.6&&time<=61.5){
      const tip=new T.Vector3(tower.x,tower.tip,tower.z).project(camera)
      const deck=new T.Vector3(tower.x,tower.gallery,tower.z).project(camera)
      if(Math.abs(tip.x)>.85||tip.y>.99||tip.y<=deck.y||deck.y<-.9)throw Error('Lost tower at '+time)
    }
  }
  expect(turn).toBeLessThan(.035)
  expect(last).toBe(0)
  expect(chapters).toHaveLength(6)
  expect(duration).toBe(89)
})

it('keeps the basins, walkway, sedan and observation gallery clear of the carriageway',()=>{
  expect(roadDistance(arrival)).toBeCloseTo(stop.distance)
  expect(roadDistance(arrival+10)).toBeCloseTo(stop.distance)
  expect(stop.distance+2.41).toBeLessThan(-square.edge)
  expect(square.fountainZ+square.radius).toBeLessThan(square.edge-2)
  expect(square.fountainX-square.radius).toBeGreaterThan(10)
  expect(square.fountainX+square.radius).toBeLessThan(22)
  for(const {x,d} of walkers){
    if(d>305&&d<331)expect(Math.abs(x-tower.x)).toBeGreaterThan(10.5)
    if(d>345&&Math.abs(x)<9)expect(d+2.54).toBeLessThan(stop.distance)
  }
})

it('keeps opposing cars, cross traffic and the streetcar clear of each other',()=>{
  type Car={id:number,x:number,z:number,w:number,d:number}
  const vehicles:Car[]=[]
  for(let frame=20*60;frame<78*60;frame++){
    const t=frame/60,hero=driver(t)
    vehicles.length=0
    function add(id:number,x:number,z:number,angle:number){
      const s=Math.abs(Math.sin(angle)),c=Math.abs(Math.cos(angle))
      const w=id===-2?6.23:1.17*c+2.39*s,d=id===-2?1.46:2.39*c+1.17*s
      for(const v of vehicles){
        if(Math.abs(x-v.x)<v.w+w&&Math.abs(z-v.z)<v.d+d)
          throw Error('Body collision at '+t+'s between '+id+' and '+v.id)
      }
      vehicles.push({id,x,z,w,d})
    }
    add(-1,hero.x,hero.z,hero.angle)
    if(Math.abs(tramX(t))<173)add(-2,tramX(t),-260,0)
    motorTraffic(t,add)
  }
})
