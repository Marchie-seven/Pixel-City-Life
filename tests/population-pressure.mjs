import assert from 'node:assert/strict'
import { chromium, expect } from '@playwright/test'

const browser = await chromium.launch({ channel: process.env.PCL_BROWSER ?? (process.platform === 'win32' ? 'chrome' : undefined), headless: true, args: ['--no-proxy-server'] })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const base = process.env.PCL_URL ?? 'http://127.0.0.1:5173/'
const town = process.env.PCL_TOWN === '1'
const winter = process.env.PCL_WINTER === '1'
const errors = []
page.on('pageerror', error => errors.push(error.message))
await page.addInitScript(() => localStorage.setItem('pcl-locale', 'en-US'))

try {
  await page.goto(base)
  await expect(page.locator('.version')).toHaveText(process.env.PCL_EXPECTED_VERSION ?? 'v0.5.0-alpha.2')
  for (const population of town ? [1000] : [100, 500, 1000]) {
    const result = await page.evaluate(async ({population, winter, town}) => {
      const { Valley } = await import('/src/game/engine.ts')
      const { addResidents } = await import('/src/game/systems/population.ts')
      const { assignCareers } = await import('/src/game/systems/employment.ts')
      const { MINUTE_MS } = await import('/src/game/systems/clock.ts')
      const { decodeSave, encodeSave, IndexedSaveRepository } = await import('/src/services/saves.ts')
      const { getTile } = await import('/src/game/world.ts')
      const metrics = times => {
        const sorted = [...times].sort((a, b) => a - b)
        return [sorted[Math.floor(times.length * .5)], sorted[Math.floor(times.length * .95)], sorted.at(-1)].map(n => +n.toFixed(2))
      }
      const {scenario}=await import('/src/game/systems/scenarios.ts')
      const state=scenario('fisheries')
      const setup=new Valley(state)
      setup.setSpeed(1)
      const pier=state.buildings.find(b=>b.kind==='fish-pier')
      for(let i=0;i<1440&&pier.construction;i++)setup.tick(5*MINUTE_MS)
      if(pier.construction)throw Error('unfinished pier')
      state.stage = 4
      state.day = winter ? 90 : 6
      if (winter) state.weather = 'Snow'
      state.autoManage = true
      state.minute = 477
      state.clockCarry = 0
      state.tutorial.status = 'skipped'
      state.gold = 50_000
      Object.assign(state.bag, { food: 800, wood: 200, stone: 200, 'wheat-seed': 250 })
      addResidents(state, population - state.population)
      const preview = new Valley(state)
      const jobs = []
      for (let y = 31; y < 106; y += 5) for (let x = 12; x < 112; x += 5) {
        const index = jobs.length
        if (Math.abs(x-pier.x)<5 && Math.abs(y-pier.y)<5 || index >= Math.ceil(population / 10) || Math.abs(x - 60) < 15 && Math.abs(y - 62) < 12 || !Array.from({ length: town ? 25 : 12 }, (_, i) => getTile(preview.world, x + i % (town?5:4), y + Math.floor(i / (town?5:4)))).every(tile => ['grass', 'forest', 'sand'].includes(tile))) continue
        const [role, kind] = index%10===0?['herder',['coop','fold','pigsty','cowshed'][index/10%4]]:[['merchant', 'market'], ['teacher', 'school'], ['farmer', 'farm'], ['artisan', 'workshop']][index % 4]
        const townKind = town && role==='merchant' ? 'town-arcade' : town && role==='teacher' ? 'town-academy' : kind
        const site = { uid: 'stress-' + index, x, y, kind:townKind, level: 3, condition: 100 }
        state.buildings.push(site)
        jobs.push({ site, role })
      }
      // Keep the same authored legacy zones used in the v0.4.0 comparison.
      state.zones.push(
        { id: state.zoneSerial++, kind: 'agriculture', name: '', bounds: [{ x: 12, y: 30, width: 99, height: 75 }] },
        { id: state.zoneSerial++, kind: 'industry', name: '', bounds: [{ x: 12, y: 30, width: 100, height: 77 }] },
        { id: state.zoneSerial++, kind: 'commerce', name: '', bounds: [{ x: 12, y: 30, width: 100, height: 77 }] },
      )
      for(const {site,role} of jobs)if(role==='herder'){
        state.zones.push({id:state.zoneSerial++,kind:'livestock',name:'',bounds:[{x:site.x-1,y:site.y-1,width:5,height:4}]})
      }
      jobs.unshift({role:'fisher',site:pier})
      const people = Object.values(state.residents)
      let assigned = 0
      for (const { site, role } of jobs) {
        const def = state.content.buildings.find(entry => entry.id === site.kind)
        for (let i = 0; i < def.jobs * site.level && assigned < Math.floor(population * .85); i++) {
          const person = people[assigned++]
          Object.assign(person, { profession: role, workplace: site.uid, x: site.x + .5, y: site.y + 2.5, manualJob: assigned % 5 === 0 })
        }
      }
      const start = performance.now()
      const archive = encodeSave(state)
      const restored = decodeSave(archive).state
      const saveMs = +(performance.now() - start).toFixed(2)
      const valley = new Valley(restored), paths = valley.navigation.searches
      const workerCount = Object.keys(valley.actors).length
      const review = performance.now()
      assignCareers(valley)
      const reviewMs = +(performance.now() - review).toFixed(2)
      const employed = Object.values(restored.residents).filter(person => person.profession).length
      const visualArchive = encodeSave(restored)
      const timings = []
      for (let i = 0; i < 195; i++) {
        const before = performance.now()
        valley.tick(MINUTE_MS)
        timings.push(performance.now() - before)
      }
      const worked = Object.values(restored.residents).filter(p => (p.workExperience ?? 0) > 0).length
      visualArchive.state.speed = 4
      // Reload may save the outgoing scene on visibilitychange. Stage the
      // next fixture in a different slot, isolated from that write.
      const {useSession}=await import('/src/stores/session.ts')
      const next=useSession().slot===1?2:1
      await new IndexedSaveRepository().write(next, visualArchive)
      localStorage.setItem('pcl-slot',String(next))
      return { population, townBuildings:state.buildings.filter(b=>b.kind.startsWith('town-')).length, animals:restored.ecology.animals.length,pens:Object.keys(restored.ecology.pens).length,workerCount, assigned, employed, worked, reviewMs, buildings: state.buildings.length, pathSearches: valley.navigation.searches - paths,
        logicMs: metrics(timings), saveMs, bytes: new TextEncoder().encode(JSON.stringify(archive)).length }
    }, {population,winter,town})
    assert.equal(result.workerCount, population)
    assert(result.assigned >= Math.floor(population * .84), JSON.stringify(result))
    assert(result.employed >= result.assigned, JSON.stringify(result))
    assert(result.worked > 0, JSON.stringify(result))
    await page.reload()
    await expect(page.locator('.world-canvas canvas')).toBeVisible()
    assert.equal(await page.evaluate(async()=>{
      const {useSession}=await import('/src/stores/session.ts')
      return Object.keys(useSession().valley.actors).length
    }), population, 'wrong live roster after reload')
    const sample=async(mode)=>page.evaluate(async mode=>{
      const {useSession}=await import('/src/stores/session.ts')
      const session=useSession(),v=session.valley
      v.setSpeed(1)
      session.refresh()
      const count=()=>Object.values(v.actors).filter(a=>a.walking).length
      const working=()=>Object.values(v.state.residents).filter(p=>p.activity==='work').length
      const initial=[v.state.minute,count(),working()]
      // ValleyScene advances the live simulation once per rendered update.
      // Browser animation callbacks alone can overstate the game's frame rate.
      const tick=v.tick
      const times=[]
      const start=performance.now()
      let prior=start
      v.tick=function(delta){
        const now=performance.now()
        times.push(now-prior)
        prior=now
        return tick.call(this,delta)
      }
      try {
        await new Promise(resolve=>setTimeout(resolve,2500))
        const fps=times.length*1000/(performance.now()-start)
        if(!times.length)throw Error('Scene did not advance')
        times.sort((a,b)=>a-b)
        return {mode,initial,end:[v.state.minute,count(),working()],fps:+fps.toFixed(1),
          ms:[times[Math.floor(times.length*.5)],times[Math.floor(times.length*.95)],times.at(-1)].map(n=>+n.toFixed(2))}
      } finally { v.tick=tick }
    },mode)
    const frameMs=[]
    if(population===1000)frameMs.push(await sample('idle'))
    await page.evaluate(async()=>{
      window.valleyUnderTest=(await import('/src/stores/session.ts')).useSession().valley
      window.valleyUnderTest.setSpeed(4)
    })
    await page.waitForFunction(()=>window.valleyUnderTest.state.minute>=510)
    frameMs.push(await sample('commute'))
    await page.evaluate(()=>window.valleyUnderTest.setSpeed(4))
    await page.waitForFunction(()=>window.valleyUnderTest.state.minute>=620,undefined,{timeout:60000})
    frameMs.push(await sample('work'))
    await page.getByRole('button', { name: 'Town Hall', exact: true }).click()
    await page.getByRole('button', { name: 'Residents & jobs', exact: true }).click()
    await expect(page.locator('.resident-choice')).toHaveCount(30)
    await expect(page.getByRole('button', { name: 'Next page', exact: true })).toBeEnabled()
    if (population === 1000) {
      await page.getByRole('button', { name: 'Next page', exact: true }).click()
      await expect(page.getByText('Page 2 of 34')).toBeVisible()
      await page.screenshot({ path: 'test-results/v042-roster-1000.png', animations: 'disabled' })
    }
    console.log(JSON.stringify({ ...result, frameMs }))
  }
  assert.deepEqual(errors, [])
} finally { await browser.close() }
