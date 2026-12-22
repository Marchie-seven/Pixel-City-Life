import {chromium} from '@playwright/test'
import assert from 'node:assert/strict'
const browser=await chromium.launch({headless:true,channel:'chrome'})
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.goto('http://127.0.0.1:5173/')
 await page.waitForSelector('.world-canvas canvas')
 await page.evaluate(async()=>{
   const {scenario}=await import('/src/game/systems/scenarios.ts')
   const {takeOffice}=await import('/src/game/systems/settlement.ts')
   const {stationOrigin}=await import('/src/game/systems/station.ts')
   const {IndexedSaveRepository,encodeSave}=await import('/src/services/saves.ts')
   const a=scenario('office')
   a.rank=2;a.departing=true
   const s=takeOffice(a),origin=stationOrigin(s)
   s.speed=0
   s.buildings=s.buildings.filter(b=>b.y>=origin.y+8)
   s.content.buildings=s.content.buildings.filter(b=>!b.id.startsWith('town-rail-'))
   for(const dict of Object.values(s.content.translations))for(const id in dict)if(id.includes('town-rail-'))delete dict[id]
   delete s.clearedVegetation
   for(const test of [false,true]){
     const repo=new IndexedSaveRepository(test?'pixel-city-life-test':'pixel-city-life',test)
     const doc=encodeSave(s,test)
     delete doc.schemaVersion
     doc.state.gold=test?15678:14567
     await repo.write(test?1:2,doc)
   }
 })
 await page.reload()
 await page.waitForSelector('.world-canvas canvas')
 for(const test of [false,true]){
   const info=await page.evaluate(async test=>{
     const {useSession}=await import('/src/stores/session.ts')
     const {IndexedSaveRepository,SCHEMA_VERSION}=await import('/src/services/saves.ts')
     const game=useSession()
     game.intro=false
     const result=test?await game.enterTest(false):await game.load(2)
     if(!result.ok)throw Error(JSON.stringify(result))
     const repo=new IndexedSaveRepository(test?'pixel-city-life-test':'pixel-city-life',test)
     const slot=test?1:2
     const original=await repo.migrationBackup(slot)
     const current=await repo.read(slot)
     const b=game.state.buildings.find(b=>b.kind==='town-rail-station')
     Object.assign(game.state.player,{x:b.x+2.5,y:b.y+3.6})
     game.updateSetting('zoom',1)
     return {gold:game.state.gold,test:game.testing,current:current.schemaVersion===SCHEMA_VERSION,
       before:original.state.buildings.filter(b=>b.kind.startsWith('town-rail-')).length,
       count:current.state.buildings.filter(b=>b.kind==='town-rail-station').length,
       population:game.state.population,originalGold:original.state.gold}
   },test)
   assert.deepEqual(info,{gold:test?15678:14567,test,current:true,before:0,count:1,population:200,originalGold:test?15678:14567})
   await page.waitForTimeout(950)
   await page.locator('.world-canvas canvas').screenshot({path:'test-results/migrated-'+(test?'test':'normal')+'.png'})
   console.log('PASS',info)
 }
 await page.evaluate(async()=>{
   const game=(await import('/src/stores/session.ts')).useSession()
   await game.leaveTest()
   if(game.state.gold!==14567)throw Error('test data escaped')
 })
 await page.reload()
 await page.waitForSelector('.world-canvas canvas')
 assert.deepEqual(await page.evaluate(async()=>{
   const g=(await import('/src/stores/session.ts')).useSession()
   return [g.state.buildings.filter(b=>b.kind==='town-rail-station').length,g.state.gold,g.state.population]
 }),[1,14567,200])
 assert.deepEqual(errors,[])
 console.log('PASS reload and test isolation')
}finally{await browser.close()}
