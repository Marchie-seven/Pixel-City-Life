import { chromium, expect } from '@playwright/test'
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'

const url = process.env.PCL_URL ?? 'http://127.0.0.1:5173/'
const browser = await chromium.launch({ channel: process.env.PCL_BROWSER ?? (process.platform === 'win32' ? 'chrome' : undefined), headless: true, args: ['--no-proxy-server'] })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true })
const problems = []
page.on('pageerror', e => problems.push(e.message))
page.on('console', m => { if (m.type() === 'warning' && m.text().includes('intlify')) problems.push(m.text()) })
page.setDefaultTimeout(7000)
await page.addInitScript(() => { if (!localStorage.getItem('pcl-locale')) localStorage.setItem('pcl-locale', 'en-US') })
const btn = (name, scope = page) => scope.getByRole('button', { name, exact: true })
const dialog = page.getByRole('dialog')
const cinema = page.locator('.opening-frame')
const openCity = () => btn('Town Hall').click()
const close = () => btn('Close', dialog).click()
const saveRecord = () => page.evaluate(() => new Promise((resolve, reject) => {
  const req = indexedDB.open('pixel-city-life', 1)
  req.onerror = () => reject(req.error)
  req.onsuccess = () => {
    const db = req.result
    const tx = db.transaction('slots')
    const slot = tx.objectStore('slots').get(Number(localStorage.getItem('pcl-slot') ?? 1))
    slot.onerror = () => reject(slot.error)
    slot.onsuccess = () => resolve(slot.result)
    tx.oncomplete = () => db.close()
  }
}))
const toast = text => expect(page.locator('.toast')).toContainText(text)
const escape = () => page.keyboard.press('Escape')
async function drag(from, to) {
  const box = await page.locator('.world-canvas canvas').boundingBox()
  const saved = await saveRecord()
  const player = saved.state.player
  const zoom = Math.min(2.35, Math.max(1.25, box.width / 430))
  const screen = ([x, y]) => [box.x + box.width / 2 + ((x + .5) * 16 - Math.round(player.x * 16)) * zoom,
    box.y + box.height / 2 + ((y + .5) * 16 - Math.round(player.y * 16)) * zoom]
  await page.mouse.move(...screen(from))
  await page.mouse.down()
  await page.mouse.move(...screen(to), { steps: 10 })
  await page.mouse.up()
}
async function exportSlot() {
  await btn('Saves').click()
  const download = page.waitForEvent('download')
  await btn('Export current', dialog).click()
  const data = JSON.parse(await readFile(await (await download).path(), 'utf8'))
  await close()
  return data
}
async function upload(archive, index = 1) {
  await btn('Saves').click()
  await page.locator('.slot-row').nth(index).click()
  await dialog.locator('input[type=file]').setInputFiles({ name: 'scenario.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(archive)) })
  const confirm = btn('Confirm', dialog)
  await expect.poll(async () => !(await dialog.count()) || (await confirm.isVisible())).toBe(true)
  if (await confirm.isVisible()) await confirm.click()
  await expect(dialog).toHaveCount(0)
}

try {
  await mkdir('test-results', { recursive: true })
  await page.goto(url)
  await expect(page.locator('.version')).toHaveText('v0.5.0-alpha.2')
  await expect(cinema).toBeVisible()
  const frame = () => cinema.locator('canvas').evaluate(c => c.toDataURL())
  const start = await frame()
  await expect.poll(frame).not.toBe(start)
  await expect(cinema).toContainText('The appointment')
  const clock = await page.locator('.map-time strong').innerText()
  if (process.env.PCL_FAST_CINEMA === '1') await btn('Skip prologue').click()
  else {
    await expect(cinema).toContainText('Over the hills', { timeout: 12000 })
    await page.waitForTimeout(1800)
    await page.screenshot({ path: 'test-results/v030-opening.png' })
    assert.equal(await page.locator('.map-time strong').innerText(), clock)
    await expect(cinema).toContainText('A first look', { timeout: 18000 })
    await expect(cinema).toContainText('The handover', { timeout: 17000 })
    await expect(cinema).toContainText('Chapter One · The New Reeve', { timeout: 9000 })
  }
  await expect(cinema).toHaveCount(0, { timeout: 11000 })
  await expect(page.locator('.tutorial-strip')).toBeVisible()
  await expect(btn('Reeve')).toBeVisible()
  await btn('Pause time').click()
  await expect.poll(async () => (await saveRecord()).state.speed).toBe(0)
  const initial = await saveRecord()
  await page.keyboard.press('b')
  await btn('Till an area', dialog).click()
  await drag([63, 64], [64, 64])
  await expect(page.locator('.plan-toolbar')).toContainText('1 tiles')
  await expect(page.locator('.plan-toolbar')).toContainText('1 tiles skipped')
  await expect(btn('Confirm plan')).toBeEnabled()
  await drag([64, 64], [65, 64])
  await btn('Confirm plan').click()
  await toast('Applied to 2 targets')
  await escape()
  await page.keyboard.press('b')
  await btn('Plant an area', dialog).click()
  await drag([64, 64], [65, 64])
  await btn('Confirm plan').click()
  await toast('Applied to 2 targets')
  await escape()
  await page.keyboard.press('b')
  await dialog.getByRole('button', { name: /^Dirt Path/ }).click()
  await drag([63, 65], [65, 65])
  await expect(btn('Confirm plan')).toBeEnabled()
  await page.screenshot({ path: 'test-results/v030-planning.png' })
  await btn('Confirm plan').click()
  await toast('Applied to')
  await escape()
  const planned = await exportSlot()
  assert.equal(initial.state.player.energy - planned.state.player.energy, 6)
  assert.equal(planned.state.plots['64,64'].crop, 'turnip')
  assert.ok(planned.state.buildings.filter(b => b.kind === 'road').length >= 1)

  await openCity()
  await btn('Residents & jobs', dialog).click()
  await dialog.getByRole('checkbox', { name: 'Select Mira Vale' }).check()
  await dialog.getByRole('checkbox', { name: 'Select Theo Flint' }).check()
  await dialog.getByLabel('Assignment').selectOption('farmer')
  await dialog.getByLabel('Workplace').selectOption('cooperative')
  await btn('Apply assignment', dialog).click()
  await toast('Job assigned')
  await btn('Train selection · 60 gold each', dialog).click()
  await toast('Trained 2 residents')
  await escape()
  await btn('Policy tree', dialog).click()
  const irrigation = dialog.locator('article').filter({ hasText: 'Public irrigation' })
  await btn('Enact', irrigation).click()
  await toast('Policy enacted')
  await btn('Revoke policy', irrigation).click()
  await toast('Revoked the policy')
  await escape()
  await btn('Research tree', dialog).click()
  await expect(dialog.locator('.dependency-layout path').first()).toBeAttached()
  const technology = dialog.locator('.tech-card').filter({ hasText: 'Agriculture' })
  await btn('Queue study', technology).click()
  await expect(dialog.getByRole('progressbar', { name: 'Agriculture' })).toBeVisible()
  await close()

  await page.keyboard.press('b')
  await btn('Batch building management', dialog).click()
  await dialog.locator('.building-bulk-row').filter({ hasText: 'Wood Cottage' }).first().getByRole('checkbox').check()
  await btn('Apply batch', dialog).click()
  await toast('Applied to 1 targets')
  await escape()
  await close()
  await openCity()
  await btn('Industry & prosperity', dialog).click()
  await expect(dialog).toContainText('Regional prosperity')
  await expect(dialog).toContainText('Production accounts')
  await expect(dialog).toContainText('Production chains')
  await expect(dialog).toContainText('Grain Mill')
  await page.screenshot({ path: 'test-results/v030-industry.png' })
  await escape()
  await btn('Regional map & trade', dialog).click()
  await btn('Maltford', dialog).click()
  await expect(dialog.getByRole('button', { name: /Import Wheat/ })).toBeDisabled()
  await close()

  const archive = await exportSlot()
  // A late-game acceptance scenario uses the real UI for promotion and trade.
  archive.version = 7
  archive.state.population = 200
  archive.state.gold = 5000
  archive.state.satisfaction = 90
  archive.state.stage = 2
  archive.state.minute = 560
  archive.state.bag.wheat = 12
  archive.state.buildings.push({ uid: 'acceptance-mill', kind: 'grain-mill', x: 62, y: 58, level: 1, condition: 100 })
  archive.state.zones.push({ id: archive.state.zoneSerial++, kind: 'industry', name: 'Test mill', bounds: [{ x: 62, y: 58, width: 2, height: 2 }] })
  archive.state.research.queue = []; archive.state.research.elapsed = 0
  archive.state.research.unlocked = ['agriculture', 'construction', 'transport', 'commerce']
  archive.state.region.alder = { relation: 5, shipments: 18, day: archive.state.day, received: 0, sent: 0, aid: 0, festival: 0, study: 0 }
  for (const quest of archive.state.content.quests.filter(q => q.type === 'main').slice(0, 3)) archive.state.quests[quest.id] = { status: 'complete', start: {}, day: archive.state.day }
  await upload(archive)
  await expect(cinema).toHaveCount(0)
  await btn('Reeve').click()
  await expect(dialog).toContainText('Connected sites')
  await btn('Accept appointment', dialog).click()
  const film=page.frameLocator('iframe[src*="mayor.html"]')
  await expect(film.locator('#film')).toBeVisible()
  await expect.poll(()=>film.locator('input').evaluate(e=>Number(e.value))).toBeGreaterThan(0.2)
  if(process.env.PCL_FILM_END==='full'){
    await expect(page.locator('iframe[src*="mayor.html"]')).toHaveCount(0,{timeout:210000})
  }else if(process.env.PCL_FILM_END==='1'){
    await film.locator('input').evaluate(e=>{e.value='179.6';e.dispatchEvent(new Event('input'))})
  }else await film.locator('#skip').click()
  await expect(page.locator('iframe[src*="mayor.html"]')).toHaveCount(0)
  await expect.poll(async()=> (await saveRecord()).state.village?.seed).toBe(archive.state.seed)
  await openCity()
  await btn('Regional map & trade', dialog).click()
  await btn('Maltford', dialog).click()
  await dialog.getByRole('button', { name: /Import Wheat/ }).click()
  await toast('Regional order complete')
  await close()
  await page.reload()
  await expect(cinema).toHaveCount(0)
  await expect(btn('Town mayor', page)).toBeVisible()
  await expect(page.locator('iframe[src*="mayor.html"]')).toHaveCount(0)
  await btn('Town mayor').click()
  await expect(btn('Accept appointment',dialog)).toBeDisabled()
  await expect(page.locator('iframe[src*="mayor.html"]')).toHaveCount(0)
  await close()
  // Resume the original mill fixture on its own map for the freight test.
  await upload(archive)
  await openCity()
  await btn('Residents & jobs', dialog).click()
  await dialog.getByLabel('Assignment').selectOption('artisan')
  await dialog.getByLabel('Workplace').selectOption('acceptance-mill')
  await btn('Apply assignment', dialog).click()
  await toast('Job assigned')
  await close()
  await btn('4 times speed').click()
  await openCity()
  await btn('Industry & prosperity', dialog).click()
  await expect(dialog.locator('.industry-rows article').filter({hasText: 'Grain Mill'}).first()).toContainText('by road')
  const flour = dialog.getByRole('row').filter({ has: page.getByRole('cell', { name: 'Flour', exact: true }) })
  await expect.poll(async () => await flour.count() ? Number(await flour.getByRole('cell').nth(1).innerText()) : 0, {timeout: 39000, intervals: [350]}).toBeGreaterThan(0)
  await page.screenshot({ path: 'test-results/v030-production.png' })
  console.log('PASS · staffed mill receives a road shipment, processes wheat and delivers flour to stock in the browser')
  await close()
  await btn('Pause time').click()

  await btn('Saves').click()
  await page.locator('.slot-row').nth(2).click()
  await btn('New game', dialog).click()
  await expect(cinema).toBeVisible()
  await btn('Skip prologue').click()
  await expect(cinema).toHaveCount(0)
  await expect(page.locator('.tutorial-strip')).toBeVisible()
  if (process.env.PCL_V3_SAVE) {
    const previous = JSON.parse(await readFile(process.env.PCL_V3_SAVE, 'utf8'))
    await upload(previous, 2)
    await expect(cinema).toHaveCount(0)
    const migrated = await exportSlot()
    assert.equal(migrated.version, 11)
    for (const key of ['worldVersion', 'worldType', 'seed', 'player', 'bag', 'buildings', 'rank', 'research', 'day']) assert.deepEqual(migrated.state[key], previous.state[key])
    console.log('PASS · authentic previous v3 save restored without replay or position changes')
  }
  assert.deepEqual(problems, [])
  console.log('PASS · ' + (process.env.PCL_FAST_CINEMA === '1' ? 'prologue skip' : 'full 38-second prologue, pause, skip') + ', tutorial, rectangle fields, road drag, batch residents/buildings, policies, research graph, prosperity, promotion, gated regional trade and reload')
} catch (error) {
  await page.screenshot({ path: 'test-results/v030-failure.png' }).catch(() => {})
  throw error
} finally {
  await browser.close()
}
