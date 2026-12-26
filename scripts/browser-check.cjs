'use strict'

const assert = require('node:assert/strict')
const { once } = require('node:events')
const { spawn } = require('node:child_process')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const createServer = require('./serve.cjs')
const build = require('./build.cjs')

const root = path.resolve(__dirname, '..')
const chrome = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function until(callback, label, timeout = 10000) {
  const end = Date.now() + timeout
  while (Date.now() <= end) {
    const result = await callback()
    if (result) return result
    await delay(100)
  }
  throw new Error('Timed out: ' + label)
}

async function protocol(wsUrl) {
  const socket = new WebSocket(wsUrl)
  await once(socket, 'open')
  const pending = new Map()
  const errors = []
  let count = 0
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data)
    if (message.method === 'Runtime.exceptionThrown') {
      errors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text)
    }
    if (pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id)
      pending.delete(message.id)
      if (message.error) reject(new Error(message.error.message))
      else resolve(message.result)
    }
  })
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++count
    pending.set(id, { resolve, reject })
    socket.send(JSON.stringify({ id, method, params }))
  })
  return { send, close: () => socket.close(), errors }
}

async function exercise(send, webUrl, packagedHtml, capture) {
  await send('Page.enable')
  await send('Runtime.enable')
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: 'window.testNow = Date.now(); Date.now = () => window.testNow; Math.random = () => .2;',
  })
  const evalJs = async (expression) => {
    const out = await send('Runtime.evaluate', { expression, returnByValue: true })
    if (out.exceptionDetails) throw new Error(out.exceptionDetails.exception?.description || out.exceptionDetails.text)
    return out.result.value
  }
  const exists = (selector) => evalJs('!!document.querySelector(' + JSON.stringify(selector) + ')')
  const waitFor = (selector) => until(() => exists(selector), selector, 3500)
  const text = (selector) => evalJs('document.querySelector(' + JSON.stringify(selector) + ')?.textContent')
  const click = async (selector, check = '') => {
    await waitFor(selector)
    const clicked = await evalJs('(()=>{ const el=document.querySelector(' + JSON.stringify(selector) +
      '); if(!el || el.disabled || !el.getClientRects().length) return false; el.click(); return true; })()')
    assert.equal(clicked, true, 'accessible enabled control ' + selector)
    if (check) await waitFor(check)
  }
  async function tap(selector, check) {
    await waitFor(selector)
    const bounds = await evalJs('(()=>{ const el=document.querySelector(' + JSON.stringify(selector) +
      '); el.scrollIntoView({block:"center"}); const box=el.getBoundingClientRect(); return {x:box.x+box.width/2,y:box.y+box.height/2}; })()')
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [bounds] })
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await waitFor(check)
  }
  const save = (key) => evalJs('JSON.parse(localStorage.getItem(' + JSON.stringify(key) + '))')
  const preview = () => save('isle-preview-v1')
  const viewport = (width, height, mobile = false) => send('Emulation.setDeviceMetricsOverride', { width, height, mobile, deviceScaleFactor: 1 })
  const advance = async (milliseconds) => {
    await evalJs('window.testNow += ' + milliseconds)
    await delay(300)
  }
  async function screenshot(name) {
    await delay(350)
    const shot = await send('Page.captureScreenshot', { format: 'png', fromSurface: true })
    await fs.writeFile(path.join(root, 'deliverables', name), Buffer.from(shot.data, 'base64'))
  }

  await viewport(1440, 985)
  await send('Page.navigate', { url: webUrl })
  await waitFor('[data-hatch]')
  await until(() => evalJs("!!document.querySelector('.stage-art')?.width"), 'starter artwork')
  assert.match(await text('.hero h1'), /雾里有一枚蛋/)
  if (capture) await screenshot('试玩预览.png')

  await click('#preview', '[data-next-day]')
  await click('[data-hatch]', '[data-confirm-hatch]')
  await click('[data-confirm-hatch]', '[data-switch]')
  await click('[data-switch]', '[data-talk]')
  assert.match(await text('.hero h1'), /小灯/)
  await click('[data-rename]', '#pet-name')
  await evalJs("document.querySelector('#pet-name').value='守灯'")
  await click('[data-name-form] button')
  assert.match(await text('.hero h1'), /守灯/)
  await click('[data-talk]', '[data-topic=tired]')
  await click('[data-topic=tired]')
  assert.match(await text('dialog .quote'), /灯|光|坐/)
  await click('[data-close]')
  await click('[data-action=focus]', '[data-start]')
  await click('[data-duration="1"]')
  await click('[data-start]', '[data-timer=pause]')
  await advance(1000)
  await click('[data-timer=pause]', '[data-timer=resume]')
  const paused = await text('#timer')
  await advance(5000)
  assert.equal(await text('#timer'), paused)
  await click('[data-timer=resume]', '[data-timer=pause]')
  await advance(7000)
  await waitFor('[data-done=yes]')
  await click('[data-rating=short]')
  await click('[data-done=yes]', '[data-suggestion="0"]')
  assert.match(await text('.side-stack .quote'), /灯光.*1 次探索机会/)
  assert.equal(await exists('.side-stack [data-discover=focus]'), true)
  await click('[data-suggestion="0"]')
  assert.equal((await preview()).defaults.focus, 0)
  assert.equal((await preview()).tickets, 2)

  await click('[data-action=rest]', '[data-start]')
  await click('[data-start]', '[data-end-early]')
  await click('[data-end-early]', 'dialog[open] [data-review]')
  await click('dialog[open] [data-review]', '[data-start]')
  assert.equal((await preview()).tickets, 2)
  assert.equal((await preview()).reviews[0].done, false)

  await click('[data-next-day]')
  await click('[data-start]', '#timer')
  await advance(6000)
  await click('[data-done=yes]', '[data-start]')
  assert.equal((await preview()).tickets, 3)
  await click('[data-discover=rest]', '[data-place=rest][aria-pressed=true]')
  await click('[data-place=hidden]', '[data-explore]')
  assert.match(await text('.odds + p'), /21%/)
  await click('[data-choice=help]')
  await click('[data-explore]', 'dialog[open]')
  assert.match(await text('#dialog-title'), /进化/)
  assert.match(await text('dialog p'), /隐藏物种/)
  await click('dialog [data-hatch]', 'dialog [data-confirm-hatch]')
  await click('dialog [data-confirm-hatch]', 'dialog [data-switch]')
  await click('[data-close]')
  await click('[data-go=book]', '.pet-card')
  assert.equal((await preview()).pets.length, 2)
  assert.equal((await preview()).pets[1].species, 'cloud')

  await send('Page.reload')
  await waitFor('.hero h1')
  await until(async () => /守灯/.test(await text('.hero h1')), 'restored name')
  assert.match(await text('.hero-indicator'), /已进化/)
  assert.equal((await preview()).tickets, 2)
  if (capture) await screenshot('进化后的小窝.png')

  for (const width of [390, 320]) {
    await viewport(width, 844, true)
    await delay(220)
    assert.equal(await evalJs('document.documentElement.scrollWidth === window.innerWidth'), true, 'mobile no horizontal overflow at ' + width)
    assert.equal(await evalJs("Math.round(document.querySelector('nav').getBoundingClientRect().bottom) === innerHeight"), true)
  }

  await click('#preview', '[data-hatch]')
  assert.equal(await save('isle-local-v1'), null)
  if (capture) {
    await viewport(390, 844, true)
    await screenshot('手机试玩预览.png')
  }

  await viewport(390, 844, true)
  await send('Emulation.setTouchEmulationEnabled', { enabled: true })
  await send('Page.navigate', { url: pathToFileURL(packagedHtml).href })
  await tap('[data-hatch]', '[data-confirm-hatch]')
  await tap('dialog [data-confirm-hatch]', 'dialog [data-switch]')
  assert.match(await text('#dialog-title'), /破壳/)
  // Check the same static entry that is served from the project subdirectory on Pages.
  const entry = pathToFileURL(path.join(root, 'index.html'))
  entry.searchParams.set('preview', '1')
  await send('Page.navigate', { url: entry.href })
  await waitFor('[data-next-day]')
  assert.equal(await exists('[data-hatch]'), true)
  await click('#preview')
  assert.equal(await evalJs("document.getElementById('preview-tools').hidden"), true)
  console.log('Chrome 检查通过：静态入口、快速试玩直达、本地预览、独立 HTML、试玩隔离、孵化、昵称、对话、暂停、回顾与建议、隐藏、进化、刷新恢复、手机布局。')
}

