import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdir, readFile } from 'node:fs/promises'
import { setTimeout as sleep } from 'node:timers/promises'
import { chromium, expect } from '@playwright/test'
import { fieldTrip } from './field-trip.mjs'

const external = process.env.PCL_URL
const port = process.env.PCL_PORT ?? '5183'
const mode = process.env.PCL_PREVIEW === '1' ? 'preview' : 'dev'
const sitePath = mode === 'preview' ? '/pixel-city-life/' : ''
const base = external ?? ('http://127.0.0.1:' + port + sitePath)
const server = external ? undefined : spawn(process.execPath,
  ['node_modules/vite/bin/vite.js', mode, '--host', '127.0.0.1', '--port', port, '--strictPort', ...(sitePath ? ['--base', sitePath] : [])], { stdio: 'ignore' })
const channel = process.env.PCL_BROWSER ?? (process.platform === 'win32' ? 'chrome' : undefined)
let browser

async function online() {
  for (let i = 0; i < 40; i++) {
    try { if ((await fetch(base)).ok) return } catch { /* wait for Vite */ }
    if (server?.exitCode !== null && server?.exitCode !== undefined) break
    await sleep(250)
  }
  throw Error('Game server did not respond at ' + base)
}
async function saved(page, slot = 1) {
  return await page.evaluate(slot => new Promise((resolve, reject) => {
    const open = indexedDB.open('pixel-city-life', 1)
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      const tx = db.transaction('slots', 'readonly')
      const read = tx.objectStore('slots').get(slot)
      read.onerror = () => reject(read.error)
      tx.oncomplete = () => { db.close(); resolve(read.result) }
    }
  }), slot)
}

