import { chromium } from 'playwright'
import { preview } from 'vite'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'

await mkdir('artifacts', { recursive: true })
const server = await preview({ preview: { port: 4193, host: '127.0.0.1', strictPort: true } })
const launch = (canvas = false) =>
  chromium.launch({ args: [canvas ? '--disable-webgl' : '--enable-unsafe-swiftshader'] })
const errors = []
async function exercise(browser, width, height, touch, fallback = false) {
  const context = await browser.newContext({
    viewport: { width, height },
    hasTouch: touch,
    isMobile: touch,
    deviceScaleFactor: touch && width < 1000 ? 2 : 1,
    serviceWorkers: fallback ? 'block' : 'allow',
  })
  const page = await context.newPage()
  page.setDefaultTimeout(8000)
  page.on('pageerror', (e) => {
    console.error(e)
    errors.push(e.message)
  })
  const label = width + (touch ? '-touch' : '-mouse') + (fallback ? '-fallback' : '')
  const snap = (name) => page.screenshot({ scale: 'css', path: 'artifacts/' + label + '-' + name + '.png' })
  const visible = (selector) => page.locator('#' + selector).waitFor({ state: 'visible' })
  const click = (id) => (touch ? page.tap('#' + id) : page.click('#' + id))
  const cdp = await context.newCDPSession(page)
  const swipe = async (x1, y1, x2, y2) => {
    const scale = Math.min(width, height) / 1000
    const pt = (x, y) => ({ x: width / 2 + (x - 500) * scale, y: height / 2 + (y - 500) * scale })
    const a = pt(x1, y1),
      b = pt(x2, y2)
    if (touch) {
      for (const [type, touchPoints] of [
        ['touchStart', [a]],
        ['touchMove', [b]],
        ['touchEnd', []],
      ])
        await cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
    } else {
      await page.mouse.move(a.x, a.y)
      await page.mouse.down()
      await page.mouse.move(b.x, b.y)
      await page.mouse.up()
    }
  }
  let failed = 0
  if (fallback)
    await page.route('**/audio/*.mp3', (r) => {
      failed++
      return r.abort()
    })
  try {
    const requested = !fallback && !touch && width === 844
    await page.goto('http://127.0.0.1:4193/?seed=51' + (requested ? '&renderer=webgl' : ''), {
      waitUntil: 'networkidle',
    })
    await page.waitForSelector('#surface canvas')
    const renderer = await page.evaluate(() =>
      document.querySelector('#surface canvas').getContext('2d') ? 'Canvas' : 'WebGL',
    )
    if (fallback) assert.equal(renderer, 'Canvas')
    if (requested) assert.equal(renderer, 'WebGL')
    console.log(label, renderer)
    await snap('title')
    await click('help')
    await visible('how')
    await snap('guide')
    await page.click('#how .close')
    await click('options')
    await page.check('#motion')
    await page.uncheck('#motion')
    await page.click('#settings .close')
    await click('mute')
    await page.evaluate(() => {
      window.trace = []
      for (const name of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'click']) {
        document.addEventListener(
          name,
          (e) =>
            window.trace.push([
              name,
              e.pointerId,
              e.target.id,
              e.clientX,
              e.clientY,
              Math.round(e.timeStamp),
            ]),
          true,
        )
      }
    })
    await click('play')
    await visible('hud')
    await swipe(505, 310, 685, 310)
    await page.waitForFunction(() => document.getElementById('score').textContent === '1')
    await snap('split')
    await page.waitForTimeout(930)
    await snap('second')
    await visible('over')
    assert.match(await page.innerText('#record'), /Kills\s+1.*Best\s+1/)
    if (!touch) await snap('over')
    await page.waitForTimeout(420)
    if (touch) await click('retry')
    else await page.keyboard.press('r')
    await visible('hud')
    await page.waitForFunction(() => document.getElementById('score').textContent === '0')
    if (touch) {
      await page.setViewportSize({ width: height, height: width })
      await visible('pauseMenu')
      await page.waitForTimeout(340)
      await snap('rotated')
      await page.setViewportSize({ width, height })
      await page.waitForTimeout(300)
      await click('resume')
    } else {
      await page.keyboard.press('p')
      await visible('pauseMenu')
      await page.keyboard.press('Escape')
    }
    await visible('hud')
    await page.evaluate(() => window.dispatchEvent(new Event('blur')))
    await visible('pauseMenu')
    await click('leave')
    if (fallback) assert.ok(failed >= 8)
    else {
      await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller))
      await context.setOffline(true)
      await page.reload({ waitUntil: 'networkidle' })
      await page.waitForSelector('#surface canvas')
      const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('inkblade.settings')))
      assert.equal(stored.best, 1)
      assert.equal(stored.mute, true)
      await click('play')
      await visible('hud')
      await snap('offline')
      await visible('over')
    }
    console.log('pass', label)
  } catch (e) {
    console.error(await page.evaluate(() => window.trace))
    await snap('failure')
    throw e
  } finally {
    await context.close()
  }
}
// Replay a late block under a fixed browser clock to capture the short contact pose.
async function recordedDuel(browser) {
  const p = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  p.on('pageerror', (e) => errors.push(e.message))
  await p.addInitScript(() => {
    let now = undefined
    const realTime = performance.now.bind(performance)
    window.advance = (t) => (now = t)
    performance.now = () => now ?? realTime()
    for (const name of ['pointerdown', 'pointermove', 'pointerup']) {
      addEventListener(
        name,
        (e) => {
          if (now !== undefined) {
            Object.defineProperty(e, 'timeStamp', { value: now })
            Object.defineProperty(e, 'getCoalescedEvents', { value: () => [] })
          }
        },
        true,
      )
    }
  })
  await p.goto('http://127.0.0.1:4193/?seed=235', { waitUntil: 'networkidle' })
  await p.waitForTimeout(1000)
  const at = async (ms) => {
    await p.evaluate((ms) => window.advance(ms + 10000), ms)
    await p.waitForTimeout(110)
  }
  const shot = async (name) => p.screenshot({ path: 'artifacts/' + name + '.png' })
  const swipe = async (x, y, x2, y2) => {
    await p.mouse.move(299 + x * 0.768, y * 0.768)
    await p.mouse.down()
    await p.mouse.move(299 + x2 * 0.768, y2 * 0.768)
    await p.mouse.up()
  }
  await at(0)
  await p.click('#play')
  await at(90)
  await shot('ready')
  await at(1160)
  await swipe(215, 370, 810, 746)
  await at(1189)
  await shot('parry')
  await at(1350)
  await shot('exposed')
  await swipe(410, 577, 713, 512)
  await at(1400)
  await shot('finishing')

  assert.equal(await p.locator('#score').textContent(), '1')

  await p.close()
  console.log('pass late parry and fresh counter')
}
try {
  const browser = await launch()
  try {
    await recordedDuel(browser)
    for (const [w, h] of [
      [390, 844],
      [844, 390],
      [1366, 768],
    ]) {
      for (const touch of [true, false]) await exercise(browser, w, h, touch)
    }
  } finally {
    await browser.close()
  }
  const fallback = await launch(true)
  try {
    await exercise(fallback, 1366, 768, false, true)
  } finally {
    await fallback.close()
  }
  assert.deepEqual(errors, [])
} finally {
  server.httpServer.closeAllConnections()
  server.httpServer.close()
}