async function run() {
  const output = build()
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'quiet-isle-chrome-'))
  const server = createServer().listen(0, '127.0.0.1')
  let browser
  let client
  let stderr = ''
  try {
    await once(server, 'listening')
    browser = spawn(chrome, [
      '--headless=new', '--no-first-run', '--disable-gpu', '--disable-background-networking',
      '--user-data-dir=' + profile, '--remote-debugging-port=0', 'about:blank',
    ], { stdio: ['ignore', 'ignore', 'pipe'] })
    browser.stderr.on('data', (chunk) => { stderr += String(chunk) })
    let spawnError
    browser.on('error', (error) => { spawnError = error })
    const port = await until(async () => {
      if (spawnError) throw spawnError
      if (browser.exitCode !== null) throw new Error('Chrome exited: ' + stderr.slice(-1600))
      const raw = await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8').catch(() => '')
      return raw.split('\n')[0]
    }, 'Chrome debug server')
    const list = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json()
    client = await protocol(list.find((item) => item.type === 'page').webSocketDebuggerUrl)
    await exercise(client.send, 'http://127.0.0.1:' + server.address().port + '/web/', output.webOutput, process.argv.includes('--capture'))
    assert.deepEqual(client.errors, [])
  } finally {
    if (client) client.close()
    if (browser && browser.exitCode === null) {
      browser.kill()
      await Promise.race([once(browser, 'exit'), delay(1800)]).catch(() => {})
    }
    await new Promise((resolve) => server.close(resolve))
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 2 }).catch(() => {})
  }
}

run().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
