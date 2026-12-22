// Run against Vite or a static production build in a fresh browser profile.
// Vite's server-side loader generates ordinary save documents outside the
// browser. No test API or developer state is injected into the production app.
import {chromium,expect} from '@playwright/test'
import {createServer} from 'vite'
import assert from 'node:assert/strict'

const url=process.env.PCL_URL??'http://127.0.0.1:5173/'
const production=process.env.PCL_PRODUCTION==='1'
const full=process.env.PCL_CITY_FULL==='1'
async function fixtures(){
  const server=await createServer({configFile:false,server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true}})
  try{
    const load=name=>server.ssrLoadModule('/src/game/systems/'+name+'.ts')
    const {scenario}=await load('scenarios')
    const {leadership}=await load('leadership')
    const {setPolicy}=await load('governance')
    const {prosperity}=await load('prosperity')
    const {promotion}=await load('economy')
    const {removeResidents}=await load('population')
    const {encodeSave,decodeSave}=await server.ssrLoadModule('/src/services/saves.ts')
    const small=scenario('stageGate')
    small.name='北山镇'
    const ready=scenario('stageGate','River-Commission')
    ready.name='松溪渡'
    assert.equal(setPolicy(ready,'paving',prosperity(ready).score).ok,true)
    assert.equal(promotion(ready),3)
    const less=structuredClone(ready)
    less.name='杉林镇'
    removeResidents(less,1,true)
    return [small,less,ready].map((state,i)=>{
      const progress=leadership(state)
      assert.equal(progress.next.population,500)
      assert.equal(state.population,i===1?499:500)
      assert.equal(Object.keys(state.residents).length,state.population)
      assert.equal(progress.eligible,i===2)
      assert.deepEqual(progress.milestones.filter(m=>!m.met).map(m=>m.key),[['stage'],['population'],[]][i])
      return {slot:i+1,...decodeSave(encodeSave(state))}
    })
  }finally{await server.close()}
}
const saves=await fixtures()
const browser=await chromium.launch({
  channel:process.env.PCL_BROWSER??(process.platform==='win32'?'chrome':undefined),
  headless:true,args:['--no-proxy-server']
})
const errors=[]
const p=await browser.newPage({viewport:{width:1440,height:890}})
const button=name=>p.getByRole('button',{name,exact:true})
const panel=p.locator('.leadership-panel')
const film=p.locator('.city-film')
p.setDefaultTimeout(15000)
p.on('pageerror',e=>errors.push(e.message))
p.on('console',m=>{if(m.type()==='error'||m.text().includes('[Vue warn]'))errors.push(m.text())})

