import { chromium, expect } from '@playwright/test'
import assert from 'node:assert/strict'
const browser = await chromium.launch({channel: process.platform === 'win32' ? 'chrome' : undefined})
const page = await browser.newPage({viewport: {width: 1440, height: 900}})
const errors = []
page.on('pageerror', e => errors.push(e.message))
page.on('console', e => { if (e.type() === 'error' || e.text().includes('[intlify]')) errors.push(e.text()) })
await page.addInitScript(() => localStorage.setItem('pcl-locale','en-US'))
try {
  await page.goto(process.env.PCL_URL || 'http://127.0.0.1:5173/')
  await page.getByRole('button', {name:'Skip prologue'}).click()
  await page.getByRole('button', {name:'Pause time'}).click()
  const prepare = async () => {
    await page.locator('.world-canvas canvas').waitFor()
    await page.evaluate(async () => {
      window.session = (await import('/src/stores/session.ts')).useSession()
      const { MINUTE_MS } = await import('/src/game/systems/clock.ts')
      window.run = n => {
        session.valley.setSpeed(1)
        for (let i=0;i<n;i++) session.valley.tick(MINUTE_MS)
        session.valley.setSpeed(0)
        session.refresh()
      }
    })
  }
  await prepare()
  const setup = await page.evaluate(async () => {
    const { editZone } = await import('/src/game/systems/zones.ts')
    const { listingPrice } = await import('/src/game/systems/residentEconomy.ts')
    const { state:s, valley:v } = session
    const lot = editZone(s,'housing',{x:57,y:59,width:2,height:2})
    if (!lot) throw Error('district')
    const listing = s.buildings.find(b=>b.uid===s.homes.iris)
    listing.forSale = true
    s.autoManage = true
    // Seed only the test household budgets. Jobs, day changes and builders use game logic.
    s.residents.iris.account.savings = listingPrice(s,listing)+100
    run(961)
    const buyer = listing.owner
    s.residents.nora.account.savings = 1000
    run(1440+560)
    const order = s.buildings.find(b=>b.owner==='nora')
    if (!order?.construction) throw Error('missing private order '+JSON.stringify(s.buildings.filter(b=>b.owner)))
    if (!(await session.save()).ok) throw Error('save')
    return {buyer,uid:order.uid,progress:order.construction.progress,savings:s.residents.nora.account.savings}
  })
  console.log(setup)
  assert.equal(setup.buyer,'iris')
  assert(setup.progress>0 && setup.savings<1000)
  const button=name=>page.getByRole('button',{name,exact:true})
  await button('Town ledger').click()
  await expect(page.locator('.finance')).toContainText('Operating funds')
  await page.locator('.finance summary').first().click()
  await expect(page.locator('.finance')).toContainText('Affordable openings')
  await page.getByRole('dialog').getByRole('button',{name:'Close',exact:true}).click()
  await button('Town Hall').click()
  await button('Economy & finance').click()
  await expect(page.locator('.finance:visible')).toHaveCount(1)
  await expect(page.locator('.finance:visible')).toContainText('Operating funds')
  await button('Back to Town Hall').click()
  await button('Employment statistics').click()
  await expect(page.locator('.employment-panel')).toContainText('Outstanding wages')
  await expect(page.locator('.employment-panel')).toContainText('Total savings')
  await expect(page.locator('.employment-panel')).toContainText('Private works')
  await page.getByRole('dialog').getByRole('button',{name:'Residents & jobs',exact:true}).click()
  const book=page.locator('details').filter({hasText:'Transactions'}).last()
  await book.locator('summary').click()
  await expect(book).toContainText('Outstanding wages')
  await page.getByRole('dialog').getByRole('button',{name:'Close',exact:true}).click()
  await page.keyboard.press('b')
  await page.locator('details.worksite-card summary').click()
  await page.locator('details.worksite-card button').first().click()
  await expect(page.locator('.manage-panel progress')).toBeVisible()
  await page.screenshot({path:'test-results/v043-private.png'})
  await page.reload()
  await prepare()
  const result = await page.evaluate(async setup => {
    const {state:s,valley:v}=session
    const home=s.buildings.find(b=>b.uid===setup.uid)
    if(home.construction.progress!==setup.progress)throw Error('progress')
    run(630)
    const {pathSegment,quotePlan,applyPlan}=await import('/src/game/systems/planning.ts')
    const {getTile,roadType}=await import('/src/game/world.ts')
    let path
    for(let y=44;y<86&&!path;y++)for(let x=20;x<110&&!path;x++){
      if(getTile(v.world,x,y)!=='water'||getTile(v.world,x-1,y)==='water')continue
      let end=x
      while(end<127&&getTile(v.world,end,y)==='water')end++
      if(end-x>7)continue
      const p=pathSegment({x:x-1,y},{x:end,y})
      if(quotePlan(v,'road',p).outcome.ok&&v.navigation.canReach(s.residents.finn,p[0]))path=p
    }
    if(!path)throw Error('no crossing')
    const plan=applyPlan(v,'road',path)
    const deck=s.buildings.find(b=>b.bridge)
    if(!plan.ok||!deck?.construction||roadType(v.world,s,deck.x,deck.y))throw Error('bridge plan')
    if(!(await session.save()).ok)throw Error('bridge save')
    return {uid:deck.uid,path,home:s.homes.nora,owner:home.owner}
  },setup)
  console.log(result)
  assert.equal(result.home,setup.uid)
  await page.reload()
  await prepare()
  const crossing = await page.evaluate(async ({uid,path})=>{
    const {state:s,valley:v}=session
    const deck=s.buildings.find(b=>b.uid===uid)
    const {isBlocked}=await import('/src/game/world.ts')
    for(let i=0;i<6 && deck.construction;i++)run(1440)
    if(deck.construction)throw Error(JSON.stringify({deck,worker:s.residents.finn,bag:s.bag}))
    const route=v.navigation.route(path[0],path.at(-1))
    if(!v.manage(uid,'remove').ok)throw Error('demolition')
    return {route:route.length,blocked:isBlocked(v.world,s,deck.x,deck.y)}
  },result)
  console.log(crossing)
  assert.equal(crossing.route,result.path.length)
  assert(crossing.blocked)
  if (process.env.PCL_LEGACY_SAVE) {
    const archive = JSON.parse(await (await import('node:fs/promises')).readFile(process.env.PCL_LEGACY_SAVE,'utf8'))
    const summary = await page.evaluate(async archive => {
      const {decodeSave,encodeSave} = await import('/src/services/saves.ts')
      const {Valley}=await import('/src/game/engine.ts')
      const v = new Valley(decodeSave(archive).state)
      const state=decodeSave(encodeSave(v.state)).state
      return [state.residents.mira.account.savings,state.buildings.length,state.buildings.at(-1).construction?.progress,state.homes,state.bag,state.seed]
    },archive)
    const s = archive.state
    assert.deepEqual(summary,[s.residents.mira.account.savings,s.buildings.length,s.buildings.at(-1).construction?.progress,s.homes,s.bag,s.seed])
    console.log('legacy roundtrip OK')
  }
  // Run a control settlement without injecting money, materials, jobs or labor.
  const natural = await page.evaluate(async () => {
    const { Valley, createState } = await import('/src/game/engine.ts')
    const { GENERATOR_VERSION } = await import('/src/game/generation.ts')
    const { editZone } = await import('/src/game/systems/zones.ts')
    const { MINUTE_MS } = await import('/src/game/systems/clock.ts')
    const v = new Valley(createState(undefined, undefined, undefined, GENERATOR_VERSION)), s = v.state
    s.autoManage = true
    editZone(s,'housing',{x:57,y:59,width:2,height:2})
    let start
    for (let day=0;day<120;day++) {
      for(let i=0;i<144;i++) v.tick(MINUTE_MS*10)
      const site=s.buildings.find(b=>b.owner)
      if(site && !start) start=s.day
      if(site && !site.construction) return {
        start, completed:s.day, owner:site.owner, movedIn:s.homes[site.owner]===site.uid,
        earned:s.residents[site.owner].account.lifetimeWages, left:s.residents[site.owner].account.savings
      }
    }
  })
  assert(natural?.movedIn && natural.earned>natural.left && natural.left>=0)
  console.log('unmodified starting funds',natural)
  assert.deepEqual(errors,[])
}finally{await browser.close()}
