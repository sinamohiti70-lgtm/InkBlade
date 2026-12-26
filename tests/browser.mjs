import { chromium } from 'playwright'
import { preview } from 'vite'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'

await mkdir('artifacts', { recursive: true })
const base = '/InkBlade/'
const site = 'http://127.0.0.1:4193' + base
const server = await preview({ base, preview: { port: 4193, host: '127.0.0.1', strictPort: true } })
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
    // This seed misses its first emergency defense. The separate
    // fixed-clock replay also covers a successful mid-swing interception.
    await page.goto(site + '?seed=10' + (requested ? '&renderer=webgl' : ''), {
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
    assert.equal(await page.isChecked('#showAttackBar'), true)
    await click('single')
    await click('nextFoe')
    await visible('picker')
    await snap('picker')
    assert.equal(await page.textContent('#foeName'), 'Ronin')
    await click('fight')
    await visible('vitality')
    assert.equal(await page.textContent('#opponent'), 'Ronin')
    assert.equal(await page.locator('#healthBar .full').count(), 4)
    await snap('single')
    await click('pause')
    await click('leave')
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
    await visible('drawFirst')
    assert.equal(await page.isVisible('#vitality'), false)
    await swipe(60, 175, 165, 175)
    // Attack as the opponent raises the blade.
    await page.waitForTimeout(1020)
    await swipe(325, 550, 640, 550)
    await page.waitForFunction(() => document.getElementById('score').textContent === '1')
    await snap('split')
    await visible('drawFirst')
    await snap('second')
    await swipe(60, 175, 165, 175)
    await visible('attackBar')
    await snap('attack')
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
    await click('showAttackBar')
    assert.equal(await page.isChecked('#showAttackBar'), false)
    if (fallback) assert.ok(failed >= 8)
    else {
      await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller))
      assert.equal(await page.evaluate(async () => (await navigator.serviceWorker.ready).scope), site)
      await context.setOffline(true)
      await page.reload({ waitUntil: 'networkidle' })
      await page.waitForSelector('#surface canvas')
      const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('inkblade.settings')))
      assert.equal(stored.best, 1)
      assert.equal(stored.mute, true)
      assert.equal(stored.attackBar, false)
      assert.equal(await page.isChecked('#showAttackBar'), false)
      await click('play')
      await visible('drawFirst')
      await snap('offline')
      await swipe(60, 175, 165, 175)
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
  await p.goto(site + '?seed=235', { waitUntil: 'networkidle' })
  await p.waitForTimeout(1000)
  let epoch = 10000
  const at = async (ms) => {
    await p.evaluate((t) => window.advance(t), ms + epoch)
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
  const bar = p.locator('#attackBar')
  await at(4000)
  epoch += 4000
  assert.equal(await p.locator('#drawFirst').isVisible(), true)
  assert.equal(await bar.isVisible(), false)
  await shot('ready')
  await swipe(505, 310, 685, 310)
  await at(319)
  await shot('guard')
  await at(550)
  assert.equal(await p.locator('#score').textContent(), '0')
  await at(1500)
  assert.equal(await bar.isVisible(), false)
  await shot('raised')
  await at(1600)
  assert.equal(await bar.isVisible(), true)
  assert.equal(await bar.getAttribute('aria-valuenow'), '8')
  await at(1960)
  assert.equal(await bar.getAttribute('aria-valuenow'), '63')
  await shot('swing')
  await at(2150)
  assert.equal(await bar.getAttribute('aria-valuenow'), '92')
  assert.equal(await bar.evaluate((el) => el.classList.contains('perfect')), true)
  await shot('timing')
  await swipe(215, 370, 810, 746)
  await at(2179)
  assert.equal(await bar.isVisible(), false)
  await shot('parry')
  await at(2450)
  await shot('exposed')
  await swipe(410, 577, 713, 512)
  await at(2720)
  assert.equal(await p.locator('#score').textContent(), '0')
  await at(2850)
  await shot('finishing')

  assert.equal(await p.locator('#score').textContent(), '1')

  await p.keyboard.press('p')
  await p.click('#leave')
  await at(3000)
  await p.click('#play')
  await swipe(60, 175, 165, 175)
  await at(4620)
  assert.equal(await bar.isVisible(), true)
  await swipe(110, 886, 330, 886)
  await at(4890)
  assert.equal(await bar.isVisible(), false)
  await shot('low-guard')
  await at(5240)
  // The low block must cancel the old 2200 ms deadline and the delayed strike.
  assert.equal(await p.locator('#score').textContent(), '0')
  assert.equal(await p.locator('#hud').isVisible(), true)
  await at(5900)
  assert.equal(await bar.isVisible(), true)
  await at(6500)
  assert.equal(await p.locator('#over').isVisible(), false)
  await shot('screen-cut')
  await at(7100)
  assert.equal(await p.locator('#over').isVisible(), true)
  await p.click('#back')
  await p.click('#showAttackBar')
  await at(7200)
  await p.click('#play')
  await swipe(60, 175, 165, 175)
  await at(8890)
  assert.equal(await bar.isVisible(), false)
  assert.equal(await p.locator('#drawFirst').isVisible(), false)
  await at(9500)
  assert.equal(await p.isVisible('#over'), false)
  await at(10150)
  assert.equal(await p.locator('#over').isVisible(), true)
  await p.click('#back')
  await p.click('#showAttackBar')
  await p.click('#single')
  await p.keyboard.press('ArrowLeft')
  assert.equal(await p.textContent('#foeName'), 'Master')
  await p.click('#roster button[aria-label="Apprentice"]')
  await at(10500)
  epoch += 10500
  await p.click('#fight')
  await swipe(60, 175, 165, 175)
  // Four parries and fresh cuts, using only player input against this seed.
  const exchanges = [
    [2117, [376, 656, 325, 521], 2358, [306, 403, 546, 303]],
    [5108, [487, 647, 352, 597], 5350, [458, 529, 626, 613]],
    [8117, [631, 596, 495, 645], 8358, [251, 768, 411, 698]],
    [11158, [626, 312, 676, 447], 11400, [600, 509, 350, 637]],
  ]
  for (const [i, [parry, cross, cut, slash]] of exchanges.entries()) {
    await at(parry)
    assert.equal(await bar.isVisible(), true)
    await swipe(...cross)
    await at(cut)
    await swipe(...slash)
    await at(cut + 300)
    assert.equal(await p.locator('#healthBar .full').count(), 4 - i)
    await at(cut + 465)
    assert.equal(await p.locator('#healthBar .full').count(), 3 - i)
    if (i < 3) await at(cut + 1020)
    await shot('single-cut-' + (i + 1))
  }
  await at(13200)
  assert.equal(await p.textContent('#outcome'), 'Victory')
  assert.equal(await p.isVisible('#over'), true)
  await shot('victory')
  await at(14000)
  await p.click('#retry')
  await at(16500)
  assert.equal(await p.textContent('#opponent'), 'Apprentice')
  assert.equal(await p.locator('#healthBar .full').count(), 4)
  await swipe(60, 175, 165, 175)
  await at(19000)
  await shot('single-screen-cut')
  await at(19500)
  assert.equal(await p.textContent('#outcome'), 'Defeated')
  await p.click('#changeFoe')
  await p.click('#prevFoe')
  assert.equal(await p.textContent('#foeName'), 'Master')
  await p.click('#cancelPick')
  assert.equal(await p.isVisible('#menu'), true)
  await p.close()
  console.log(
    'pass waiting, timing bar, guards, counters, single duel, victory, rematch and opponent selection',
  )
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
