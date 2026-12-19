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

 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',e=>{if(e.type()==='error'||e.text().includes('[intlify]'))errors.push(e.text())})
 await btn('Town Hall').click()
 await btn('Economy & finance').click()
 const line=page.locator('.finance details').filter({hasText:/Request \d+g/}).first()
 await line.locator('summary').first().click()
 const amount=Number((await line.locator('summary').first().innerText()).match(/Request (\d+)/)[1])
 const gold=()=>page.evaluate(async()=> (await import('/src/stores/session.ts')).useSession().state.gold)
 const before=await gold()
 await btn('Approve loan').first().click()
 await expect(page.locator('.finance')).toContainText('Outstanding principal '+amount)
 assert.equal(await gold(),before-amount)
 await page.keyboard.press('Escape')
 await page.keyboard.press('Escape')
 const info=await page.evaluate(async()=>{
   const v=(await import('/src/stores/session.ts')).useSession().valley
   const {quotePlan,pathSegment}=await import('/src/game/systems/planning.ts')
   const {roadType}=await import('/src/game/world.ts')
   for(let y=35;y<92;y++)for(let x=36;x<92;x++){
     if(!roadType(v.world,v.state,x,y))continue
     const path=pathSegment({x,y},{x:x+4,y})
     const q=quotePlan(v,'road',path,'wide-right')
     if(!q.outcome.ok||q.effective.length!==5)continue
     Object.assign(v.state.player,{x:x+.5,y:y+.5})
     return {x,y,cost:q.cost}
   }
   throw Error('no open verge')
 })
 await page.waitForTimeout(950)
 const box=await page.locator('.world-canvas canvas').boundingBox()
 const z=Math.min(2.35,Math.max(1.25,box.width/430))
 const cx=box.x+box.width/2,cy=box.y+box.height/2
 await page.keyboard.press('b')
 await page.getByRole('button',{name:/^Dirt Path/}).click()
 for(const w of [1,2,3]){
   await btn(w+' wide').click()
   await page.mouse.move(cx,cy)
   await page.mouse.down()
   await page.mouse.move(cx+4*16*z,cy,{steps:12})
   await page.mouse.up()
   await expect(btn(w+' wide')).toHaveAttribute('aria-pressed','true')
   await expect(page.locator('.plan-toolbar')).toContainText((w-1)*5+' tiles · '+(w-1)*130+'g')
   console.log(w,await page.locator('.plan-toolbar').innerText())
 }
 await page.keyboard.press('Escape')
 await page.keyboard.press('b')
 await btn('Widen road').click()
 await page.mouse.move(cx,cy)
 await page.mouse.down()
 await page.mouse.move(cx+4*16*z,cy,{steps:12})
 await page.mouse.up()
 console.log(info,await page.locator('.plan-toolbar').innerText())
 await btn('Confirm plan').click()

 const result=await page.evaluate(async()=>{
   const v=(await import('/src/stores/session.ts')).useSession().valley
   const roads=v.state.buildings.filter(b=>b.widened)
   if(!roads.length||roads.some(b=>!b.construction))throw Error('Expected active commission')
   return {count:roads.length,gold:v.state.gold}
 })
 assert.deepEqual(result,{count:5,gold:before-amount-info.cost})
 await page.waitForTimeout(300)
 await page.locator('.world-canvas canvas').screenshot({path:'test-results/road-orders.png'})
 await page.evaluate(async()=>{
   const v=(await import('/src/stores/session.ts')).useSession().valley
   v.setSpeed(1)
   for(let i=0;i<4200&&v.state.buildings.some(b=>b.widened&&b.construction);i++)v.tick(5*235)
   v.setSpeed(0)
   if(v.state.buildings.some(b=>b.widened&&b.construction))throw Error('unfinished lanes')
 })
 await page.waitForTimeout(450)
 await page.locator('.world-canvas canvas').screenshot({path:'test-results/road-widened.png'})
 assert.deepEqual(errors,[])
 console.log('PASS',result)
}finally{await browser.close()}
