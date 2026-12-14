import { chromium, expect } from '@playwright/test'
import assert from 'node:assert/strict'

const browser = await chromium.launch({channel:process.platform==='win32'?'chrome':undefined})
const page = await browser.newPage({viewport:{width:1280,height:800}})
const errors = []
page.on('pageerror',e=>errors.push(e.message))
page.on('console',e=>{ if(e.type()==='error'||e.text().includes('[intlify]')) errors.push(e.text()) })
try {
  await page.addInitScript(()=>localStorage.setItem('pcl-locale','en-US'))
  await page.goto(process.env.PCL_URL || 'http://127.0.0.1:5173/')
  await page.getByRole('button',{name:'Skip prologue'}).click()
  await page.getByRole('button',{name:'Pause time'}).click()
  const canvas = page.locator('.world-canvas canvas')
  await canvas.waitFor()
  const colors=[], mini=[], world=[]
  const sample = locator => locator.evaluate(c => {
    const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data
    const rgb=[0,0,0]
    for(let i=0;i<pixels.length;i+=4) for(let j=0;j<3;j++) rgb[j]+=pixels[i+j]
    return rgb.map(v=>Math.round(v/(pixels.length/4)))
  })
  await page.evaluate(async()=>{
    const session=(await import('/src/stores/session.ts')).useSession()
    if(!(await session.enterTest(true)).ok) throw Error('test copy failed')
  })
  for(const [day,label] of [[1,'SPRING'],[29,'SUMMER'],[57,'AUTUMN'],[85,'WINTER'],[113,'SPRING']]){
    await page.evaluate(async day=>{
      const game=(await import('/src/stores/session.ts')).useSession()
      const {DeveloperTools}=await import('/src/game/systems/developer.ts')
      const tool=new DeveloperTools(game.valley)
      if(!tool.calendar(day,720,'Clear').ok)throw Error('calendar')
      game.refresh()
    },day)
    await expect(page.locator('.map-time')).toContainText((day===113?'Year 2':'Year 1')+' · '+label+' · Day 1')
    await page.waitForTimeout(350)
    const png=await canvas.screenshot({path:'test-results/season-'+day+'.png'})
    const mean=await page.evaluate(async data=>{
      const img=new Image()
      img.src='data:image/png;base64,'+data
      await img.decode()
      const c=document.createElement('canvas').getContext('2d')
      c.drawImage(img,0,0,200,120)
      const pixels=c.getImageData(0,0,200,120).data
      return [0,1,2].map(i=>Math.round(pixels.reduce((acc,value,j)=>acc+(j%4===i?value:0),0)/24000))
    },png.toString('base64'))
    colors.push(mean)
    mini.push(await sample(page.locator('.minimap-canvas')))
    await page.keyboard.press('m')
    const chart=page.locator('.world-chart canvas')
    await expect(chart).toBeVisible()
    world.push(await sample(chart))
    await page.keyboard.press('Escape')
    await expect(chart).toHaveCount(0)
    console.log(day,label,mean,mini.at(-1),world.at(-1))
  }
  for(const samples of [mini,world]){
    assert(samples[0][1]>samples[1][1])
    assert(samples[2][0]>samples[1][0])
    assert(samples[3][2]>samples[0][2])
    assert(samples[4].every((v,i)=>Math.abs(v-samples[0][i])<5))
  }
  for(const day of [85,113]){
    await page.evaluate(async day=>{
      const game=(await import('/src/stores/session.ts')).useSession()
      const {DeveloperTools}=await import('/src/game/systems/developer.ts')
      if(!new DeveloperTools(game.valley).calendar(day,720,'Rain').ok)throw Error('precipitation')
      game.refresh()
    },day)
    await expect(page.locator('.map-time').getByRole('img',{name:day===85?'Snow':'Rain'})).toBeVisible()
    await page.waitForTimeout(400)
    await page.screenshot({path:'test-results/weather-'+day+'.png'})
  }
  assert(colors[0][1]>colors[1][1])
  assert(colors[2][0]>colors[1][0])
  assert(colors[3][2]>colors[0][2])
  assert(colors[4].every((v,i)=>Math.abs(v-colors[0][i])<5))
  assert.deepEqual(errors,[])
} finally {
  if(errors.length)console.error(errors.slice(0,4))
  await browser.close()
}
