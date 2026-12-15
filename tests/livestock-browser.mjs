import { chromium,expect } from '@playwright/test'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:process.platform==='win32'?'chrome':undefined})
const page=await browser.newPage({viewport:{width:1440,height:900}})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
page.on('console',e=>{if(e.type()==='error'||e.text().includes('[intlify]'))errors.push(e.text())})
const button=name=>page.getByRole('button',{name,exact:true})
try{
  await page.addInitScript(()=>localStorage.setItem('pcl-locale','en-US'))
  await page.goto(process.env.PCL_URL??'http://127.0.0.1:5173/')
  await button('Skip prologue').click()
  await button('Pause time').click()
  const canvas=page.locator('.world-canvas canvas')
  await canvas.waitFor()
  const target=await page.evaluate(async()=>{
    const {valley:v}= (await import('/src/stores/session.ts')).useSession()
    const {editZone,removeZone}=await import('/src/game/systems/zones.ts')
    const {MINUTE_MS}=await import('/src/game/systems/clock.ts')
    const s=v.state
    for(let y=60;y<70;y++)for(let x=56;x<73;x++){
      const z=editZone(s,'livestock',{x:x-1,y:y-1,width:5,height:4})
      if(!z)continue
      if(!v.build('coop',x,y).ok){removeZone(s,z.id);continue}
      v.setSpeed(1)
      const b=s.buildings.at(-1)
      if(!b.construction)throw Error('missing project')
      for(let i=0;i<1600&&b.construction;i++)v.tick(5*MINUTE_MS)
      s.autoManage=true
      for(let i=0;i<1800&&!s.bag.egg;i++)v.tick(5*MINUTE_MS)
      if(!s.bag.egg)throw Error('no eggs')
      v.setSpeed(0)
      s.equippedTool='hand'
      const a=s.ecology.animals.find(a=>a.pen===b.uid&&(!a.moved||s.day*1440+s.minute-a.moved>=4)&&Object.values(v.actors).every(p=>Math.hypot(p.x-a.x-.5,p.y-a.y-.5)>.9))
      if(!a)throw Error('all animals behind villagers')
      return {x:a.x,y:a.y,player:s.player,eggs:s.bag.egg}
    }
    throw Error('plot')
  })
  await page.waitForTimeout(550)
  const box=await canvas.boundingBox(),z=Math.min(2.35,Math.max(1.25,box.width/430))
  await canvas.screenshot({path:'test-results/livestock.png'})
  await page.mouse.click(box.x+box.width/2+((target.x+.5)*16-Math.round(target.player.x*16))*z,box.y+box.height/2+((target.y+.5)*16-Math.round(target.player.y*16))*z)
  await expect(page.getByRole('dialog')).toContainText('Chicken')
  await page.keyboard.press('Escape')
  await button('Town ledger').click()
  await expect(page.locator('.finance')).toContainText('Supplies & livestock')
  await page.locator('.finance summary').filter({hasText:'Hen house'}).first().click()
  await expect(page.locator('.finance')).toContainText('Feed costs')
  assert.deepEqual(errors,[])
  console.log('PASS',target)
}finally{await browser.close()}