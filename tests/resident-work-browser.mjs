import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'

const browser = await chromium.launch({ channel: process.env.PCL_BROWSER ?? (process.platform === 'win32' ? 'chrome' : undefined), headless: true, args: ['--no-proxy-server'] })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const problems = []
page.on('pageerror', error => problems.push(error.message))
page.on('console', message => { if (message.type() === 'warning' && message.text().includes('intlify')) problems.push(message.text()) })
await page.addInitScript(() => localStorage.setItem('pcl-locale', 'en-US'))
page.setDefaultTimeout(10000)
const dialog = page.getByRole('dialog')
const button = (name, target = page) => target.getByRole('button', { name, exact: true })
const current = (test = false) => page.evaluate(test => new Promise((resolve, reject) => {
  const open = indexedDB.open(test ? 'pixel-city-life-test' : 'pixel-city-life', 1)
  open.onerror = () => reject(open.error)
  open.onsuccess = () => {
    const db = open.result, tx = db.transaction('slots')
    const row = tx.objectStore('slots').get(test ? 1 : Number(localStorage.getItem('pcl-slot') ?? 1))
    row.onerror = () => reject(row.error)
    tx.oncomplete = () => { db.close(); resolve(row.result) }
  }
}), test)
const pause = () => button('Pause time').click()
const close = () => button('Close', dialog).click()
const key = p => p.x + ',' + p.y
const farmCrew = ['mira', 'nora', 'oren']
const planted = (data, cells) => cells.filter(cell => data?.state.plots[key(cell)]?.cultivated).length

