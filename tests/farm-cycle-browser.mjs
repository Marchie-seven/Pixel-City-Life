import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium, expect } from '@playwright/test'

const browser = await chromium.launch({ channel: process.env.PCL_BROWSER ?? (process.platform === 'win32' ? 'chrome' : undefined), headless: true, args: ['--no-proxy-server'] })
const previousUrl = 'http://127.0.0.1:5186/'
const previous = process.env.PCL_033_PREVIEW ? spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview',
  '--host', '127.0.0.1', '--port', '5186', '--strictPort', '--outDir', process.env.PCL_033_PREVIEW], { stdio: 'ignore' }) : undefined
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const problems = []
page.on('pageerror', error => problems.push(error.message))
page.on('console', entry => { if (entry.type() === 'warning' && entry.text().includes('intlify')) problems.push(entry.text()) })
await page.addInitScript(() => { if (!localStorage.getItem('pcl-locale')) localStorage.setItem('pcl-locale', 'en-US') })
const dialog = page.getByRole('dialog')
const button = (name, scope = page) => scope.getByRole('button', { name, exact: true })
const close = () => button('Close', dialog).click()
const record = (slot, view = page) => view.evaluate(slot => new Promise((resolve, reject) => {
  const open = indexedDB.open('pixel-city-life', 1)
  open.onerror = () => reject(open.error)
  open.onsuccess = () => {
    const db = open.result, tx = db.transaction('slots')
    const row = tx.objectStore('slots').get(slot)
    row.onerror = () => reject(row.error)
    tx.oncomplete = () => { db.close(); resolve(row.result) }
  }
}), slot)
const stock = { wood: 64, stone: 36, food: 28, 'wheat-seed': 30, 'turnip-seed': 24, 'bean-seed': 6 }
async function residents() {
  await button('Town Hall').click()
  await button('Residents & jobs', dialog).click()
}
try {
  await mkdir('test-results', { recursive: true })
  await page.goto(process.env.PCL_URL ?? 'http://127.0.0.1:5173/')
  await expect(page.locator('.version')).toHaveText('v0.5.0-alpha.1')
  await button('Skip prologue').click()
  await button('Pause time').click()
  await expect.poll(async () => (await record(1))?.state.speed).toBe(0)
  assert.deepEqual((await record(1)).state.bag, stock)
  assert.equal((await record(1)).state.gold, 5000)

  await button('Saves').click()
  await dialog.locator('.slot-row').nth(1).click()
  await dialog.getByLabel('Settlement name').fill('Seedling Valley')
  await dialog.locator('.new-game select').selectOption('valley')
  await button('New game', dialog).click()
  await button('Skip prologue').click()
  await button('Pause time').click()
  await expect.poll(async () => (await record(2))?.state.speed).toBe(0)
  assert.deepEqual((await record(2)).state.bag, stock)

  if (previous) {
    for (let attempt = 0; attempt < 24; attempt++) {
      try { if ((await fetch(previousUrl)).ok) break } catch { await delay(250) }
    }
    const oldPage = await browser.newPage()
    await oldPage.addInitScript(() => localStorage.setItem('pcl-locale', 'en-US'))
    await oldPage.goto(previousUrl)
    await expect(oldPage.locator('.version')).toHaveText('v0.3.3')
    await button('Skip prologue', oldPage).click()
    await button('Pause time', oldPage).click()
    await expect.poll(async () => (await record(1, oldPage))?.state.speed).toBe(0)
    const old = await record(1, oldPage)
    assert.equal(old.state.bag['wheat-seed'], undefined)
    await oldPage.close()
    await button('Saves').click()
    await dialog.locator('.slot-row').nth(2).click()
    await dialog.locator('input[type=file]').setInputFiles({ name: 'original-v033.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(old)) })
    await expect(dialog).toHaveCount(0)
    await page.reload()
    await expect(page.locator('.clock-state')).toContainText('Time paused')
    assert.deepEqual((await record(3)).state.bag, old.state.bag)
    console.log('PASS · authentic v0.3.3 Chrome save retains its exact inventory')
  }

  const fixture = await page.evaluate(async archive => {
    const { Valley } = await import('/src/game/engine.ts')
    const { decodeSave } = await import('/src/services/saves.ts')
    const { entrance } = await import('/src/game/footprint.ts')
    const { editZone } = await import('/src/game/systems/zones.ts')
    const { landCells } = await import('/src/game/systems/landClearing.ts')
    const { getTile, isBlocked, canStand } = await import('/src/game/world.ts')
    const { state } = archive
    const valley = new Valley(decodeSave(archive).state)
    const world = valley.world
    state.bag = { wood: 5, stone: 2, food: 15 }
    state.gold = 831
    state.tutorial.status = 'skipped'
    state.minute = 510
    state.speed = 0
    state.plots = {}
    state.zones = []
    const shop = state.buildings.find(b => b.uid === 'supply')
    const door = entrance(shop, state.content.buildings.find(b => b.id === shop.kind))
    const stand = [{ x: door.x - .5, y: shop.y + 2.5 }, { x: door.x + .5, y: shop.y + 2.5 }]
      .find(point => canStand(world, state, point.x, point.y))
    if (!stand) throw Error('No reachable market entrance')
    const legal = (p) => ['grass', 'soil', 'forest'].includes(getTile(world, p.x, p.y)) && !isBlocked(world, state, p.x, p.y)
    const field = landCells(shop.x - 8, shop.y + 5, 16, 9).find(p => legal(p) && legal({ x: p.x + 1, y: p.y }))
    if (!field) throw Error('No tillable pair')
    editZone(state, 'agriculture', { ...field, width: 2, height: 1 })
    Object.assign(state.player, stand)
    Object.assign(state.residents.nora, { ...stand, x: stand.x - 1.5 })
    Object.assign(state.residents.mira, { x: field.x + .5, y: field.y + .5, profession: 'farmer', workplace: 'cooperative', fatigue: 0 })
    delete state.residents.mira.labor
    const mature = landCells(shop.x - 2, shop.y + 2, 7, 4).find(p => legal(p) && Math.hypot(p.x + .5 - stand.x, p.y + .5 - stand.y) < 2.7)
    if (!mature) throw Error('No starting tile for the manual harvest')
    state.plots[mature.x + ',' + mature.y] = { ...mature, crop: 'turnip', growth: 2, watered: true, planted: 1, cultivated: true }
    return { archive, field, market: { x: shop.x, y: shop.y + 1 }, mature, stand }
  }, await record(2))

  await button('Saves').click()
  await dialog.locator('.slot-row').nth(2).click()
  await dialog.locator('input[type=file]').setInputFiles({ name: 'existing-seedless-slot-v7.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(fixture.archive)) })
  if (previous) await button('Confirm', dialog).click()
  await expect(dialog).toHaveCount(0)
  await expect.poll(async () => (await record(3))?.state.gold).toBe(831)
  await page.reload()
  await expect(page.locator('.clock-state')).toContainText('Time paused')
  assert.deepEqual((await record(3)).state.bag, { wood: 5, stone: 2, food: 15 })

  await button('4 times speed').click()
  await residents()
  await expect(dialog.locator('.resident-detail .work-issue')).toContainText('No seasonal seeds to sow', { timeout: 15000 })
  await dialog.getByLabel('Language').selectOption('zh-CN')
  await expect(dialog.locator('.resident-detail .work-issue')).toContainText('缺少当季种子')
  await page.screenshot({ path: 'test-results/v034-seedless-field-zh.png', animations: 'disabled' })
  await dialog.locator('header select').selectOption('en-US')
  await close()
  await button('Pause time').click()
  await button('Saves').click()
  await button('Save current', dialog).click()
  await close()
  const plots = (await record(3)).state.plots
  for (const x of [fixture.field.x, fixture.field.x + 1]) assert.ok(plots[x + ',' + fixture.field.y] && !plots[x + ',' + fixture.field.y].crop)

  const box = await page.locator('.world-canvas canvas').boundingBox()
  const zoom = Math.min(2.35, Math.max(1.25, box.width / 430))
  const clickTile = ({ x, y }) => page.mouse.click(
    box.x + box.width / 2 + ((x + .5) * 16 - Math.round(fixture.stand.x * 16)) * zoom,
    box.y + box.height / 2 + ((y + .5) * 16 - Math.round(fixture.stand.y * 16)) * zoom)
  await clickTile(fixture.market)
  await expect(dialog).toHaveAttribute('aria-label', 'Valley Market')
  await dialog.getByRole('searchbox').fill('Wheat seed')
  await dialog.getByRole('spinbutton', { name: 'Quantity' }).fill('2')
  await dialog.locator('.market-list article').getByRole('button').click()
  await expect(page.locator('.toast')).toContainText('Bought 2')
  await close()
  await button('4 times speed').click()
  await residents()
  await expect(dialog.locator('.farm-overview')).toContainText('2/2 tiles', { timeout: 20000 })
  await expect(dialog.locator('.resident-detail .work-issue')).toContainText('Waiting for crops to ripen', { timeout: 20000 })
  await close()
  await button('Pause time').click()
  await page.keyboard.press('5')
  await clickTile(fixture.mature)
  await expect(page.locator('.toast')).toContainText('Recovered 1')
  await expect.poll(async () => (await record(3))?.state.bag['turnip-seed']).toBe(1)
  const after = (await record(3)).state
  assert.equal(after.bag.turnip, 3)
  assert.equal(after.bag['wheat-seed'], undefined)
  assert.equal(after.residents.mira.workplace, 'cooperative')
  assert.deepEqual((await record(1)).state.bag, stock)
  assert.deepEqual((await record(2)).state.bag, stock)
  assert.deepEqual(problems, [])
  console.log('PASS · starter supplies in two new slots, old stock retained on reload, seedless tilling, translated standby reason, real seed purchase, resumed sowing and manual seed recovery')
} catch (error) {
  await page.screenshot({ path: 'test-results/v034-farm-failure.png' })
  throw error
} finally { await browser.close(); previous?.kill() }
