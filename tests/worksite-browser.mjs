import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'

const browser = await chromium.launch({ channel: process.env.PCL_BROWSER ?? (process.platform === 'win32' ? 'chrome' : undefined), headless: true, args: ['--no-proxy-server'] })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const errors = []
page.on('pageerror', error => errors.push(error.message))
page.on('console', entry => { if (entry.type() === 'warning' && entry.text().includes('intlify')) errors.push(entry.text()) })
await page.addInitScript(() => { if (!localStorage.getItem('pcl-locale')) localStorage.setItem('pcl-locale', 'en-US') })
const dialog = page.getByRole('dialog')
const button = (name, scope = page) => scope.getByRole('button', { name, exact: true })
const archive = (view = page) => view.evaluate(() => new Promise((resolve, reject) => {
  const open = indexedDB.open('pixel-city-life', 1)
  open.onerror = () => reject(open.error)
  open.onsuccess = () => {
    const db = open.result
    const tx = db.transaction('slots')
    const row = tx.objectStore('slots').get(Number(localStorage.getItem('pcl-slot') ?? 1))
    row.onerror = () => reject(row.error)
    tx.oncomplete = () => { db.close(); resolve(row.result) }
  }
}))
async function save(close = true) {
  await page.keyboard.press('Escape')
  if (!await dialog.isVisible()) await page.keyboard.press('Escape')
  await button('Save current', dialog).click()
  if (close) await button('Close', dialog).click()
}
try {
  await mkdir('test-results', { recursive: true })
  await page.goto(process.env.PCL_URL ?? 'http://127.0.0.1:5173/')
  await expect(page.locator('.version')).toHaveText('v0.4.2')
  await button('Skip prologue').click()
  await button('Pause time').click()
  await expect.poll(async () => (await archive())?.state.speed).toBe(0)
  let old = await archive()
  if (process.env.PCL_032_URL) {
    const previous = await browser.newPage()
    await previous.addInitScript(() => localStorage.setItem('pcl-locale', 'en-US'))
    await previous.goto(process.env.PCL_032_URL)
    await expect(previous.locator('.version')).toHaveText('v0.3.2 Alpha')
    await button('Skip prologue', previous).click()
    await button('Pause time', previous).click()
    await expect.poll(async () => (await archive(previous))?.state.speed).toBe(0)
    old = await archive(previous)
    assert.equal(old.version, 6)
    assert.equal(old.state.residents.mira.labor, undefined)
    await previous.close()
  }
  const setup = await page.evaluate(async old => {
    const { Valley } = await import('/src/game/engine.ts')
    const { decodeSave } = await import('/src/services/saves.ts')
    const { landCells, clearingQuote } = await import('/src/game/systems/landClearing.ts')
    const { canStand } = await import('/src/game/world.ts')
    const { state } = old
    state.tutorial.status = 'skipped'
    state.minute = 570
    delete state.bag.wood
    const game = new Valley(decodeSave(old).state)
    const x = Math.floor(state.player.x), y = Math.floor(state.player.y)
    const site = landCells(x - 6, y - 4, 12, 8).find(p => game.placement('cottage', p.x, p.y, true).ok
      && !clearingQuote(game.world, state, landCells(p.x, p.y, 2, 2)).wood
      && canStand(game.world, state, p.x + 1.5, p.y + 2.5))
    if (!site) throw Error('No clear construction site within reach')
    for (const id of ['mira', 'oren']) Object.assign(state.residents[id], { x: site.x + 1.5, y: site.y + 2.5, fatigue: 0 })
    old.version = 6
    return { old, site }
  }, old)
  await button('Saves').click()
  await page.locator('.slot-row').nth(1).click()
  await dialog.locator('input[type=file]').setInputFiles({ name: 'v6-worksite-seed.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(setup.old)) })
  await expect(dialog).toHaveCount(0)
  await expect.poll(async () => (await archive())?.version).toBe(11)
  const box = await page.locator('.world-canvas canvas').boundingBox()
  const zoom = Math.min(2.35, Math.max(1.25, box.width / 430))
  const { player, gold } = setup.old.state
  const { x, y } = setup.site
  const screen = [box.x + box.width / 2 + ((x + .5) * 16 - Math.round(player.x * 16)) * zoom,
    box.y + box.height / 2 + ((y + .5) * 16 - Math.round(player.y * 16)) * zoom]
  await page.keyboard.press('b')
  await dialog.getByRole('checkbox', { name: 'Commission a resident crew' }).check()
  await dialog.getByRole('button', { name: /^Wood Cottage/ }).click()
  await page.mouse.click(...screen)
  await expect(page.locator('.toast')).toContainText('Placed the Wood Cottage site')
  await expect.poll(async () => (await archive())?.state.buildings.at(-1).construction?.progress).toBe(0)
  assert.equal((await archive()).state.gold, gold - 480)
  await page.keyboard.press('Escape')
  async function inspect() {
    await page.keyboard.press('b')
    await button('Manage buildings', dialog).click()
    await page.mouse.click(...screen)
    await expect(dialog.locator('progress')).toBeVisible()
  }
  await inspect()
  await expect(dialog).toContainText('Materials needed for the next stage')
  await button('Assign builders', dialog).click()
  for (const name of [/^Select Mira /, /^Select Oren /]) await dialog.getByRole('checkbox', { name }).check()
  await dialog.getByRole('button', { name: /Apply assignment|Assign job/ }).click()
  await expect.poll(async () => (await archive())?.state.residents.oren.profession).toBe('builder')
  await page.keyboard.press('Escape')
  await expect(dialog).toContainText('2 assigned')
  await dialog.getByRole('combobox', { name: 'Language' }).selectOption('zh-CN')
  await expect(dialog).toContainText('2 位建筑工')
  await page.screenshot({ path: 'test-results/v033-worksite-zh.png' })
  await dialog.locator('header select').selectOption('en-US')
  await page.screenshot({ path: 'test-results/v033-worksite-en.png' })
  await button('Close', dialog).click()
  await page.reload()
  const retained = await archive()
  assert.equal(retained.state.residents.mira.workplace, retained.state.buildings.at(-1).uid)
  assert.equal(retained.state.buildings.at(-1).construction.progress, 0)
  // Restock the test scenario through the ordinary JSON import flow, then resume live simulation.
  retained.state.bag.wood = 12
  await button('Saves').click()
  await page.locator('.slot-row').nth(2).click()
  await dialog.locator('input[type=file]').setInputFiles({ name: 'v7-worksite-stocked.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(retained)) })
  await expect(dialog).toHaveCount(0)
  await button('4 times speed').click()
  await inspect()
  await expect.poll(async () => Number(await dialog.locator('progress').getAttribute('value')), { timeout: 15000 }).toBeGreaterThan(0)
  await page.screenshot({ path: 'test-results/v033-worksite-progress.png' })
  await button('Close', dialog).click()
  await button('Pause time').click()
  await save()
  const progress = (await archive()).state.buildings.at(-1).construction.progress
  assert.ok(progress > 0)
  await page.reload()
  await inspect()
  await expect(dialog.locator('progress')).toHaveAttribute('value', String(progress))
  await page.screenshot({ path: 'test-results/v033-worksite-restored.png' })
  assert.deepEqual(errors, [])
  console.log('PASS · v6 import, commissioned site, missing materials, batch assignment, 4× progress, pause and v11 refresh')
} catch (error) {
  await page.screenshot({ path: 'test-results/v033-worksite-failure.png' })
  throw error
} finally { await browser.close() }
