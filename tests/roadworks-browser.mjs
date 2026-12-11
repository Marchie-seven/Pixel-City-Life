import assert from 'node:assert/strict'
import { chromium, expect } from '@playwright/test'

const browser = await chromium.launch({ channel: process.env.PCL_BROWSER ?? (process.platform === 'win32' ? 'chrome' : undefined), headless: true })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const errors = []
page.on('pageerror', error => errors.push(error.message))
page.on('console', event => { if (event.type() === 'error' || event.type() === 'warning' && event.text().includes('intlify')) errors.push(event.text()) })
await page.addInitScript(() => { if (!localStorage.getItem('pcl-locale')) localStorage.setItem('pcl-locale', 'en-US') })
const dialog = page.getByRole('dialog')
const button = (name, view = page) => view.getByRole('button', { name, exact: true })
const current = () => page.evaluate(() => new Promise((resolve, reject) => {
  const open = indexedDB.open('pixel-city-life', 1)
  open.onerror = () => reject(open.error)
  open.onsuccess = () => {
    const db = open.result
    const row = db.transaction('slots').objectStore('slots').get(1)
    row.onerror = () => { db.close(); reject(row.error) }
    row.onsuccess = () => { db.close(); resolve(row.result.state) }
  }
}))
try {
  await page.goto(process.env.PCL_URL ?? 'http://127.0.0.1:5173/')
  await button('Skip prologue').click()
  await button('Pause time').click()
  await button('Hide tutorial').click()
  await expect.poll(async () => (await current()).speed).toBe(0)
  await expect(page.locator('.version')).toHaveText('v0.4.2')
  const state = await current()
  const path = await page.evaluate(async state => {
    const { Valley } = await import('/src/game/engine.ts')
    const { quotePlan } = await import('/src/game/systems/planning.ts')
    const { getTile } = await import('/src/game/world.ts')
    const valley = new Valley(state)
    for (let y = 61; y <= 66; y++) for (let x = 56; x <= 69; x++) {
      if (getTile(valley.world, x, y) !== 'road') continue
      for (const dir of [-1, 1]) {
        const points = [{ x, y }, { x, y: y + dir }, { x, y: y + dir * 2 }]
        if (quotePlan(valley, 'road', points, 'road', true).effective.length === 2 && quotePlan(valley, 'road', points, 'road', true).outcome.ok) return points
      }
    }
    throw Error('No visible extension of an initial road')
  }, state)
  const canvas = page.locator('.world-canvas canvas')
  const box = await canvas.boundingBox()
  const zoom = Math.min(2.35, Math.max(1.25, box.width / 430))
  const screen = p => [box.x + box.width / 2 + ((p.x + .5) * 16 - Math.round(state.player.x * 16)) * zoom,
    box.y + box.height / 2 + ((p.y + .5) * 16 - Math.round(state.player.y * 16)) * zoom]
  await page.keyboard.press('b')
  const commission = dialog.getByRole('checkbox', { name: 'Commission a resident crew' })
  assert((await commission.boundingBox()).width <= 18)
  await commission.check()
  await dialog.getByRole('button', { name: /^Dirt Path/ }).click()
  await expect(dialog).toHaveCount(0)
  await expect.poll(() => page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.tagName, screen(path[0]))).toBe('CANVAS')
  await page.mouse.move(...screen(path[0]))
  await page.mouse.down()
  await page.mouse.move(...screen(path[2]), { steps: 12 })
  await page.mouse.up()
  await expect(page.locator('.plan-toolbar')).toContainText('2 tiles')
  await expect(page.locator('.plan-toolbar')).toContainText('Road workers build this route')
  await button('Confirm plan').click()
  await expect.poll(async () => (await current()).buildings.filter(b => b.construction).length).toBe(2)
  assert.equal((await current()).bag.stone, state.bag.stone)
  await page.keyboard.press('Escape')
  await page.keyboard.press('b')
  await button('Manage buildings', dialog).click()
  await page.mouse.click(...screen(path[1]))
  await expect(dialog.locator('progress')).toHaveAttribute('value', '0')
  await button('Assign road workers', dialog).click()
  await expect(dialog.getByLabel('Assignment')).toHaveValue('road-worker')
  await button('Apply assignment', dialog).click()
  await expect.poll(async () => (await current()).residents.mira.profession).toBe('road-worker')
  await page.keyboard.press('Escape')
  await page.screenshot({ path: 'test-results/v041-roadwork.png', animations: 'disabled' })
  await button('Close', dialog).click()
  await button('4 times speed').click()
  await page.keyboard.press('b')
  await button('Manage buildings', dialog).click()
  await page.mouse.click(...screen(path[1]))
  await expect(dialog.locator('.manage-panel progress')).toHaveCount(0, { timeout: 20000 })
  await expect(dialog.locator('.manage-panel')).toContainText('Level 1')
  await button('Close', dialog).click()
  await button('Pause time').click()
  await button('Journal').click()
  await dialog.getByLabel('Quest type').selectOption('side')
  assert.equal(await dialog.locator('.quest-category[data-type=main]').count(), 0)
  await dialog.getByLabel('Quest type').selectOption('main')
  await expect(dialog.locator('.quest-category[data-type=main]').first()).toBeVisible()
  await expect(dialog.locator('.quest-goal progress').first()).toBeVisible()
  assert.deepEqual(errors, [])
  console.log('PASS · commissioned road preview, material milestones, direct assignment, completion, pause and quest badges')
} catch (error) {
  await page.screenshot({ path: 'test-results/v041-roadworks-failure.png' }).catch(() => {})
  throw error
} finally { await browser.close() }
