import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { setTimeout as sleep } from 'node:timers/promises'

async function readCurrent(page) {
  return page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('pixel-city-life', 1)
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      const read = db.transaction('slots').objectStore('slots').get(Number(localStorage.getItem('pcl-slot') ?? 1))
      read.onerror = () => reject(read.error)
      read.onsuccess = () => { db.close(); resolve(read.result) }
    }
  }))
}

export async function fieldTrip(browser, base, soakSeconds = 0, generated = false) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const failures = []
  let dx = 0, dy = 0
  page.on('pageerror', error => failures.push(error.message))
  const button = (name, area = page) => area.getByRole('button', { name, exact: true })
  const panel = page.getByRole('dialog')
  const guide = page.locator('.tutorial-strip')
  const world = page.locator('.world-canvas canvas')
  const close = () => button('Close', panel).click()
  const stop = () => button('Pause time').click()
  const stage = name => expect(guide).toContainText(name)
  const toast = message => expect(page.locator('.toast')).toContainText(message)
  const hold = async (key, until) => {
    await page.keyboard.down(key)
    try { await until() } finally { await page.keyboard.up(key) }
  }
  const atTile = async (x, y, player) => {
    const box = await world.boundingBox()
    const scale = Math.min(2.35, Math.max(1.25, box.width / 430))
    await page.mouse.click(
      box.x + box.width / 2 + ((x + dx + .5) * 16 - Math.round(player.x * 16)) * scale,
      box.y + box.height / 2 + ((y + dy + .5) * 16 - Math.round(player.y * 16)) * scale,
    )
  }
  const save = async () => {
    await button('Saves').click()
    await button('Save current', panel).click()
    await toast('Saved to slot')
    await close()
    return readCurrent(page)
  }
  const nextDay = async () => {
    await button('Field guide').click()
    await button('End the day', panel).click()
    await button('Resume 1×', panel).click()
    await button('Sleep until morning', panel).click()
    await stop()
  }
  const importSlot = async (slot, archive) => {
    await button('Saves').click()
    await panel.getByRole('button', { name: new RegExp('^0' + slot + ' Empty slot') }).click()
    await panel.locator('input[type=file]').setInputFiles({
      name: 'field-test.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(archive)),
    })
    await expect(panel).toHaveCount(0)
  }

  try {
    await page.goto(base)
    await button('跳过开场').click()
    await world.waitFor()
    await page.locator('.header-actions .locale-picker select').selectOption('en-US')
    await stop()
    if (generated) {
      await button('Saves').click()
      await page.locator('.slot-row').nth(1).click()
      const form = page.locator('.new-game')
      await form.locator('input').nth(1).fill('foxglove-1978')
      await form.locator('select').selectOption('valley')
      await button('New game', form).click()
      await button('Skip prologue').click()
      await expect(panel).toHaveCount(0)
      await stop()
      const start = (await save()).state
      assert.equal(start.worldVersion, 6)
      dx = Math.floor(start.player.x) - 63
      dy = Math.floor(start.player.y) - 63
    }
    await stage('Take a walk')
    await hold('d', () => expect(page.locator('.interaction-hint')).toContainText('Nora Reed'))
    await stage('Meet a neighbour')
    await page.keyboard.press('e')
    await expect(panel).toHaveAttribute('aria-label', 'Nora Reed')
    await button('Decline for now', panel).click()
    await expect(panel.getByText('Counter Service')).toHaveCount(0)
    await close()
    await stage('Gather materials')
    await hold('a', () => expect.poll(async () => Number((await page.locator('.map-coords').innerText()).split(',')[0]), { intervals: [30] }).toBeLessThan(64 + dx))
    const { state: before } = await save()
    const position = before.player
    await page.keyboard.press('7')
    await atTile(61, 63, position)
    await toast('Gathered 3')
    await stage('Prepare a bed')
    await page.keyboard.press('2')
    await atTile(62, 63, position)
    await toast('Tilled')
    await stage('Plant a seed')
    await page.keyboard.press('3')
    await atTile(62, 63, position)
    await toast('Planted')
    await stage('Water the crop')
    await page.keyboard.press('4')
    await atTile(62, 63, position)
    await toast('Watered')
    await stage('Harvest a crop')
    await nextDay()
    await page.keyboard.press('4')
    await atTile(62, 63, position)
    await nextDay()
    await page.keyboard.press('5')
    await atTile(62, 63, position)
    await toast('Harvested 3')
    await stage('Sell a good')
    await page.keyboard.press('1')
    await hold('d', () => expect.poll(async () => Number((await page.locator('.map-coords').innerText()).split(',')[0]), { intervals: [30] }).toBeGreaterThanOrEqual(66 + dx))
    await hold('w', () => expect.poll(async () => Number((await page.locator('.map-coords').innerText()).split(',')[1]), { intervals: [30] }).toBeLessThanOrEqual(62 + dy))
    const marketVisit = (await save()).state.player
    await atTile(66, 60, marketVisit)
    await button('sell', panel).click()
    await panel.locator('.market-list article').filter({ has: page.getByText('Turnip', { exact: true }) }).getByRole('button').click()
    await toast('Sold 1 × Turnip')
    await close()
    await stage('Place a building')
    const { state: nearMarket } = await save()

    await button('Town Hall').click()
    await expect(panel).toContainText('Projected satisfaction')
    await expect(panel).toContainText('Town adviser')
    const qualifying = panel.getByRole('progressbar', { name: 'Residents' })
    await expect(qualifying).toHaveAttribute('value', String(nearMarket.population))
    await expect(qualifying).toHaveAttribute('max', '50')
    await page.screenshot({ path: generated ? 'test-results/v020-tutorial-council.png' : 'test-results/v0.1.2-council-en.png' })
    await panel.getByRole('button', { name: 'Open blueprints' }).first().click()
    await panel.getByRole('button', { name: /^Pocket Park/ }).click()
    await atTile(64, 64, nearMarket.player)
    await toast('Commissioned Pocket Park')
    await button('4 times speed').click()
    await expect(guide).toContainText('Visit Town Hall', { timeout: 65000 })
    await stop()
    await stage('Visit Town Hall')
    await button('Town Hall').click()
    await expect(panel).toContainText('Small Village')
    await close()
    await expect(guide).toHaveCount(0)
    const archive = await save()
    assert.equal(archive.state.tutorial.status, 'complete')
    assert.equal(archive.state.stage, 0)
    await button('Valley inbox').click()
    await expect(panel).toContainText('plots of Turnip are ripe')
    await close()
    if (generated) {
      console.log('PASS · complete 10-step tutorial in a procedurally generated G6 world')
      return
    }
    console.log('PASS · complete 10-step tutorial by keyboard and map interaction, decline, harvesting, actual sale, advisor action, promotion and notices')

    await button('Settings').click()
    await button('Restart tutorial', panel).click()
    await stage('Take a walk')
    await button('Hide tutorial', guide).click()
    await expect(guide).toHaveCount(0)
    await button('Field guide').click()
    await button('Show gameplay tips', panel).click()
    await button('Skip tutorial', panel).click()
    await close()
    await expect(guide).toHaveCount(0)

    const remote = structuredClone(archive)
    remote.state.quests['market-day'] = { status: 'active', start: { trade: remote.state.counters.trade }, day: remote.state.day }
    remote.state.trackedQuest = 'market-day'
    remote.state.player.x = 44.5
    remote.state.player.y = 62.5
    await importSlot(2, remote)
    await expect(page.locator('.quest-arrow')).toBeVisible()
    await expect(page.locator('.quest-arrow')).toHaveAttribute('title', /Market Stall.*tiles away/)
    await page.locator('.quest-arrow').click()
    await expect(panel).toContainText('Quest target')
    await close()

    const rain = structuredClone(remote)
    rain.state.player.x = 63.5
    rain.state.player.y = 63.75
    rain.state.weather = 'Rain'
    rain.state.minute = 1300
    await importSlot(3, rain)
    await expect(page.locator('.map-time').getByRole('img', { name: 'Rain' })).toBeVisible()
    await expect(page.locator('.clock-state')).toContainText('Time paused')
    await page.screenshot({ path: 'test-results/v0.1.2-rain-night.png' })
    console.log('PASS · restart, hide and skip tutorial; offscreen arrow and distance; real rainy night and window lights rendered')

    if (soakSeconds > 0) {
      await button('4 times speed').click()
      const timing = await page.evaluate(seconds => new Promise(resolve => {
        const frames = []
        let start, previous
        const sample = now => {
          start ??= now
          if (previous !== undefined) frames.push(now - previous)
          previous = now
          if (now - start < seconds * 1000) requestAnimationFrame(sample)
          else {
            const sorted = frames.sort((a, b) => a - b)
            resolve({ seconds: Math.round((now - start) / 1000), fps: Math.round(frames.length * 1000 / (now - start)), p95: Math.round(sorted[Math.floor(sorted.length * .95)]) })
          }
        }
        requestAnimationFrame(sample)
      }), soakSeconds)
      await stop()
      await sleep(550)
      const final = await readCurrent(page)
      assert.ok(final.state.day > rain.state.day)
      assert.deepEqual(final.state.ledger.map(row => row.day), [...new Set(final.state.ledger.map(row => row.day))])
      console.log('PASS · active ' + timing.seconds + 's browser soak at 4× · ' + timing.fps + ' average FPS · p95 frame ' + timing.p95 + 'ms · single settlement per day')
    }
    assert.deepEqual(failures, [])
  } catch (error) {
    await page.screenshot({ path: 'test-results/field-trip-failure.png' }).catch(() => {})
    throw error
  } finally { await page.close() }
}
