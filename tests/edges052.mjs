import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'
const b=await chromium.launch({channel:'chrome',headless:true})
try{
const p=await b.newPage({viewport:{width:1440,height:900}})
p.on('pageerror',console.error)
await p.goto('http://127.0.0.1:5173/')
await p.waitForSelector('.world-canvas canvas')
await p.evaluate(async()=>{
 const {ValleyScene}=await import(performance.getEntriesByType('resource').find(e=>e.name.includes('/src/game/scenes/ValleyScene.ts')).name)
 const original=ValleyScene.prototype.syncWorld
 ValleyScene.prototype.syncWorld=function(...args){window.scene=this;return original.apply(this,args)}
 const g=(await import('/src/stores/session.ts')).useSession()
 g.intro=false;g.updateSetting('zoom',.62);window.g=g;g.valley.setSpeed(0)
 const s=g.state
 s.buildings.push({uid:'repro',x:88,y:36,kind:'town-council',level:1,condition:100})
 s.buildings.push({uid:'edge',x:94,y:36,kind:'town-council',level:1,condition:100})
 g.valley.refresh()
})
let failures=0
for(const [x,y,zoom] of [[127,37,.62],[2,2,1.5],[2,126,.62],[127,126,.62],[65,65,1],[127,37,.62]]){
 await p.evaluate(([x,y,k])=>{window.g.updateSetting('zoom',k);Object.assign(window.g.state.player,{x,y})},[x,y,zoom])
 await p.waitForTimeout(1100)
 const data=await p.evaluate(async()=>{
 const {CHUNK}=await import('/src/game/art/terrain.ts')
 const {buildingAt}=await import('/src/game/world.ts')
 const a=window.scene,v=a.cameras.main.worldView, missing=[]
 for(let j=Math.max(0,Math.floor(v.top/16/CHUNK));j<=Math.floor(Math.min(2047,v.bottom-1)/16/CHUNK);j++)
 for(let i=Math.max(0,Math.floor(v.left/16/CHUNK));i<=Math.floor(Math.min(2047,v.right-1)/16/CHUNK);i++)
 if(!a.terrain.has('ground-'+i+','+j))missing.push([i,j])
 return {x:v.x/16,y:v.y/16,missing,loaded:a.terrain.size,building:a.landscape.has('b-edge')&&a.landscape.has('b-repro'),saved:[94,98].every(x=>buildingAt(g.state,x,37)?.uid==='edge')}
 })
 console.log(data)
 if(y===37)await p.locator('.world-canvas canvas').screenshot({path:'test-results/edge-'+(process.env.EDGE_LABEL||'after')+'.png'})
 if(data.missing.length||!data.saved||y===37&&!data.building)failures++
}
assert.equal(failures,0)
// Follow the player continuously across the x=112 boundary in both directions.
await p.evaluate(()=>{
 const {world,state}=g.valley
 for(let x=97;x<128;x++){
   world.tiles[44*128+x]='grass'
   world.props.delete(x+',44')
 }
 Object.assign(state.player,{x:102.5,y:44.5})
})
await p.waitForTimeout(700)
for(const key of ['d','a']){
 await p.keyboard.down(key)
 await p.waitForFunction(key=>key==='d'?g.state.player.x>=120:g.state.player.x<=103,key,{timeout:8500})
 await p.keyboard.up(key)
 await p.waitForTimeout(400)
 assert.equal(await p.evaluate(()=>scene.landscape.has('b-repro')&&scene.landscape.has('b-edge')),true)
}
console.log('PASS continuous walk across x=112 and back')
} finally {await b.close()}