try {
  await online()
  await mkdir('test-results', { recursive: true })
  browser = await chromium.launch({ channel, headless: true })
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true })
  const errors = []
  const networkErrors = []
  const externalRequests = []
  const audioResponses = new Set()
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'error' || (message.type() === 'warning' && message.text().includes('intlify'))) errors.push(message.text())
  })
  await page.addInitScript(() => {
    window.canvasWords = new Set()
    const fillText = CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText = function (...args) {
      window.canvasWords.add(args[0])
      return fillText.apply(this, args)
    }
  })
  page.on('request', request => {
    if (!request.url().startsWith(base) && !request.url().startsWith('data:') && !request.url().startsWith('blob:')) externalRequests.push(request.url())
  })
  page.on('response', response => {
    if (response.status() >= 400) networkErrors.push(response.url() + ' ' + response.status())
    if (response.ok() && response.url().endsWith('.wav')) audioResponses.add(new URL(response.url()).pathname)
  })
  const button = (name, scope = page) => scope.getByRole('button', { name, exact: true })
  const modal = () => page.getByRole('dialog')
  const close = () => button('Close', modal()).click()
  const toast = (content) => expect(page.locator('.toast')).toContainText(content)
  const headerLocale = () => page.locator('.header-actions .locale-picker select')
  const modalLocale = () => modal().locator('.locale-picker select')
  const setLanguage = async (language, picker = headerLocale()) => {
    await picker.selectOption(language)
    await expect(page.locator('html')).toHaveAttribute('lang', language)
  }
  const checkWidth = async () => {
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    if (await modal().count()) await expect.poll(() => modal().locator('.modal-scroll').evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
  }
  page.setDefaultTimeout(5500)

  await page.goto(base)
  await button('跳过开场').click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN')
  await expect(page.locator('.version')).toHaveText('v0.4.5-alpha.2')
  await expect(page.getByText('v0.4.5-alpha.2 · 季节农业 · 第一阶段', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: '毛地黄河谷' })).toBeVisible()
  await expect(page.getByRole('heading', { name: '在河谷扎根' })).toBeVisible()
  await expect(page.locator('.world-canvas canvas')).toBeVisible()
  await page.locator('.world-canvas canvas').evaluate(canvas => { canvas.dataset.i18nOriginal = 'yes' })
  await expect(page.locator('.save-status')).toContainText('自动存档已同步')
  await button('暂停时间').click()
  await expect.poll(async () => (await saved(page)).state.speed).toBe(0)
  const checkpoint = await saved(page)
  await page.screenshot({ path: 'test-results/valley-zh-CN.png' })
  await button('Pixel City Life 主菜单').click()
  await expect(button('继续探索', modal())).toBeVisible()
  await setLanguage('en-US', modalLocale())
  await expect(button('Continue exploring', modal())).toBeVisible()
  await close()
  await button('Settings').click()
  await setLanguage('zh-CN', modalLocale())
  await expect(modal()).toHaveAttribute('aria-label', '游戏设置')
  await expect(modal().getByRole('slider', { name: /音乐/ })).toBeVisible()
  await button('关闭', modal()).click()
  const panels = [
    [page.locator('.belt-bag'), '背包', '芜菁种子'],
    [page.locator('.belt-build'), '建筑蓝图', '河谷医院'],
    [button('城镇大厅'), '城镇大厅', '诺拉·里德'],
    [button('城镇账本'), '城镇账本', '每日结算'],
    [button('日志'), '河谷日志', '开垦 3 块耕地'],
    [button('打开世界地图'), '河谷勘测图', '地图种子'],
    [button('游玩指南'), '游玩指南', '方向键'],
    [button('存档'), '存档管理', '空槽位'],
  ]
  for (const [open, title, copy] of panels) {
    await open.click()
    await expect(modal()).toHaveAttribute('aria-label', title)
    await expect(modal()).toContainText(copy)
    await checkWidth()
    await button('关闭', modal()).click()
  }
  await setLanguage('en-US')
  await expect(page.getByRole('heading', { name: 'Foxglove Valley' })).toBeVisible()
  await expect(page.locator('.world-canvas canvas')).toHaveAttribute('data-i18n-original', 'yes')
  assert.deepEqual((await saved(page)).state, checkpoint.state)
  await expect(page.locator('.save-status')).toContainText('Autosave up to date')
  assert.equal(checkpoint.state.gold, 5000)
  await expect(button('Pause time')).toHaveAttribute('aria-pressed', 'true')
  await page.screenshot({ path: 'test-results/v0.1.2-day-en.png' })
  console.log('PASS · Chinese by default, live switches from all three requested entrances, localized HUD and main panels, unchanged canvas and save')

  const clockMinute = async () => {
    const [hour, minute, period] = (await page.locator('.map-time strong').innerText()).trim().split(/[:\s]+/)
    return (Number(hour) % 12 + (period === 'PM' ? 12 : 0)) * 60 + Number(minute)
  }
  const measured = []
  for (const [speed, name] of [[1, 'Normal speed'], [2, '2 times speed'], [4, '4 times speed']]) {
    await button(name).click()
    await expect(page.locator('.clock-state')).toContainText(speed + '×')
    const before = await clockMinute()
    await sleep(1500)
    measured.push((await clockMinute()) - before)
  }
  assert.ok(measured[0] >= 3 && measured[1] > measured[0] && measured[2] > measured[1], JSON.stringify(measured))
  await page.keyboard.press('Space')
  await expect(page.locator('.clock-state')).toContainText('Time paused')
  const stoppedAt = await clockMinute()
  await page.locator('.belt-bag').click()
  await expect(modal()).toHaveAttribute('aria-label', 'Backpack')
  await close()
  await sleep(900)
  assert.equal(await clockMinute(), stoppedAt)
  await button('Pause time').focus()
  await page.keyboard.press('Space')
  await expect(button('4 times speed')).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(clockMinute).toBeGreaterThan(stoppedAt)
  await button('Pause time').click()
  console.log('PASS · real time advances at 1×, 2× and 4× (' + measured.join('/') + ' simulated minutes), pause and Space resume preserve speed')

  const questPixel = () => page.locator('.minimap-card canvas').evaluate(canvas => {
    const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data
    for (let i = 0; i < pixels.length; i += 4) if (pixels[i] === 237 && pixels[i + 1] === 184 && pixels[i + 2] === 110) return true
    return false
  })
  await expect.poll(questPixel).toBe(true)
  await button('Journal').click()
  await button('Stop tracking', modal()).click()
  await expect.poll(questPixel).toBe(false)
  await button('Putting Down Roots', modal()).click()
  await expect.poll(questPixel).toBe(true)
  await button('Locate on map', modal()).click()
  await expect(modal()).toHaveAttribute('aria-label', 'Valley Survey')
  await expect(modal()).toContainText('Starter garden')
  await close()
  console.log('PASS · quest tracking, game target, minimap pixel marker, locate and untrack')
  const worldCanvas = page.locator('.world-canvas canvas')
  const atTile = async (x, y, player = { x: 63.5, y: 63.75 }) => {
    const frame = await worldCanvas.boundingBox()
    const zoom = Math.min(2.35, Math.max(1.25, frame.width / 430))
    const worldPixelX = (x + .5) * 16 - Math.round(player.x * 16)
    const worldPixelY = (y + .5) * 16 - Math.round(player.y * 16)
    await page.mouse.click(frame.x + frame.width / 2 + worldPixelX * zoom, frame.y + frame.height / 2 + worldPixelY * zoom)
  }
  const beforeCommission = await saved(page)
  const openBuild = () => page.locator('.belt-build').click()
  await openBuild()
  await expect(modal().getByRole('heading', { name: 'Blueprints' })).toBeVisible()
  await modal().getByRole('button', { name: /^Wood Cottage/ }).click()
  await expect(page.locator('.map-mode')).toContainText('Placing Wood Cottage')
  await atTile(73, 57)
  await toast('is water')
  await expect.poll(() => page.evaluate(() => [...window.canvasWords].some(line => line.includes('is water')))).toBe(true)
  await setLanguage('zh-CN')
  await expect(page.locator('.map-mode')).toContainText('正在放置木屋')
  await expect.poll(() => page.evaluate(() => [...window.canvasWords].some(line => line.includes('水域')))).toBe(true)
  await setLanguage('en-US')
  await atTile(64, 64)
  const finishCommission = async () => {
    await page.evaluate(async () => {
      const session=document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('valley')
      const v=session.valley
      const site=v.state.buildings.at(-1)
      if (!site.construction) throw Error('Expected a commissioned project')
      v.setSpeed(1)
      for (let i=0;i<2200 && site.construction;i++) v.tick(235)
      if(site.construction) throw Error('Project did not finish')
      v.setSpeed(0)
      session.refresh()
      await session.save()
    })
  }
  await toast('Commissioned Wood Cottage')
  await finishCommission()
  await expect.poll(async () => (await saved(page)).state.buildings.length).toBe(checkpoint.state.buildings.length+1)
  await openBuild()
  await button('Manage buildings', modal()).click()
  await atTile(64, 64)
  await modal().getByRole('button', { name: /^Upgrade ·/ }).click()
  await expect(button('Confirm upgrade', modal())).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(button('Confirm upgrade', modal())).toHaveCount(0)
  await modal().getByRole('button', { name: /^Upgrade ·/ }).click()
  await button('Confirm upgrade', modal()).click()
  await toast('Commissioned Wood Cottage')
  await finishCommission()
  await expect(modal().locator('.dialogue-profile')).toContainText('Level 2')
  await button('Remove building', modal()).click()
  await button('Confirm demolition', modal()).click()
  await toast('removed')
  await expect.poll(async () => (await saved(page)).state.buildings.length).toBe(checkpoint.state.buildings.length)
  await page.keyboard.press('Escape')
  console.log('PASS · new settlement, canvas, collision preview, place, upgrade and demolish')

  // The farming scenario uses the first scheduled rain on day two.
  await page.evaluate(async archive => {
    const session=document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('valley')
    if (!(await session.importSave(1, archive)).ok) throw Error('Cannot restore starting day')
  }, beforeCommission)
  await expect(worldCanvas).toBeVisible()
  const beds = [[62, 63], [64, 63], [65, 63]]
  await page.keyboard.press('2')
  await expect(page.locator('.tool-name strong')).toHaveText('Hoe')
  for (const [x, y] of beds) { await atTile(x, y); await toast('Tilled a garden bed') }
  await page.keyboard.press('3')
  for (const [x, y] of beds) { await atTile(x, y); await toast('Planted Turnip') }
  await button('Journal').click()
  await expect(modal().getByRole('heading', { name: 'Putting Down Roots' })).toBeVisible()
  await modal().getByRole('button', { name: /Claim reward · 180g/ }).click()
  await toast('Completed: Putting Down Roots')
  await expect(modal().getByRole('heading', { name: 'The First Basket' })).toBeVisible()
  await close()
  const waterBeds = async () => {
    await page.keyboard.press('4')
    for (const [x, y] of beds) await atTile(x, y)
  }
  const endDay = async () => {
    await button('Field guide').click()
    await button('End the day', modal()).click()
    const sleepButton = button('Sleep until morning', modal())
    await expect(sleepButton).toBeDisabled()
    await modal().getByRole('button', { name: /^Resume / }).click()
    await button('Sleep until morning', modal()).click()
    await button('Pause time').click()
  }
  await waterBeds()
  await endDay()
  await expect(page.locator('.map-time')).toContainText('Day 2')
  await page.locator('.news-link').click()
  await expect(modal().locator('.quest-entry').first()).toBeVisible()
  await modal().locator('.choice-list button').last().click()
  await expect(modal().locator('.notice').first()).toBeVisible()
  await setLanguage('zh-CN', modalLocale())
  await expect(modal()).toContainText('雨落屋檐')
  await expect(modal().locator('.notice').first()).toContainText('今天就让雨水帮你浇地')
  await expect(modal().locator('.event-history')).toContainText('河谷纪事')
  await setLanguage('en-US', modalLocale())
  await close()
  await waterBeds()
  await endDay()
  await expect(page.locator('.map-time')).toContainText('Day 3')
  await page.keyboard.press('5')
  for (const [x, y] of beds) { await atTile(x, y); await toast('Harvested 3') }
  await expect.poll(async () => (await saved(page)).state.bag.turnip).toBe(9)
  await button('Town ledger').click()
  await expect(modal().getByRole('img', { name: 'Daily income and expenses chart' })).toBeVisible()
  await button('Resources', modal()).click()
  await expect(modal().getByRole('img', { name: 'Daily resource stock chart' })).toBeVisible()
  await setLanguage('zh-CN', modalLocale())
  await expect(modal().getByRole('img', { name: '每日资源库存图' })).toBeVisible()
  await expect(modal()).toContainText('日变化')
  await setLanguage('en-US', modalLocale())
  await close()
  console.log('PASS · till, plant, water, harvest, quest rewards, day change, finance and event choices')

  await page.keyboard.press('1')
  await page.keyboard.down('d')
  try {
    await expect(page.locator('.interaction-hint')).toContainText('Nora Reed')
  } finally { await page.keyboard.up('d') }
  await page.keyboard.press('e')
  await expect(modal()).toHaveAttribute('aria-label', 'Nora Reed')
  await modal().getByRole('button', { name: /market to serve everyone/ }).click()
  await expect(modal().locator('blockquote')).toContainText('small purchases')
  await setLanguage('zh-CN', modalLocale())
  await expect(modal()).toHaveAttribute('aria-label', '诺拉·里德')
  await expect(modal().locator('blockquote')).toContainText('小买卖')
  await expect(modal()).toContainText('杂货店主')
  await setLanguage('en-US', modalLocale())
  await button('Accept quest', modal()).click()
  await toast('Counter Service')
  await expect(modal()).toContainText('Trade 6 items')
  await expect(modal()).toContainText('Rewards')
  await expect(button('View quest progress', modal())).toBeVisible()
  await button('Browse the market', modal()).click()
  await expect(modal()).toHaveAttribute('aria-label', 'Valley Market')
  await setLanguage('zh-CN', modalLocale())
  await expect(modal().getByRole('searchbox', { name: '筛选商品' })).toBeVisible()
  await expect(modal()).toContainText('芜菁种子')
  await setLanguage('en-US', modalLocale())
  await modal().getByRole('button', { name: 'sell', exact: true }).click()
  await modal().getByRole('searchbox').fill('Turnip')
  await modal().getByRole('spinbutton', { name: 'Quantity' }).fill('5')
  await modal().locator('.market-list article').filter({ has: page.getByText('Turnip', { exact: true }) }).getByRole('button').click()
  await toast('Sold 5 × Turnip')
  await modal().getByRole('spinbutton', { name: 'Quantity' }).fill('1')
  await modal().locator('.market-list article').filter({ has: page.getByText('Turnip', { exact: true }) }).getByRole('button').click()
  await toast('Sold 1 × Turnip')
  await close()
  await expect(page.locator('.quest-preview')).toContainText('Ready to turn in')
  if (!(await page.locator('.interaction-hint').filter({ hasText: 'Nora Reed' }).isVisible())) {
    await page.keyboard.down('a')
    try { await expect(page.locator('.interaction-hint')).toContainText('Nora Reed') }
    finally { await page.keyboard.up('a') }
  }
  await page.keyboard.press('e')
  await button('Turn in and claim reward', modal()).click()
  await toast('Completed: Counter Service')
  await expect(button('Turn in and claim reward', modal())).toHaveCount(0)
  await close()
  await button('Valley inbox').click()
  await expect(modal()).toContainText('Completed Counter Service')
  await expect(modal()).toContainText('Completed Putting Down Roots')
  await close()
  await button('Open world map').click()
  await expect(modal().locator('canvas')).toBeVisible()
  await close()
  console.log('PASS · movement, keyboard interaction, NPC branch, side quest, selling and world map')

  await button('Settings').click()
  await modal().getByRole('slider', { name: /music/i }).fill('0.20')
  await button('Open content workshop', modal()).click()
  await expect(modal()).toHaveAttribute('aria-label', 'Content Workshop')
  const json = modal().getByLabel('Entry JSON')
  const cottage = JSON.parse(await json.inputValue())
  cottage.description = 'Timber home with river views.'
  await json.fill(JSON.stringify({ ...cottage, width: 0 }))
  await button('Stage entry', modal()).click()
  await expect(modal().locator('.validation')).toContainText('invalid width')
  await json.fill(JSON.stringify(cottage))
  await button('Stage entry', modal()).click()
  await button('Edit translations', modal()).click()
  await modal().locator('.editor-translation select').selectOption('zh-CN')
  await setLanguage('zh-CN', modalLocale())
  const customDescription = '能望见河景的木屋。'
  await modal().getByLabel('译文 JSON').fill(JSON.stringify({ description: customDescription }))
  await button('暂存译文', modal()).click()
  await expect(modal().locator('.editor-preview')).toContainText(customDescription)
  await setLanguage('en-US', modalLocale())
  await button('Validate & apply', modal()).click()
  await toast('Content applied')
  await close()
  await page.keyboard.press('6')
  await button('Saves').click()
  await button('Save current', modal()).click()
  await toast('Saved to slot 1')
  const download = page.waitForEvent('download')
  await button('Export current', modal()).click()
  const archive = JSON.parse(await readFile(await (await download).path(), 'utf8'))
  assert.equal(archive.version, 11)
  assert.equal(archive.state.content.buildings.find(b => b.id === 'cottage').description, cottage.description)
  assert.equal(archive.state.content.translations['zh-CN']['buildings.cottage.description'], customDescription)
  assert.equal(archive.state.locale, undefined)
  assert.equal(archive.state.equippedTool, 'axe')
  await close()
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en-US')
  await expect(page.locator('.save-status')).toContainText('Progress restored')
  await expect(page.locator('.tool-name strong')).toHaveText('Axe')
  await expect(page.locator('.map-time')).toContainText('Day 3')
  assert.equal((await saved(page)).state.bag.turnip, 3)
  await button('Saves').click()
  await modal().getByRole('button', { name: /02 Empty slot/ }).click()
  await modal().getByLabel('Settlement name').press('Space')
  await expect(modal().getByLabel('Settlement name')).toHaveValue(' ')
  await modal().getByLabel('Settlement name').fill('Alder Ferry')
  await modal().getByLabel('Map seed').fill('alder-ferry-browser')
  await button('New game', modal()).click()
  await button('Skip prologue').click()
  await expect(page.getByRole('heading', { name: 'Alder Ferry' })).toBeVisible()
  await expect(page.locator('.map-time')).toContainText('Day 1')
  await button('Saves').click()
  await modal().getByRole('button', { name: /03 Empty slot/ }).click()
  await modal().locator('input[type=file]').setInputFiles({ name: 'unsupported.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ version: 99 })) })
  await toast('made with a newer version')
  await expect(page.getByRole('heading', { name: 'Alder Ferry' })).toBeVisible()
  await modal().locator('input[type=file]').setInputFiles({ name: 'save.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({
    ...archive, state: { ...archive.state, day: 28, minute: 1439, speed: 0 },
  })) })
  await toast('Saved to slot 3')
  await expect(modal()).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Foxglove Valley' })).toBeVisible()
  await expect(page.locator('.map-time')).toContainText('Day 28')
  await endDay()
  await expect(page.locator('.map-time')).toContainText('SUMMER')
  await expect(page.locator('.map-time')).toContainText('Day 1')
  await button('Saves').click()
  await modal().getByRole('button', { name: /02 Alder Ferry/ }).click()
  await button('Delete slot', modal()).click()
  await button('Confirm', modal()).click()
  await expect(modal().getByRole('button', { name: /02 Empty slot/ })).toBeVisible()
  await modal().getByRole('button', { name: /01 Foxglove Valley/ }).click()
  await button('Continue', modal()).click()
  await expect(page.locator('.map-time')).toContainText('SPRING')
  assert.equal((await saved(page, 1)).state.day, 3)
  assert.equal((await saved(page, 2)), undefined)
  console.log('PASS · content editor validation, manual save, JSON round trip, refresh, multiple slots, season and deletion')

  for (const language of ['zh-CN', 'en-US']) {
    await setLanguage(language)
    for (const viewport of [{ width: 1024, height: 768 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(viewport)
      await expect(worldCanvas).toBeVisible()
      await checkWidth()
      await openBuild()
      await checkWidth()
      await button(language === 'zh-CN' ? '关闭' : 'Close', modal()).click()
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await button('Hide sidebar').click()
  await expect(page.locator('.side-rail')).toBeHidden()
  await button('Show sidebar').click()
  await expect(page.locator('.side-rail')).toBeVisible()
  await button('Settings').click()
  await expect(modal().getByRole('heading', { name: 'Settings' })).toBeVisible()
  const fps = Number((await modal().getByText(/^[0-9]+ FPS$/).innerText()).split(' ')[0])
  await modal().getByLabel('Ambient effects').selectOption('lite')
  await expect(modal().getByLabel('Ambient effects')).toHaveValue('lite')
  await modal().getByLabel('Ambient effects').selectOption('detailed')
  if (await page.evaluate(() => document.fullscreenEnabled)) {
    await button('Toggle fullscreen', modal()).click()
    await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true)
    await button('Toggle fullscreen', modal()).click()
    await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(false)
  }
  await close()
  await expect.poll(() => audioResponses.size).toBeGreaterThanOrEqual(3)
  assert.deepEqual(errors, [])
  assert.deepEqual(networkErrors, [])
  assert.deepEqual(externalRequests, [])
  console.log('PASS · desktop resize, fullscreen, local audio, no browser errors or external requests (' + fps + ' FPS displayed on this run)')

  if (process.env.PCL_LEGACY_SAVE) {
    const original = JSON.parse(await readFile(process.env.PCL_LEGACY_SAVE, 'utf8'))
    const legacy = await browser.newPage()
    await legacy.goto(base)
    await legacy.locator('.world-canvas canvas').waitFor()
    await legacy.evaluate(row => new Promise((resolve, reject) => {
      const request = indexedDB.open('pixel-city-life', 1)
      request.onerror = () => reject(request.error)
      request.onsuccess = () => {
        const db = request.result
        const tx = db.transaction('slots', 'readwrite')
        tx.objectStore('slots').put({ ...row, slot: 2 })
        tx.onerror = () => reject(tx.error)
        tx.oncomplete = () => { db.close(); localStorage.setItem('pcl-slot', '2'); resolve() }
      }
    }), original)
    await legacy.reload()
    await expect(legacy.locator('.save-status')).toContainText('已恢复进度')
    await expect(legacy.locator('.map-time')).toContainText('第2天')
    await expect(legacy.locator('.tool-name strong')).toHaveText('斧头')
    await legacy.locator('.news-link').click()
    await expect(legacy.locator('.event-history')).toContainText('雨落屋檐')
    await legacy.getByRole('dialog').locator('.locale-picker select').selectOption('en-US')
    await expect(legacy.locator('.event-history')).toContainText('Rain on the Roof')
    await button('Close', legacy.getByRole('dialog')).click()
    await legacy.reload()
    await expect(legacy.locator('html')).toHaveAttribute('lang', 'en-US')
    await expect(legacy.locator('.save-status')).toContainText('Progress restored')
    await expect(legacy.locator('.tutorial-strip')).toHaveCount(0)
    await button('Saves', legacy).click()
    await button('Save current', legacy.getByRole('dialog')).click()
    await expect.poll(async () => (await saved(legacy, 2)).version).toBe(11)
    const migrated = (await saved(legacy, 2)).state
    assert.equal(migrated.population, Math.max(original.state.population, original.state.content.npcs.length))
    assert.equal(Object.keys(migrated.residents).length, migrated.population)
    for (const key of Object.keys(original.state).filter(key => !['content', 'population'].includes(key))) assert.deepEqual(migrated[key], original.state[key], 'legacy ' + key)
    for (const [category, entries] of Object.entries(original.state.content)) {
      if (Array.isArray(entries)) for (const entry of entries) assert.deepEqual(migrated.content[category].find(value => value.id === entry.id), entry, 'legacy ' + category + ' ' + entry.id)
      else assert.deepEqual(migrated.content[category], entries, 'legacy ' + category)
    }
    assert.equal(migrated.worldVersion, 1)
    assert.ok(migrated.content.buildings.some(def => def.id === 'well'))
    assert.equal(migrated.tutorial.status, 'skipped')
    await legacy.close()
    console.log('PASS · original v0.1.0 IndexedDB save and historical events survive switching and reload with their original progress and G1 geography')
  }
  await page.close()
  await fieldTrip(browser, base, Number(process.env.PCL_SOAK_SECONDS ?? 0))
} catch (error) {
  const firstContext = browser?.contexts()[0]
  if (firstContext?.pages()[0]) await firstContext.pages()[0].screenshot({ path: 'test-results/browser-failure.png' }).catch(() => {})
  throw error
} finally {
  await browser?.close()
  server?.kill()
}
