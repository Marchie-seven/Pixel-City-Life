import { chromium, expect } from '@playwright/test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'

const base = process.env.PCL_URL ?? 'http://127.0.0.1:5173/'
const legacy = process.env.PCL_031_PREVIEW
const previousUrl = 'http://127.0.0.1:5184/'
const preview = legacy ? spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '5184', '--strictPort', '--outDir', legacy], { stdio: 'ignore' }) : undefined
const browser = await chromium.launch({ channel: process.env.PCL_BROWSER ?? (process.platform === 'win32' ? 'chrome' : undefined), headless: true, args: ['--no-proxy-server'] })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const errors = []
page.on('pageerror', error => errors.push(error.message))
page.on('console', message => { if (message.type() === 'warning' && message.text().includes('intlify')) errors.push(message.text()) })
await page.addInitScript(() => localStorage.setItem('pcl-locale', 'en-US'))
const dialog = page.getByRole('dialog')
const button = (name, target = page) => target.getByRole('button', { name, exact: true })
const saved = (view = page) => view.evaluate(() => new Promise((resolve, reject) => {
  const open = indexedDB.open('pixel-city-life', 1)
  open.onerror = () => reject(open.error)
  open.onsuccess = () => {
    const db = open.result
    const tx = db.transaction('slots')
    const read = tx.objectStore('slots').get(Number(localStorage.getItem('pcl-slot') ?? 1))
    read.onerror = () => reject(read.error)
    tx.oncomplete = () => { db.close(); resolve(read.result) }
  }
}))
const toolbar = page.locator('.plan-toolbar')
const toast = text => expect(page.locator('.toast')).toContainText(text)
try {
  await mkdir('test-results', { recursive: true })
  await page.goto(base)
  await expect(page.locator('.version')).toHaveText('v0.4.5-alpha.2')
  await button('Skip prologue').click()
  await button('Pause time').click()
  await button('Hide tutorial').click()
  await expect.poll(async () => (await saved()).state.speed).toBe(0)
  const initial = (await saved()).state
  const box = await page.locator('.world-canvas canvas').boundingBox()
  const zoom = Math.min(2.35, Math.max(1.25, box.width / 430))
  const screen = ({ x, y }) => [box.x + box.width / 2 + ((x + .5) * 16 - Math.round(initial.player.x * 16)) * zoom,
    box.y + box.height / 2 + ((y + .5) * 16 - Math.round(initial.player.y * 16)) * zoom]
  const selectRoad = async () => { await page.keyboard.press('b'); await dialog.getByRole('button', { name: /^Dirt Path/ }).click() }
  const selectCottage = async () => { await page.keyboard.press('b'); await dialog.getByRole('button', { name: /^Wood Cottage/ }).click() }
  async function drag(from, to) {
    await page.mouse.move(...screen(from))
    await page.mouse.down()
    await page.mouse.move(...screen(to), { steps: 9 })
    await page.mouse.up()
  }
  const scenario = (state, phase) => page.evaluate(async ({ state, phase }) => {
    const { Valley } = await import('/src/game/engine.ts')
    const { quotePlan, rectangle } = await import('/src/game/systems/planning.ts')
    const { clearingQuote, landCells } = await import('/src/game/systems/landClearing.ts')
    const game = new Valley(state)
    const home = { x: Math.floor(state.player.x), y: Math.floor(state.player.y) }
    const sites = landCells(home.x - 8, home.y - 4, 17, 8)
    if (phase === 'works') {
      const cottage = sites.find(({ x, y }) => game.placement('cottage', x, y).ok && clearingQuote(game.world, state, landCells(x, y, 2, 2)).wood > 0)
      const road = sites.find(({ x, y }) => !(x >= cottage.x && x < cottage.x + 2 && y >= cottage.y && y < cottage.y + 2)
        && quotePlan(game, 'road', [{ x, y }]).outcome.ok && clearingQuote(game.world, state, [{ x, y }]).wood > 0)
      return { road, cottage, cottageClearing: clearingQuote(game.world, state, landCells(cottage.x, cottage.y, 2, 2)) }
    }
    const plot = sites.filter(p => p.y <= home.y + 1).map(from => {
      const to = { x: from.x + 3, y: from.y + 3 }
      return { from, to, quote: quotePlan(game, 'till', rectangle(from, to)) }
    }).find(({ quote }) => quote.outcome.ok && quote.invalid.length > 0 && quote.clearing.wood > 0)
    return plot
  }, { state, phase })
  const { road, cottage, cottageClearing } = await scenario(initial, 'works')
  assert.ok(road && cottage)
  await selectRoad()
  await drag(road, road)
  await expect(toolbar).toContainText('Recover 4 wood')
  await page.mouse.click(...screen(road), { button: 'right' })
  await expect(toolbar).toHaveCount(0)
  let after = (await saved()).state
  assert.equal(after.gold, initial.gold)
  assert.equal(after.bag.wood, initial.bag.wood)
  assert.equal(after.clearedVegetation, undefined)
  await selectRoad()
  await drag(road, road)
  await button('Confirm plan').click()
  await toast('Recovered 4 wood')
  await expect.poll(async () => (await saved()).state.clearedVegetation?.[road.x + ',' + road.y]).toBe(true)
  after = (await saved()).state
  assert.equal(after.gold, initial.gold - 26)
  assert.equal(after.bag.wood, initial.bag.wood + 4)
  assert.equal(after.bag.stone, initial.bag.stone)
  await page.keyboard.press('Escape')
  await selectCottage()
  await page.mouse.click(...screen(cottage))
  await toast('Commissioned Wood Cottage')
  await expect.poll(async () => (await saved()).state.buildings.length).toBe(initial.buildings.length + 2)
  const construction = (await saved()).state
  assert.equal(construction.gold, after.gold - 480)
  assert.equal(construction.bag.wood, after.bag.wood + cottageClearing.wood)
  for (const where of cottageClearing.vegetation) assert.equal(construction.clearedVegetation[where], true)
  await page.keyboard.press('Escape')

  const { from, to, quote } = await scenario(construction, 'till')
  assert.ok(quote.invalid.length > 0 && quote.clearing.wood > 0 && quote.effective.length)
  await page.keyboard.press('b')
  await button('Till an area', dialog).click()
  await drag(from, to)
  await expect(toolbar).toContainText(quote.invalid.length + ' tiles skipped')
  await expect(toolbar).toContainText('Recover ' + quote.clearing.wood + ' wood')
  await page.screenshot({ path: 'test-results/v032-partial-tilling.png' })
  await button('Confirm plan').click()
  await toast('Tilled ' + quote.effective.length)
  await expect.poll(async () => (await saved()).state.player.energy).toBe(construction.player.energy - quote.energy)
  const tilled = (await saved()).state
  assert.equal(tilled.bag.wood, construction.bag.wood + quote.clearing.wood)
  for (const p of quote.effective) assert.ok(tilled.plots[p.x + ',' + p.y])
  for (const p of quote.invalid) assert.deepEqual(tilled.plots[p.x + ',' + p.y], construction.plots[p.x + ',' + p.y])
  await page.reload()
  const restored = (await saved()).state
  assert.deepEqual(restored.clearedVegetation, tilled.clearedVegetation)
  console.log('PASS · vegetation preview and right-click cancel, road and cottage payments, wood recovery, partial tilling and persistent clearing')

  if (preview) {
    for (let i = 0; i < 20; i++) {
      try { if ((await fetch(previousUrl)).ok) break } catch { await delay(250) }
    }
    const previous = await browser.newPage()
    await previous.addInitScript(() => localStorage.setItem('pcl-locale', 'en-US'))
    await previous.goto(previousUrl)
    await expect(previous.locator('.version')).toHaveText('v0.3.1 Alpha')
    await button('Skip prologue', previous).click()
    await button('Pause time', previous).click()
    await expect.poll(async () => (await saved(previous)).state.speed).toBe(0)
    const archive = JSON.parse(JSON.stringify(await saved(previous)))
    assert.equal(archive.version, 5)
    await previous.close()
    await button('Saves').click()
    await page.locator('.slot-row').nth(1).click()
    await dialog.locator('input[type=file]').setInputFiles({ name: 'release-031.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(archive)) })
    await expect(dialog).toHaveCount(0)
    await expect(page.locator('.opening-frame')).toHaveCount(0)
    await expect.poll(async () => (await saved())?.version).toBe(11)
    const loaded = await saved()
    for (const prop of ['worldVersion', 'worldType', 'seed', 'day', 'gold', 'bag', 'buildings', 'plots', 'zones', 'player']) assert.deepEqual(loaded.state[prop], archive.state[prop], prop)
    console.log('PASS · save generated by the original v0.3.1 build opens at v7 without changing terrain, zones, buildings or inventory')
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  preview?.kill()
}