const select=slot=>p.evaluate(slot=>localStorage.setItem('pcl-slot',String(slot)),slot)
const record=(slot=3)=>p.evaluate(slot=>new Promise((resolve,reject)=>{
  const req=indexedDB.open('pixel-city-life',1)
  req.onerror=()=>reject(req.error)
  req.onsuccess=()=>{
    const db=req.result
    const read=db.transaction('slots','readonly').objectStore('slots').get(slot)
    read.onerror=()=>reject(read.error)
    read.onsuccess=()=>{
      const {state:s,version}=read.result
      db.close()
      resolve({version,name:s.name,rank:s.rank,pop:s.population,day:s.day,minute:s.minute,points:s.governance.points,
        speed:s.speed,stage:s.stage,appointed:s.governance.appointed,
        appointments:s.notices.filter(n=>n.kind==='appointment'&&n.subject==='city-mayor').length,
        gold:s.gold,homes:s.homes,items:s.bag,quests:s.quests,tracked:s.trackedQuest,unlocked:s.research.unlocked,
        policies:s.governance.active,buildings:s.buildings.length,plots:s.plots})
    }
  }
}),slot)
async function previewFrame(slot){
  await select(slot)
  await p.goto(url+'city.html')
  await expect(film.locator('header small')).toHaveText(saves[slot-1].state.name)
  await expect(p.locator('.film-start')).toBeEnabled()
  // Compare the uncaptioned town canvas, not just its name.
  return p.locator('.city-2d').evaluate(c=>c.toDataURL())
}
try{
  await p.goto(url+'city.html')
  await expect(p.locator('.film-start')).toBeEnabled()
  await p.evaluate(async slots=>{
    localStorage.setItem('pcl-locale','zh-CN')
    await new Promise((resolve,reject)=>{
      const req=indexedDB.open('pixel-city-life',1)
      req.onerror=()=>reject(req.error)
      req.onsuccess=()=>{
        const db=req.result
        const t=db.transaction('slots','readwrite')
        for(const item of slots)t.objectStore('slots').add(item)
        t.oncomplete=()=>{db.close();resolve()}
        t.onabort=()=>reject(t.error)
      }
    })
  },saves)
  const before=await record(),alt=await record(1)
  assert.equal(before.rank,2)
  assert.equal(before.appointments,0)
  const oldFrame=await previewFrame(1)
  const current=await previewFrame(3)
  assert.ok(current!==oldFrame,'Different saves must show different maps')
  assert.ok(await previewFrame(3)===current,'Same slot must reproduce the same map')
  assert.deepEqual(await record(),before)
  for(const slot of [1,2]){
    await select(slot)
    await p.goto(url)
    await button('镇长').click()
    await expect(panel.getByRole('button',{name:'接受任命'})).toBeDisabled()
    await expect(film).toHaveCount(0)
  }
  await select(3)
  await p.goto(url)
  await button('镇长').click()
  await button('前往市政厅').click()
  await expect(film.locator('.city-3d canvas')).toHaveCount(1)
  await expect(film.locator('progress')).toBeVisible()
  await expect.poll(()=>film.locator('progress').evaluate(el=>el.value)).toBeGreaterThan(.18)
  await p.keyboard.press('Space')
  const stopped=await film.locator('progress').evaluate(el=>el.value)
  await p.waitForTimeout(315)
  assert.equal(await film.locator('progress').evaluate(el=>el.value),stopped)
  assert.deepEqual(await record(),before)
  await p.keyboard.press('Space')
  if(full){
    await expect(film.locator('.film-caption')).toContainText('松溪渡',{timeout:10500})
    await expect(film).toHaveCount(0,{timeout:101000})
  }else await film.locator('.film-skip').click()
  await expect(film).toHaveCount(0)
  await expect(panel).toBeVisible()
  await expect(button('接受任命')).toBeEnabled()
  assert.deepEqual(await record(),before)
  await button('接受任命').click()
  await expect(button('市长')).toBeVisible()
  await expect(film).toHaveCount(0)
  await expect.poll(async()=>(await record()).rank).toBe(3)
  const after=await record()
  assert.deepEqual(after,{...before,rank:3,points:before.points+4,appointed:true,appointments:1})
  await p.reload()
  await expect(button('市长')).toBeVisible()
  await button('市长').click()
  await expect(panel).toBeVisible()
  await expect(button('前往市政厅')).toHaveCount(0)
  await expect(film).toHaveCount(0)
  await p.keyboard.press('Escape')
  await expect(panel).toHaveCount(0)
  await p.keyboard.press('F8')
  const preview=button('预览市长晋升 · 从小镇迈向城市')
  if(production){
    await expect(preview).toHaveCount(0)
    await expect(p.locator('.developer-panel')).toHaveCount(0)
  }else for(let pass=0;pass<2;pass++){
    await preview.click()
    await expect(film.locator('header small')).toHaveText('松溪渡')
    await film.locator('nav button').nth(pass?5:3).click()
    await expect.poll(()=>film.locator('.film-position').inputValue().then(Number)).toBeGreaterThan(pass?78:37)
    await p.keyboard.press('Escape')
    await expect(film).toHaveCount(0)
    await expect(preview).toBeVisible()
    await expect(p.locator('canvas.city-2d')).toHaveCount(0)
  }
  assert.deepEqual(await record(),after)
  assert.deepEqual(await record(1),alt)
  assert.deepEqual(errors,[])
  console.log('OK: saved town images, 499/500 + stage gates, '+(full?'full film':'skip')+', explicit appointment, main quests, save/reload, '+(production?'production isolation':'two developer replays'))
} catch(err){
  console.error(errors.slice(0,4),await p.locator('body').innerText().then(s=>s.slice(-340)))
  throw err
}finally{await browser.close()}
