import {chromium,expect} from '@playwright/test'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:process.env.PCL_BROWSER ?? (process.platform==='win32'?'chrome':undefined)}),page=await browser.newPage({viewport:{width:1440,height:900}})
page.setDefaultTimeout(9500)
const btn=name=>page.getByRole('button',{name,exact:true})
try{
 await page.addInitScript(()=>localStorage.setItem('pcl-locale','en-US'))
 await page.goto(process.env.PCL_URL??'http://127.0.0.1:5173/')
 await btn('Skip prologue').click()
 await btn('Pause time').click()
 const info=await page.evaluate(async()=>{
 const v=(await import('/src/stores/session.ts')).useSession().valley
 const {quotePlan,pathSegment}=await import('/src/game/systems/planning.ts')
 const {getTile}=await import('/src/game/world.ts')
 for(let y=20;y<104;y++)for(let x=22;x<103;x++){
 if(getTile(v.world,x,y)==='water'||getTile(v.world,x+1,y)!=='water')continue
 let end=x+1
 while(getTile(v.world,end,y)==='water')end++
 const quote=quotePlan(v,'road',pathSegment({x,y},{x:end,y}),'timber-deck')
 if(quote.outcome.ok&&end-x<=8&&end-x>=3){
 // Center the browser camera on a generated crossing without changing terrain or resources.
 Object.assign(v.state.player,{x:x+.5,y:y+.5})
 return {x,y,length:quote.bridgeLength,end,price:quote.cost,before:v.state.gold}
 }}
 throw Error('no suitable river')
 })
 await page.waitForTimeout(950)
 const box=await page.locator('.world-canvas canvas').boundingBox()
 const z=Math.min(2.35,Math.max(1.25,box.width/430))
 const cx=box.x+box.width/2,cy=box.y+box.height/2
 await page.keyboard.press('b')
 await btn('Plan timber bridge').click()
 await page.mouse.move(cx,cy)
 await page.mouse.down()
 await page.mouse.move(cx+(info.end-info.x)*16*z,cy+16*z,{steps:12})
 await page.mouse.up()
 console.log(info,await page.locator('.plan-toolbar').innerText())
 await btn('Confirm plan').click()
 const record=await page.evaluate(async()=>{const s=(await import('/src/stores/session.ts')).useSession().valley.state,b=s.buildings.find(b=>b.bridge);return {length:b?.bridge.length,commissioned:!!b?.construction,gold:s.gold}})
 console.log(record)
 assert.deepEqual(record,{length:info.length,commissioned:true,gold:info.before-info.price})
}finally{await browser.close()}
