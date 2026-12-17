import {chromium,expect} from '@playwright/test'
import assert from 'node:assert/strict'

const browser = await chromium.launch({channel:process.env.PCL_BROWSER ?? (process.platform==='win32'?'chrome':undefined)})
const page=await browser.newPage({viewport:{width:1366,height:768}})
page.setDefaultTimeout(7500)
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
page.on('console',e=>{if(e.type()==='error'||e.text().includes('[intlify]')) errors.push(e.text())})
const btn=(name,area=page)=>area.getByRole('button',{name,exact:true})
const lab=page.locator('.quick-lab')
const click=name=>btn(name,lab).click()
const record=()=>page.evaluate(()=>new Promise(resolve=>{
  const request=indexedDB.open('pixel-city-life',1)
  request.onsuccess=()=>{
    const db=request.result
    const query=db.transaction('slots').objectStore('slots').get(1)
    query.onsuccess=()=>{resolve(query.result);db.close()}
  }
}))
try {
  await page.addInitScript(()=>localStorage.setItem('pcl-locale','en-US'))
  await page.goto(process.env.PCL_URL??'http://127.0.0.1:5173')
  await btn('Skip prologue').click()
  await btn('Pause time').click()
  await page.waitForTimeout(900)
  const before=await record()
  assert(before && !before.test)
  await page.keyboard.press('F8')
  await btn('Copy current game to test save').click()
  await btn('Confirm replacing test save').click()
  await btn('Quick tests').click()
  const preset=lab.locator('select').first()
  await preset.selectOption('fisheries')
  await click('Load scenario')
  await page.keyboard.press('F8')
  await expect(lab).toBeHidden()
  const result=await page.evaluate(async()=>{
    const {valley:v}=(await import('/src/stores/session.ts')).useSession()
    const {MINUTE_MS}=await import('/src/game/systems/clock.ts')
    const s=v.state, pier=s.buildings.find(b=>b.kind==='fish-pier')
    if(!pier?.construction)throw Error('Missing commission')
    v.setSpeed(1)
    let delivered=0
    for(let i=0;i<3600;i++){
      v.tick(5*MINUTE_MS)
      delivered=Math.max(delivered,s.logistics.provenance.fish?.[pier.uid]??0)
      if(delivered && Object.values(s.residents).some(p=>p.profession==='fisher'&&p.activity==='work'&&p.cast))break
    }
    v.setSpeed(0)
    return {day:s.day,completed:!pier.construction,delivered,working:Object.values(s.residents).some(p=>p.profession==='fisher'&&p.activity==='work'&&p.cast)}
  })
  console.log(result)
  assert(result.completed && result.delivered && result.working)
  await btn('Town ledger').click()
  await expect(page.locator('.finance')).toContainText('Daily catch')
  await expect(page.locator('.finance')).toContainText('Fishing pier')
  assert.deepEqual(before,await record())
  assert.deepEqual(errors,[])
}finally{await browser.close()}
