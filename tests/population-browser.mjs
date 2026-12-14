import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium, expect } from '@playwright/test'

const browser = await chromium.launch({ channel: process.env.PCL_BROWSER ?? (process.platform === 'win32' ? 'chrome' : undefined), headless: true, args: ['--no-proxy-server'] })
const oldUrl = 'http://127.0.0.1:5186/'
const previous = process.env.PCL_034_PREVIEW ? spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview',
  '--host', '127.0.0.1', '--port', '5186', '--strictPort', '--outDir', process.env.PCL_034_PREVIEW], { stdio: 'ignore' }) : undefined
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const failures = []
page.on('pageerror', e => failures.push(e.message))
page.on('console', entry => { if (entry.type() === 'warning' && entry.text().includes('intlify')) failures.push(entry.text()) })
await page.addInitScript(() => { if (!localStorage.getItem('pcl-locale')) localStorage.setItem('pcl-locale', 'en-US') })
const dialog = page.getByRole('dialog')
const btn = (name, scope = page) => scope.getByRole('button', { name, exact: true })
const close = () => btn('Close', dialog).click()
const saved = (view = page) => view.evaluate(() => new Promise((resolve, reject) => {
  const open = indexedDB.open('pixel-city-life', 1)
  open.onerror = () => reject(open.error)
  open.onsuccess = () => {
    const db = open.result, tx = db.transaction('slots')
    const row = tx.objectStore('slots').get(Number(localStorage.getItem('pcl-slot') ?? 1))
    row.onerror = () => reject(row.error)
    tx.oncomplete = () => { db.close(); resolve(row.result) }
  }
}))
async function load(archive, index) {
  await btn('Saves').click()
  await dialog.locator('.slot-row').nth(index).click()
  await dialog.locator('input[type=file]').setInputFiles({ name: 'housing-fixture.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(archive)) })
  await expect(dialog).toHaveCount(0)
}
async function advanceDay() {
  await btn('Field guide').click()
  await btn('End the day', dialog).click()
  await dialog.getByRole('button', { name: /^Resume / }).click()
  await btn('Sleep until morning', dialog).click()
  await btn('Pause time').click()
}
async function clickTile(point, player) {
  const box = await page.locator('.world-canvas canvas').boundingBox()
  const zoom = Math.min(2.35, Math.max(1.25, box.width / 430))
  await page.mouse.click(box.x + box.width / 2 + ((point.x + .5) * 16 - Math.round(player.x * 16)) * zoom,
    box.y + box.height / 2 + ((point.y + .5) * 16 - Math.round(player.y * 16)) * zoom)
}
async function inspect(point, player) {
  await page.keyboard.press('b')
  await btn('Manage buildings', dialog).click()
  await clickTile(point, player)
  await expect(dialog.locator('.housing-details')).toBeVisible()
}
try {
  await mkdir('test-results', { recursive: true })
  await page.goto(process.env.PCL_URL ?? 'http://127.0.0.1:5173/')
  await expect(page.locator('.version')).toHaveText('v0.4.5-alpha.2')
  await btn('Skip prologue').click()
  await btn('Pause time').click()
  await expect.poll(async () => (await saved()).state.speed).toBe(0)
  const first = await saved()
  assert.equal(first.state.population, 10)
  assert.equal(Object.keys(first.state.homes).length, 10)
  await btn('Town Hall').click()
  await expect(dialog).toContainText('Housed residents')
  await expect(dialog).not.toContainText('No vacant housing')
  await expect(dialog).toContainText('Population limit')
  await btn('Employment statistics', dialog).click()
  await expect(dialog.getByRole('row', { name: /Miner/ })).toContainText('45')
  await expect(dialog.getByRole('row', { name: /Farmer/ })).toContainText('20')
  await expect(dialog).toContainText('Reasons for unemployment')
  await page.screenshot({ path: 'test-results/v042-employment.png', animations: 'disabled' })
  await page.keyboard.press('Escape')
  const control = dialog.getByRole('checkbox', { name: 'Enable automatic village management' })
  await expect(control).not.toBeChecked()
  await control.check()
  await expect.poll(async () => (await saved()).state.autoManage).toBe(true)
  await control.uncheck()
  await expect.poll(async () => (await saved()).state.autoManage).toBe(false)
  await dialog.getByLabel('Language').selectOption('zh-CN')
  await expect(dialog).toContainText('无住所人数')
  await page.screenshot({ path: 'test-results/v040-population-zh.png', animations: 'disabled' })
  await dialog.locator('header select').selectOption('en-US')
  await close()

  let migrationSource = first
  if (previous) {
    for (let attempt = 0; attempt < 24; attempt++) {
      try { if ((await fetch(oldUrl)).ok) break } catch { await delay(250) }
    }
    const old = await browser.newPage()
    await old.addInitScript(() => localStorage.setItem('pcl-locale', 'en-US'))
    await old.goto(oldUrl)
    await expect(old.locator('.version')).toHaveText('v0.3.4')
    await btn('Skip prologue', old).click()
    await btn('Pause time', old).click()
    await expect.poll(async () => (await saved(old)).state.speed).toBe(0)
    migrationSource = await saved(old)
    assert.equal(migrationSource.version, 7)
    assert.equal(migrationSource.state.population, 4)
    assert.equal(migrationSource.state.homes, undefined)
    await old.close()
  }
  const fixture = await page.evaluate(async original => {
    const { Valley } = await import('/src/game/engine.ts')
    const { landCells } = await import('/src/game/systems/landClearing.ts')
    const { decodeSave } = await import('/src/services/saves.ts')
    const save = structuredClone(original)
    save.version = 7
    delete save.state.homes
    delete save.state.residentSerial
    save.state.population = 4
    const state = save.state
    state.buildings = state.buildings.filter(b=>b.uid !== 'village-lodge')
    state.tutorial.status = 'skipped'
    state.bag.food = 100
    state.buildings.find(b => b.uid === 'cooperative').level = 2
    const valley = new Valley(decodeSave(structuredClone(save)).state)
    const player = state.player
    const tiles = landCells(Math.floor(player.x) - 7, Math.floor(player.y) - 5, 14, 9)
    const site = tiles.find(p => valley.placement('cottage', p.x, p.y).ok)
    if (!site) throw Error('No buildable cottage site near the player')
    return { save, site }
  }, migrationSource)
  await load(fixture.save, 1)
  assert.equal((await saved()).version, 11)
  assert.equal((await saved()).state.population, 10)
  await advanceDay()
  await expect.poll(async () => (await saved()).state.day).toBe(2)
  assert.equal((await saved()).state.population, 10)

  const player = (await saved()).state.player
  await page.keyboard.press('b')
  await dialog.getByRole('button', { name: /^Wood Cottage/ }).click()
  await clickTile(fixture.site, player)
  await expect(page.locator('.toast')).toContainText('Commissioned Wood Cottage')
  await page.evaluate(async () => {
    const { useSession } = await import('/src/stores/session.ts')
    const session = useSession(), v = session.valley, site = v.state.buildings.at(-1)
    if (!v.state.buildings.some(b=>b.kind==='builders-guild')) v.residents.assignBatch(['theo','oren'],'builder',site.uid)
    v.setSpeed(1)
    for (let i=0;i<630 && site.construction;i++) v.tick(235)
    v.setSpeed(0)
    await session.save()
  })
  await page.keyboard.press('Escape')
  await inspect(fixture.site, player)
  await expect(dialog).toContainText('Occupants 2 / 4')
  await expect(dialog).toContainText('Iris Wren')
  await close()
  await page.keyboard.press('Escape')
  await advanceDay()
  await expect.poll(async () => (await saved()).state.population).toBe(12)
  const arrived = await saved()
  const newcomer = arrived.state.content.npcs.find(npc => npc.id.startsWith('pcl-resident-'))
  const resident = arrived.state.residents[newcomer.id]
  assert.equal(resident.profession, null)
  assert.equal(Object.keys(arrived.state.homes).length, 12)
  assert.equal(Math.floor(resident.y), 62)
  await btn('Valley inbox').click()
  await expect(dialog).toContainText('moved into town')
  await close()
  await page.reload()
  await expect(page.locator('.version')).toHaveText('v0.4.5-alpha.2')
  await btn('Town Hall').click()
  await btn('Residents & jobs', dialog).click()
  await dialog.locator('.resident-choice button').filter({ hasText: newcomer.name }).click()
  await expect(dialog.locator('.resident-housing')).toContainText('Wood Cottage')
  await expect(dialog).toContainText('Personal savings')
  await expect(dialog).toContainText('Last wage')
  await expect(dialog).toContainText('Housing needs')
  await expect(dialog).toContainText('Personality and career preferences')
  await expect(dialog).toContainText('Career ambition')
  await dialog.getByLabel('Assignment').selectOption('farmer')
  await dialog.getByLabel('Workplace').selectOption('cooperative')
  await btn('View work area', dialog).click()
  await expect(dialog).toHaveAttribute('aria-label', 'Valley Survey')
  await page.keyboard.press('Escape')
  await expect(dialog.getByLabel('Workplace')).toHaveValue('cooperative')
  await btn('Apply assignment', dialog).click()
  await expect.poll(async () => (await saved()).state.residents[newcomer.id].profession).toBe('farmer')
  await close()

  const relocated = await saved()
  relocated.state.player.x = resident.x
  relocated.state.player.y = resident.y
  await load(relocated, 2)
  await page.keyboard.press('e')
  await expect(dialog).toHaveAttribute('aria-label', newcomer.name)
  await expect(dialog.locator('blockquote')).toContainText('I came along the valley road')
  await close()

  await btn('Saves').click()
  await dialog.locator('.slot-row').nth(1).click()
  await btn('Continue', dialog).click()
  await expect(dialog).toHaveCount(0)
  await inspect(fixture.site, player)
  await expect(dialog).toContainText('Occupants 4 / 4')
  await expect(dialog).toContainText(newcomer.name)
  await page.screenshot({ path: 'test-results/v040-occupied-home.png', animations: 'disabled' })
  await btn('Remove building', dialog).click()
  await btn('Confirm demolition', dialog).click()
  await expect.poll(async () => Object.keys((await saved()).state.homes).length).toBe(8)
  const final = (await saved()).state
  assert.equal(final.population, 12)
  assert.equal(final.residents[newcomer.id].profession, 'farmer')
  assert.equal(final.homes[newcomer.id], undefined)
  await expect(dialog).toHaveCount(0)
  await page.keyboard.press('b')
  await btn('Manage buildings', dialog).click()
  const farm = final.buildings.find(building => building.uid === 'cooperative')
  const agriculture = final.zones.find(zone => zone.kind === 'agriculture')
  await clickTile(farm, player)
  await dialog.getByLabel('Custom building name').fill('West Terrace Farm')
  await dialog.getByLabel('Work district').selectOption(String(agriculture.id))
  await btn('Save workplace', dialog).click()
  await expect.poll(async () => (await saved()).state.buildings.find(building => building.uid === farm.uid)).toMatchObject({
    name: 'West Terrace Farm', workZone: agriculture.id,
  })
  await btn('View work area', dialog).click()
  await expect(dialog).toHaveAttribute('aria-label', 'Valley Survey')
  await page.screenshot({ path: 'test-results/alpha2-work-district.png', animations: 'disabled' })
  await page.reload()
  const restoredFarm = (await saved()).state.buildings.find(building => building.uid === farm.uid)
  assert.equal(restoredFarm.name, 'West Terrace Farm')
  assert.equal(restoredFarm.workZone, agriculture.id)
  assert.deepEqual(failures, [])
  console.log('PASS · bilingual housing panel, v7 migration, full housing stops arrivals, cottage opens two slots, two live NPCs arrive, reload, conversation, job assignment, demolition, custom worksite name, district binding and map highlight')
} catch (error) {
  await page.screenshot({ path: 'test-results/v040-housing-failure.png' }).catch(() => {})
  throw error
} finally { await browser.close(); previous?.kill() }
