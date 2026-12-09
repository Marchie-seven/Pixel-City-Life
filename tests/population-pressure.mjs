import assert from 'node:assert/strict'
import { chromium, expect } from '@playwright/test'

const browser = await chromium.launch({ channel: process.env.PCL_BROWSER ?? (process.platform === 'win32' ? 'chrome' : undefined), headless: true, args: ['--no-proxy-server'] })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const base = process.env.PCL_URL ?? 'http://127.0.0.1:5173/'
const errors = []
page.on('pageerror', error => errors.push(error.message))
await page.addInitScript(() => localStorage.setItem('pcl-locale', 'en-US'))

try {
  await page.goto(base)
  await expect(page.locator('.version')).toHaveText('v0.4.0')
  for (const population of [50, 200, 500, 1000, 2000]) {
    const result = await page.evaluate(async population => {
      const { createState, Valley } = await import('/src/game/engine.ts')
      const { addResidents } = await import('/src/game/systems/population.ts')
      const { MINUTE_MS } = await import('/src/game/systems/clock.ts')
      const { editZone } = await import('/src/game/systems/zones.ts')
      const { decodeSave, encodeSave, IndexedSaveRepository } = await import('/src/services/saves.ts')
      const { getTile } = await import('/src/game/world.ts')
      const metrics = times => {
        const sorted = [...times].sort((a, b) => a - b)
        return [sorted[Math.floor(times.length * .5)], sorted[Math.floor(times.length * .95)], sorted.at(-1)].map(n => +n.toFixed(2))
      }
      const state = createState()
      state.stage = 4
      state.minute = 477
      state.clockCarry = 0
      state.tutorial.status = 'skipped'
      state.gold = 50_000
      Object.assign(state.bag, { food: 800, wood: 200, stone: 200, 'wheat-seed': 250 })
      addResidents(state, population - state.population)
      const preview = new Valley(state)
      const jobs = []
      for (let y = 40; y < 93; y += 4) for (let x = 21; x < 66; x += 5) {
        const index = jobs.length
        if (index >= Math.ceil(population / 16) || !Array.from({ length: 12 }, (_, i) => getTile(preview.world, x + i % 4, y + Math.floor(i / 4))).every(tile => ['grass', 'forest', 'sand'].includes(tile))) continue
        const [role, kind] = [['merchant', 'market'], ['teacher', 'school'], ['farmer', 'farm'], ['artisan', 'workshop']][index % 4]
        const site = { uid: 'stress-' + index, x, y, kind, level: 2, condition: 100 }
        state.buildings.push(site)
        jobs.push({ site, role })
      }
      editZone(state, 'agriculture', { x: 25, y: 40, width: 40, height: 49 })
      editZone(state, 'industry', { x: 20, y: 38, width: 46, height: 60 })
      editZone(state, 'commerce', { x: 20, y: 38, width: 46, height: 60 })
      const people = Object.values(state.residents)
      let assigned = 0
      for (const { site, role } of jobs) {
        const def = state.content.buildings.find(entry => entry.id === site.kind)
        for (let i = 0; i < def.jobs * site.level && assigned < Math.floor(population * .45); i++) {
          const person = people[assigned++]
          Object.assign(person, { profession: role, workplace: site.uid, x: site.x + .5, y: site.y + 2.5, manualJob: true })
        }
      }
      const start = performance.now()
      const archive = encodeSave(state)
      const restored = decodeSave(archive).state
      const saveMs = +(performance.now() - start).toFixed(2)
      const valley = new Valley(restored), paths = valley.navigation.searches
      const workerCount = Object.keys(valley.actors).length
      const timings = []
      for (let i = 0; i < 195; i++) {
        const before = performance.now()
        valley.tick(MINUTE_MS)
        timings.push(performance.now() - before)
      }
      const worked = Object.values(restored.residents).filter(p => (p.workExperience ?? 0) > 0).length
      archive.state.speed = 4
      await new IndexedSaveRepository().write(1, archive)
      return { population, workerCount, assigned, worked, buildings: state.buildings.length, pathSearches: valley.navigation.searches - paths,
        logicMs: metrics(timings), saveMs, bytes: new TextEncoder().encode(JSON.stringify(archive)).length }
    }, population)
    assert.equal(result.workerCount, population)
    assert(result.worked > 0, JSON.stringify(result))
    await page.reload()
    await expect(page.locator('.world-canvas canvas')).toBeVisible()
    const frameMs = await page.evaluate(() => new Promise(resolve => {
      const times = []
      let prior = performance.now()
      const step = now => {
        if (times.length) times.push(now - prior)
        else times.push(0)
        prior = now
        if (times.length < 110) requestAnimationFrame(step)
        else {
          const sorted = times.slice(10).sort((a, b) => a - b)
          resolve([sorted[50], sorted[95], sorted.at(-1)].map(n => +n.toFixed(2)))
        }
      }
      requestAnimationFrame(step)
    }))
    await page.getByRole('button', { name: 'Town Hall', exact: true }).click()
    await page.getByRole('button', { name: 'Residents & jobs', exact: true }).click()
    await expect(page.locator('.resident-choice')).toHaveCount(30)
    await expect(page.getByRole('button', { name: 'Next page', exact: true })).toBeEnabled()
    if (population === 2000) {
      await page.getByRole('button', { name: 'Next page', exact: true }).click()
      await expect(page.getByText('Page 2 of 67')).toBeVisible()
      await page.screenshot({ path: 'test-results/alpha2-roster-2000.png', animations: 'disabled' })
    }
    console.log(JSON.stringify({ ...result, frameMs }))
  }
  assert.deepEqual(errors, [])
} finally { await browser.close() }
