import {chromium,expect} from '@playwright/test'
import assert from 'node:assert/strict'
import {preview} from 'vite'
const browser=await chromium.launch({channel:'chrome'})
let server
try{
 const errors=[]
 const page=await browser.newPage({viewport:{width:1440,height:900}})
 page.setDefaultTimeout(18000)
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,180))})
 await page.addInitScript(()=>localStorage.setItem('pcl-locale','en-US'))
 const click=name=>page.getByRole('button',{name,exact:true}).click()
 await page.goto('http://127.0.0.1:5173/')
 await click('Skip prologue')
 await page.keyboard.press('F8')
 await click('Copy current game to test save')
 await click('Confirm replacing test save')
 await click('Quick tests')
 for(let pass=0;pass<2;pass++)for(const [name,people,lines] of [['行政建设',236,0],['大地图探索',200,0],['城镇发展',236,0],['住房升级',236,0],['铁路交通',236,2],['千人综合',1036,2]]){
   await click(name)
   await expect(page.locator('.quick-lab fieldset').first()).toBeEnabled()
   await expect(page.locator('.world-canvas canvas')).toHaveCount(1)
   await page.waitForTimeout(500)
   const data=await page.evaluate(async()=>{
     const g=(await import('/src/stores/session.ts')).useSession(),s=g.state
     return [s.population,s.rail?.lines.length,s.realm?.places.length,g.valley.world.tiles.length,g.testing]
   })
   assert.deepEqual(data,[people,lines,6,147456,true])
   console.log('PASS',name,data)
 }
 await click('定位 赤松镇')
 assert.equal(await page.evaluate(async()=>(await import('/src/stores/session.ts')).useSession().state.player.x),298.5)
 server=await preview({preview:{port:4193,host:'127.0.0.1',strictPort:true}})
 await page.goto('http://127.0.0.1:4193/')
 await click('Skip prologue')
 await expect(page.locator('.world-canvas canvas')).toBeVisible()
 await page.keyboard.press('F8')
 await page.waitForTimeout(600)
 await expect(page.locator('.dev-status,.quick-lab,.test-banner')).toHaveCount(0)
 await expect(page.locator('.version')).toHaveText('v0.5.0-alpha.1')
 assert.deepEqual(errors,[])
 console.log('PASS production build, hidden developer UI and clean console')
}finally{
 await browser.close()
 if(server)await server.close()
}
