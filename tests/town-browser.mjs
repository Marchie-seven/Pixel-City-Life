import {chromium,expect} from '@playwright/test'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:process.env.PCL_BROWSER??'chrome',headless:true})
try {
  const page=await browser.newPage({viewport:{width:1440,height:900}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(process.env.PCL_URL??'http://127.0.0.1:5173/')
  await expect(page.locator('.world-canvas canvas')).toBeVisible()
  const result=await page.evaluate(async()=>{
    const {buildingSprite}=await import('/src/game/art/sprites.ts')
    const {townPlans}=await import('/src/data/town.ts')
    const {useSession}=await import('/src/stores/session.ts')
    const {encodeSave,IndexedSaveRepository}=await import('/src/services/saves.ts')
    const {scenario}=await import('/src/game/systems/scenarios.ts')
    const {footprint}=await import('/src/game/footprint.ts')
    const s=scenario('town')
    s.rank=2;s.stage=2;s.tutorial.status='skipped'
    s.content.buildings=s.content.buildings.filter(b=>!b.id.startsWith('town-'))
    for(const key of Object.keys(s.content.translations['zh-CN']))if(key.startsWith('buildings.town-'))delete s.content.translations['zh-CN'][key]
    await new IndexedSaveRepository().write(2,encodeSave(s))
    const session=useSession()
    const outcome=await session.load(2); if(!outcome.ok)throw Error(JSON.stringify(outcome))
    session.intro=false
    const sheet=document.createElement('canvas')
    sheet.width=960;sheet.height=1400
    const g=sheet.getContext('2d')
    g.imageSmoothingEnabled=false
    g.fillStyle='#f3e4bd';g.fillRect(0,0,960,1400)
    for(const [i,{def,zh}] of townPlans.entries()){
      const x=i%3*320,y=Math.floor(i/3)*280
      for(let level=1;level<=3;level++)for(let o=0;o<4;o++){
        const {width,height}=footprint(def,o)
        const image=buildingSprite(def.art,width,height,level,def.id,o,level===3?1:0)
        const ctx=image.getContext('2d')
        if(!ctx.getImageData(0,0,image.width,image.height).data.some(n=>n))throw Error(def.id)
        if(level===1&&!o){
          g.fillStyle='#a5bb74';g.fillRect(x+4,y+4,312,233)
          g.drawImage(image,x+160-image.width,y+245-image.height*2,image.width*2,image.height*2)
          g.textAlign='center';g.fillStyle='#413833';g.font='bold 20px Microsoft YaHei'
          g.fillText(zh,x+160,y+265)
        }
      }
    }
    sheet.id='sheet';sheet.style='position:fixed;top:0;left:0;z-index:99999'
    document.body.append(sheet)
    return session.state.content.buildings.filter(b=>b.id.startsWith('town-')).length
  })
  assert.equal(result,13)
  await page.locator('#sheet').screenshot({path:'test-results/town-sheet.png'})
  await page.locator('#sheet').evaluate(el=>el.remove())
  await page.keyboard.press('b')
  await page.locator('.town-filter button').last().click({timeout:5000})
  await expect(page.locator('.blueprint')).toHaveCount(14)
  await expect(page.locator('.blueprint').first()).toBeEnabled()
  await page.screenshot({path:'test-results/town-menu.png'})
  await page.locator('.blueprint').first().click()
  await expect(page.locator('.blueprint')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await page.evaluate(async()=>{
    const {useSession}=await import('/src/stores/session.ts')
    const {encodeSave,IndexedSaveRepository}=await import('/src/services/saves.ts')
    const {scenario}=await import('/src/game/systems/scenarios.ts')
    const s=scenario('streets')
    await new IndexedSaveRepository().write(3,encodeSave(s))
    useSession().updateSetting('zoom',.62)
    const check=await useSession().load(3);if(!check.ok)throw Error(JSON.stringify(check))
  })
  await page.waitForTimeout(1300)
  await page.locator('.world-canvas canvas').screenshot({path:'test-results/town-street.png'})
  assert.deepEqual(errors,[])
}finally{await browser.close()}