try {
  await mkdir('test-results', { recursive: true })
  await page.goto(process.env.PCL_URL ?? 'http://127.0.0.1:5173/')
  await expect(page.locator('.version')).toHaveText('v0.4.5-alpha.3')
  await button('Skip prologue').click()
  await pause()
  await expect.poll(async () => (await current()).state.speed).toBe(0)
  const original = await current()
  const setup = await page.evaluate(async ({ archive, farmCrew }) => {
      const { Valley } = await import('/src/game/engine.ts')
      const { getTile, treeProp, propAt, constructionObstacle, isBlocked } = await import('/src/game/world.ts')
      const { editZone } = await import('/src/game/systems/zones.ts')
      const { landCells } = await import('/src/game/systems/landClearing.ts')
      archive.version = 5
      delete archive.state.clearedVegetation
      const state = archive.state
      state.worldVersion = 3
      state.tutorial.status = 'skipped'
      state.minute = 560
      state.zones = []
      state.zoneSerial = 1
      const valley = new Valley(state)
      const world = valley.world
      const isTree = p => {
        const prop = propAt(world, state, p.x, p.y)
        return prop && treeProp(prop.kind)
      }
      const sites = landCells(26, 25, 70, 76)
      const forest = sites.map(p => landCells(p.x, p.y, 8, 1)).find(row => row.every(({ x, y }) => getTile(world, x, y) === 'forest' && !isBlocked(world, state, x, y)) && row.filter(isTree).length >= 5)
      const canTill = ({ x, y }) => ['grass', 'soil', 'forest'].includes(getTile(world, x, y)) && !isBlocked(world, state, x, y) && !state.plots[x + ',' + y]
        && !constructionObstacle(propAt(world, state, x, y)?.kind)
      const origin = sites.filter(p => p.x > 46 && p.x < 68 && p.y > 56 && p.y < 72).find(p => {
        const row = landCells(p.x, p.y, 4, 2), extended = landCells(p.x + 4, p.y, 2, 2)
        return row.every(canTill) && extended.every(canTill) && row.every(tile => valley.navigation.canReach({ x: 63.5, y: 63.5 }, tile))
      })
      if (!forest || !origin) throw new Error('Could not find real wooded and tillable sites')
      const first = landCells(origin.x, origin.y, 4, 2), other = landCells(origin.x + 4, origin.y, 2, 2)
      const zone = editZone(state, 'agriculture', { ...origin, width: 4, height: 2 })
      state.player = { ...state.player, x: forest[0].x + .5, y: forest[0].y + .5 }
      state.bag['turnip-seed'] = 60
      for (const [i, id] of farmCrew.entries()) {
        Object.assign(state.residents[id], { x: first[i].x + .5, y: first[i].y + .5, profession: 'farmer', workplace: 'cooperative', lastWork: 0, fatigue: 0, hunger: 0 })
      }
      return { archive, forest, first, other, zone }
  }, { archive: original, farmCrew })
  await button('Saves').click()
  await page.locator('.slot-row').nth(1).click()
  await dialog.locator('input[type=file]').setInputFiles({ name: 'forest-and-farm-v031.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(setup.archive)) })
  await expect(dialog).toHaveCount(0)
  await expect.poll(async () => (await current())?.state.worldVersion).toBe(3)
  await expect(page.locator('.opening-frame')).toHaveCount(0)
  const horizontalPosition = async () => Number((await page.locator('.map-coords').innerText()).split(',')[0])
  await expect.poll(horizontalPosition).toBe(setup.forest[0].x)
  await page.keyboard.down('d')
  try {
    await expect.poll(horizontalPosition).toBeGreaterThanOrEqual(setup.forest[5].x)
  } finally { await page.keyboard.up('d') }
  await page.screenshot({ path: 'test-results/v032-forest-crossing.png' })

  await button('4 times speed').click()
  await button('Town Hall').click()
  await button('Residents & jobs', dialog).click()
  await expect(dialog.locator('.farm-overview')).toContainText('Farmers assigned 3')
  await expect.poll(async () => planted(await current(), setup.first), { timeout: 30000 }).toBeGreaterThanOrEqual(2)
  await close()
  await pause()
  await expect.poll(async () => (await current()).state.speed).toBe(0)
  const normal = await current()
  assert.ok(normal.state.tutorial.status === 'skipped')
  console.log('PASS · old G3 map restored, keyboard crosses five wooded tiles, three ordinary farmers cultivate the remote district')

  await page.keyboard.press('F8')
  await button('Copy current game to test save', dialog).click()
  await button('Confirm replacing test save', dialog).click()
  await expect(page.locator('.test-banner')).toBeVisible()
  await dialog.getByRole('checkbox', { name: 'Unlimited seeds' }).check()
  await button('Technology & buildings', dialog.getByRole('navigation')).click()
  await dialog.getByRole('checkbox', { name: 'Ripen crops instantly' }).check()
  await button('Time & weather', dialog.getByRole('navigation')).click()
  await button('100×', dialog).click()
  await expect.poll(async () => planted(await current(true), setup.first), { timeout: 45000 }).toBe(8)
  await expect.poll(async () => (await current(true))?.state.residents.mira.produced?.turnip ?? 0, { timeout: 20000 }).toBeGreaterThan(0)
  await close()
  await pause()
  await button('Town Hall').click()
  await button('District Planning', dialog).click()
  await dialog.getByLabel('Select district').selectOption(String(setup.zone.id))
  const chartCanvas = dialog.getByRole('img', { name: 'District planning map' })
  await chartCanvas.scrollIntoViewIfNeeded()
  const chart = await chartCanvas.boundingBox()
  const screen = ({ x, y }) => [chart.x + chart.width * (x + .5) / 128, chart.y + chart.height * (y + .5) / 128]
  await page.mouse.move(...screen(setup.other[0]))
  await page.mouse.down()
  await page.mouse.move(...screen(setup.other.at(-1)), { steps: 6 })
  await page.mouse.up()
  await button('Add selected area', dialog).click()
  await expect.poll(async () => (await current(true)).state.zones[0].bounds.reduce((sum, area) => sum + area.width * area.height, 0)).toBe(12)
  await close()
  await page.keyboard.press('Space')
  await expect(page.locator('.clock-state')).toContainText('100×')
  await expect.poll(async () => planted(await current(true), setup.other), { timeout: 45000 }).toBe(4)
  await expect.poll(async () => {
    const save = await current(true)
    return setup.first.filter(cell => save.state.plots[key(cell)]?.planted > normal.state.day).length
  }, { timeout: 25000 }).toBeGreaterThan(0)
  await button('Town Hall').click()
  await button('Residents & jobs', dialog).click()
  await expect(dialog.locator('.farm-overview')).toContainText('/12 tiles')
  await expect(dialog).toContainText('Sowing uses carried seeds first')
  await page.screenshot({ path: 'test-results/v032-farm-crew.png', animations: 'disabled' })
  assert.deepEqual((await current()).state.zones, normal.state.zones)
  assert.deepEqual((await current()).state.plots, normal.state.plots)
  console.log('PASS · all eight initial tiles cultivated, four added tiles cultivated, harvest and replanting continue, normal save stays isolated')
  assert.deepEqual(problems, [])
} catch (error) {
  const saved = await current(true).catch(() => undefined)
  if (saved) console.error('Farm test checkpoint', { day: saved.state.day, minute: saved.state.minute, speed: saved.state.speed,
    residents: Object.fromEntries(farmCrew.map(id => [id, saved.state.residents[id]?.activity])), zones: saved.state.zones })
  await page.screenshot({ path: 'test-results/v040-resident-work-failure.png' }).catch(() => {})
  throw error
} finally {
  await browser.close()
}
