import {chromium} from '@playwright/test'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome'})
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.goto('http://127.0.0.1:5173/')
 await page.waitForSelector('.world-canvas canvas')
 const result=await page.evaluate(async()=>{
   const g=(await import('/src/stores/session.ts')).useSession()
   const {ValleyScene}=await import(performance.getEntriesByType('resource').find(e=>e.name.includes('/src/game/scenes/ValleyScene.ts')).name)
   const {lab}=await import('/src/game/systems/frontierLab.ts')
   const {encodeSave}=await import('/src/services/saves.ts')
   g.intro=false;await g.enterTest(true)
   const draw=ValleyScene.prototype.drawActors
   let scene
   ValleyScene.prototype.drawActors=function(...args){scene=this;return draw.apply(this,args)}
   const s=lab('rail')
   Object.assign(s.player,{x:129.5,y:67.5});s.speed=0
   if(!g.restoreTest(encodeSave(s,true)).ok)throw Error('restore')
   const life=g.valley.residents
   const ids=['mira','elm-0']
   life.routeBudget=10
   for(const [i,id] of ids.entries()){
     life.ride(id,{x:128.5,y:65.5+i})
     life.go(g.valley.actors[id],{x:130.5,y:65.5+i})
   }
   for(let wait=0;wait<100&&!scene;wait++)await new Promise(r=>setTimeout(r,100))
   if(!scene)throw Error('scene failed to start')
   const seen=new Set()
   for(let i=0;i<35;i++){
     life.walk(40)
     await new Promise(requestAnimationFrame)
     for(const id of ids){
       const a=g.valley.actors[id]
       const sprite=scene.actors.get(id)
       if(Math.floor(a.x)===129&&sprite?.visible&&sprite.alpha===1&&sprite.depth>10995)seen.add(id)
     }
   }
   return {seen:[...seen],end:ids.map(id=>g.valley.actors[id].x)}
 })
 console.log(result)
 assert.equal(result.seen.length,2)
 assert.ok(result.end.every(x=>x>130))
 assert.deepEqual(errors,[])
}finally{await browser.close()}
