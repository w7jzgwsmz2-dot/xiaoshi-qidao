'use strict'

const G = window.IslandGame
const A = window.IslandArt
const screen = document.querySelector('#screen')
const dialog = document.querySelector('#dialog')
const toast = document.querySelector('#toast')
const nav = document.querySelector('#navigation')
const previewButton = document.querySelector('#preview')
const previewTools = document.querySelector('#preview-tools')
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const tabs = { home: '小窝', action: '一起行动', explore: '岛屿探索', book: '图鉴回忆' }
const icons = {
  home: '<path d="M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
  action: '<circle cx="12" cy="13" r="8"/><path d="M12 8v5l3 2M9 2h6M12 2v3"/>',
  explore: '<circle cx="12" cy="12" r="9"/><path d="m15.8 8.2-2.1 5.5-5.5 2.1 2.1-5.5z"/>',
  book: '<path d="M12 6C8 3 4 4 3 4v15c4-1 7 0 9 2 2-2 5-3 9-2V4c-1 0-5-1-9 2zm0 0v15"/>',
  focus: '<path d="M10 3h4l1 6H9zm-1 6-3 11h12L15 9M7 15h10M12 1v2"/>',
  walk: '<path d="M3 10c2 0 2-2 4-2s2 2 5 2 3-2 5-2 2 2 4 2M3 15c2 0 2-2 4-2s2 2 5 2 3-2 5-2 2 2 4 2m-18 5c2 0 2-2 4-2s2 2 5 2 3-2 5-2 2 2 4 2"/>',
  rest: '<path d="M3 13h16v2a5 5 0 0 1-5 5H9a6 6 0 0 1-6-6zm16 1h2a2 2 0 0 1 0 4h-3M8 10c-2-2 2-3 0-5m5 5c-2-2 2-3 0-5"/>',
  hidden: '<path d="M6 21V9a6 6 0 0 1 12 0v12zm8-5h.1M3 21h18"/>',
  star: '<path d="M12 2c1 6 4 9 10 10-6 1-9 4-10 10-1-6-4-9-10-10 6-1 9-4 10-10z"/>',
  arrow: '<path d="M4 12h15m-5-5 5 5-5 5"/>',
}
const glyph = (name) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + icons[name] + '</svg>'
const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]))

function read(key) {
  try { return localStorage.getItem(key) } catch (_) { return null }
}

const entry = new URL(location.href)
const mode = entry.searchParams.get('preview')
let preview = mode === '1' || (mode !== '0' && read('isle-preview-mode') === 'yes')
const storageKey = () => preview ? 'isle-preview-v1' : 'isle-local-v1'
let state = G.load(read(storageKey()))
let page = 'home'
let action = 'focus'
let durationIndex = state.defaults.focus
let place = 'focus'
let routeChoice = 'guide'
let rating = 'fine'
let toastTimer
let animation
let timerPhase = ''
let dialogKind = ''
let storageIssue = false

function announce(message) {
  clearTimeout(toastTimer)
  toast.textContent = message
  toast.hidden = false
  toastTimer = setTimeout(() => { toast.hidden = true }, 3300)
}

function perform(command, announceSuccess = true) {
  const result = G.apply(state, command, { preview })
  if (!result.ok) {
    announce(result.message)
    return result
  }
  state = result.state
  try {
    localStorage.setItem(storageKey(), JSON.stringify(state))
    storageIssue = false
  } catch (_) {
    storageIssue = true
  }
  render()
  if (storageIssue) announce('当前设备无法保存。请保留此窗口。')
  else if (announceSuccess) announce(result.message)
  return result
}

function chooseAction(key) {
  action = key
  durationIndex = state.defaults[action]
  go('action')
}

function go(target) {
  page = target
  render()
  window.scrollTo({ top: 0, behavior: 'instant' })
  const heading = screen.querySelector('h1')
  if (heading) {
    heading.tabIndex = -1
    heading.focus({ preventScroll: true })
  }
}

function activityCards(selected = '') {
  return Object.entries(G.activities).map(([key, activity]) =>
    '<button type="button" class="activity-card" data-action="' + key + '" aria-pressed="' + (selected === key) + '">' +
    '<span class="card-icon ' + key + '">' + glyph(key) + '</span><strong>' + activity.name +
    '</strong><small>' + activity.detail + '</small></button>').join('')
}

function logList(limit) {
  const recent = state.memories.slice(0, limit)
  if (!recent.length) return '<p class="note">和第一只幼宠的回忆会记在这里。</p>'
  return '<ul class="log-list">' + recent.map((event) =>
    '<li>' + escape(event.title) + '<small>' + escape(event.day.slice(5)) + ' · ' + escape(event.detail) + '</small></li>').join('') + '</ul>'
}

function stats(pet) {
  const info = G.evolution(pet)
  const meter = Array.from({ length: G.rules.evolutionBond }, (_, index) =>
    '<span class="' + (pet && pet.bond > index ? 'on' : '') + '"></span>').join('')
  return '<section class="panel"><div class="panel-head"><h2>同行记录</h2>' + glyph('explore') + '</div>' +
    '<div class="status-grid"><div class="status"><span>探索机会</span><strong>' + state.tickets +
    '</strong></div><div class="status"><span>稀有加成</span><strong>' + state.boost + '<small> / ' + G.rules.maxBoost +
    '</small></strong></div></div><div class="row-between"><span>羁绊</span><span class="note">' +
    (pet ? pet.bond : '待孵化') + '</span></div><div class="meter" aria-hidden="true">' + meter +
    '</div><span class="note">' + escape(info.text) + '</span></section>'
}

function home() {
  const pet = G.active(state)
  const egg = state.eggs[0]
  const hasTimer = !!state.session
  const label = pet ? escape(G.petName(pet)) + ' · ' + G.personalities[pet.personality].name : '雾岛 · 孵化巢'
  const heading = pet ? escape(pet.nickname) + '的小窝' : '雾里有<br>一枚蛋。'
  const subtitle = pet ? '带' + escape(pet.nickname) + '去做一件现实里的小事，回来一起探险。' : '伸个懒腰，敲敲蛋壳。看看是谁在里面等你。'
  const mainButton = pet
    ? '<button class="button" data-go="action">' + (hasTimer ? '回到这一轮' : '一起做件小事') + glyph('arrow') + '</button>'
    : '<button class="button" data-hatch="' + (egg ? egg.id : '') + '">看看这枚蛋' + glyph('arrow') + '</button>'
  return '<div class="home-layout"><div><section class="hero"><div class="hero-ink"><div class="hero-caption">' + label +
    '</div><h1>' + heading + '</h1><p>' + subtitle + '</p>' + mainButton +
    '</div><canvas class="stage-art" data-art="' + (pet ? 'p' + pet.id : 'e' + egg?.id) + '" aria-hidden="true"></canvas>' +
    '<span class="hero-indicator">' + (pet ? pet.grade + ' 级 · ' + (pet.form === null ? '幼兽' : '已进化') : 'D 级 · 待孵化') + '</span></section>' +
    '<section class="section"><div class="section-head"><h2>今天一起做什么</h2><span class="note">每件小事，通往岛上的一条路</span></div>' +
    '<div class="activity-grid">' + activityCards() + '</div></section></div><aside class="side-stack">' + stats(pet) +
    (pet ? '<section class="panel"><div class="panel-head"><h2>和' + escape(pet.nickname) + '说说话</h2>' + glyph('star') +
      '</div><div class="quote">' + escape(pet.lastReply || G.personalities[pet.personality].greeting) +
      '</div><div class="row-between"><button class="quiet" data-talk>聊几句</button><button class="quiet" data-rename>取个名字</button></div></section>'
      : '<section class="panel"><div class="panel-head"><h2>第一次上岛</h2>' + glyph('star') + '</div><p>先孵出伙伴，再一起做件小事。' + (preview ? '试玩每轮最快 3 秒，完成后记得保存回顾，领取探索机会。' : '想先试试？点右上角「快速试玩」，最快 3 秒就能完成一轮。') + '</p></section>') +
    '<section class="panel"><div class="panel-head"><h2>岛上回忆</h2><button class="quiet" data-go="book" aria-label="查看岛上回忆">查看</button></div>' +
    logList(2) + '</section></aside></div>'
}

function durations() {
  return (preview ? G.previewSeconds : G.minutes).map((value, index) =>
    '<button class="chip" data-duration="' + index + '" aria-pressed="' + (durationIndex === index) + '">' +
    value + (preview ? ' 秒' : ' 分钟') + '</button>').join('')
}

function actionPage() {
  const pet = G.active(state)
  const timer = state.session
  const review = G.recommendation(state, action)
  const scale = preview ? G.previewSeconds : G.minutes
  const unit = preview ? ' 秒' : ' 分钟'
  return '<header class="page-head"><h1>一起行动</h1><p>你做你的那件小事，伙伴去做岛上的那件。</p></header><div class="split-layout"><div class="stack">' +
    (timer ? timerCard(timer) :
      '<div class="activity-grid">' + activityCards(action) + '</div><section class="panel"><h2>' + G.activities[action].name +
      '</h2><p>' + G.activities[action].detail + '。' + (pet ? escape(pet.nickname) + '会' + G.activities[action].event + '。' : '') +
      '</p><div class="chips" aria-label="时长">' + durations() + '</div>' + (review === null ? '' :
        '<div class="inline-hint">上次回顾建议 ' + scale[review] + unit + ' <button class="quiet" data-suggestion="' + review + '">采用时长</button></div>') +
      '<div class="button-row">' + (pet ? '<button class="button" data-start>开始这一轮' + glyph('arrow') + '</button>' :
        '<button class="button" data-go="home">去孵化第一枚蛋</button>') + '</div></section>') +
    '</div><aside class="side-stack">' + stats(pet) + reviewRecap() + '</aside></div>'
}

function reviewRecap() {
  const recent = state.reviews[0]
  if (!recent) return '<section class="panel"><h3>行动回顾</h3><p>每天第一次完成行动会获得探索机会和稀有加成。你的感受会用来建议下次的时长。</p></section>'
  const activity = G.activities[recent.action]
  const scale = preview ? G.previewSeconds : G.minutes
  const unit = preview ? ' 秒' : ' 分钟'
  return '<section class="panel"><h3>最近一轮的回顾</h3><p>' + activity.name + ' · ' + scale[recent.index] + unit +
    ' · ' + G.ratings[recent.rating] + '</p>' +
    (recent.done ? '<div class="quote">带回了「' + activity.clue + '」' + (recent.awarded ? '，并获得 1 次探索机会。' : '。') +
      '</div><button class="quiet" data-discover="' + recent.action + '">带着线索去探索</button>' :
      '<div class="quote">已记录「下次再试」。可以采用时长建议再开始。</div>') + '</section>'
}

function timerFormat(ms) {
  const seconds = Math.ceil(ms / 1000)
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
}

function timerCard(timer) {
  const left = G.remaining(timer, Date.now())
  const partner = state.pets.find((pet) => pet.id === timer.petId)
  timerPhase = left === 0 ? 'review' : timer.endsAt === null ? 'paused' : 'running'
  return '<section class="panel"><div class="hero-caption">' + escape(partner.nickname) + '在' + G.activities[timer.action].place +
    '</div><h2 style="margin-top:10px">' + G.activities[timer.action].name + '</h2>' +
    '<div id="timer" role="timer" class="timer" aria-label="剩余时间">' + timerFormat(left) + '</div>' +
    (left > 0 ? '<div class="button-row"><button class="button" data-timer="' + (timer.endsAt === null ? 'resume' : 'pause') + '">' +
      (timer.endsAt === null ? '继续' : '暂停') + '</button><button class="secondary" data-end-early>提前结束</button></div>' :
      '<p>这一轮时间到了。回顾一下实际完成情况。</p>' + reviewForm(timer)) + '</section>'
}

function reviewForm(timer, early = false) {
  return '<div id="task-review"><div class="note">下次时长</div><div class="chips">' + Object.entries(G.ratings).map(([key, label]) =>
    '<button class="chip" data-rating="' + key + '" aria-pressed="' + (key === rating) + '">' + label + '</button>').join('') +
    '</div><div class="button-row">' +
    (early ? '' : '<button class="button" data-review="' + timer.id + '" data-done="yes">完成了，保存回顾</button>') +
    '<button class="secondary" data-review="' + timer.id + '">下次再试</button></div></div>'
}

function explore() {
  const pet = G.active(state)
  const find = state.latestFind
  const available = G.canExplore(state, place)
  const placeCards = Object.entries(G.places).map(([key, location]) => {
    const unlocked = G.canExplore(state, key)
    const desc = unlocked ? location.detail : key === 'hidden' ? '收集灯塔和温泉的线索' : '做一次关联的现实行动'
    return '<button class="place-card ' + (unlocked ? '' : 'locked') + '" data-place="' + key + '" aria-pressed="' +
      (place === key) + '"><span class="card-icon ' + key + '">' + glyph(key) + '</span><strong>' + location.name +
      '</strong><small>' + desc + '</small></button>'
  }).join('')
  const odds = G.odds(state)
  const top = odds.slice(3).reduce((sum, item) => sum + item.chance, 0)
  const fmt = (n) => new Intl.NumberFormat('zh-CN', { style: 'percent', maximumFractionDigits: 1 }).format(n)
  return '<header class="page-head"><h1>岛屿探索</h1><p>沿着现实行动带回的线索，去找下一枚蛋。</p></header>' +
    '<div class="split-layout"><div class="stack"><div class="place-grid">' + placeCards + '</div><section class="panel"><h2>' +
    G.places[place].name + '</h2><p>' + (available ? '路边传来细细的响声。你和伙伴打算怎么做？' : '带回相应线索后，这条路就会打开。') +
    '</p>' + (available ? '<div class="chips"><button class="chip" data-choice="guide" aria-pressed="' + (routeChoice === 'guide') +
      '">提灯去看看</button><button class="chip" data-choice="help" aria-pressed="' + (routeChoice === 'help') +
      '">先陪迷路的幼兽回巢</button></div><div class="button-row"><button class="button" data-explore ' +
      (pet && state.tickets ? '' : 'disabled') + '>出发 · 消耗 1 次机会' + glyph('arrow') + '</button></div>' +
      (!pet || !state.tickets ? '<p class="inline-hint">' + (pet ? '完成当天的第一轮行动获得机会。' : '先孵化一只同行的幼宠。') + '</p>' : '') : '') +
    '</section>' + (find ? resultPanel(find) : '') + '</div><aside class="side-stack"><section class="panel"><div class="panel-head"><h2>本次蛋级概率</h2>' +
    glyph('star') + '</div><div class="odds">' + odds.map(({ grade, chance }) => '<div><b>' + grade + '</b><small>' + fmt(chance) + '</small></div>').join('') +
    '</div><p>A 级及以上 ' + fmt(top) + ' · 稀有加成 ' + state.boost + '/' + G.rules.maxBoost + '</p><span class="note">' +
    (state.pity >= G.rules.pity - 1 ? '下一枚保底 A 级及以上' : '保底进度 ' + state.pity + '/' + (G.rules.pity - 1)) +
    '</span>' + (place === 'hidden' && available ? '<p>另有 ' + fmt(G.hiddenOdds(state)) + ' 概率遇到隐藏物种。</p>' : '') +
    '</section>' + stats(pet) + '</aside></div>'
}

function resultPanel(find) {
  const egg = state.eggs.find((egg) => egg.id === find.eggId)
  return '<section class="panel result-panel"><h2>带回一枚 ' + find.grade + ' 级蛋' + (find.hidden ? ' · 隐藏' : '') +
    '</h2><p>' + G.places[find.place].name + (find.evolved ? ' · ' + escape(find.partner) + '进化为' + find.evolved + '！' : '') +
    '</p>' + (egg ? '<button class="button" data-hatch="' + egg.id + '">去孵化</button>' : '<span class="note">这枚蛋已经孵化。</span>') + '</section>'
}

function book() {
  const pet = G.active(state)
  return '<header class="page-head"><h1>图鉴回忆</h1><p>带回的蛋、一起走过的路，都留在这里。</p></header>' +
    '<div class="split-layout"><div class="stack"><section class="panel"><div class="section-head"><h2>幼宠</h2><span class="note">' + state.pets.length +
    ' 只</span></div>' + (state.pets.length ? '<div class="pet-grid">' + state.pets.map((item) =>
      '<button class="pet-card" data-pet="' + item.id + '"><canvas class="collection-art" data-art="p' + item.id + '" aria-hidden="true"></canvas><strong>' +
      escape(item.nickname) + '</strong><small>' + item.grade + ' · ' + G.petName(item) + ' · ' + G.personalities[item.personality].name +
      '</small>' + (item.id === pet.id ? '<small class="state-tag">正在同行</small>' : '') + '</button>').join('') + '</div>' :
      '<div class="empty">第一只幼宠正等你打开蛋壳。</div>') + '</section><section class="panel"><div class="section-head"><h2>孵化巢</h2><span class="note">' +
    state.eggs.length + ' 枚蛋</span></div>' + (state.eggs.length ? '<div class="pet-grid">' + state.eggs.map((egg) =>
      '<button class="pet-card" data-hatch="' + egg.id + '"><canvas class="collection-art" data-art="e' + egg.id +
      '" aria-hidden="true"></canvas><strong>' + egg.grade + ' 级蛋</strong><small>' +
      (egg.hidden ? '隐藏物种 · ' : '') + (egg.starter ? '初来岛上' : G.places[egg.place].name) + '</small></button>').join('') +
    '</div>' : '<div class="empty">探索找到的蛋会放在这里。</div>') + '</section></div>' +
    '<aside class="panel"><h2>岛上回忆</h2>' + logList(15) + '</aside></div>'
}

const views = { home, action: actionPage, explore, book }

function render() {
  nav.innerHTML = Object.entries(tabs).map(([key, title]) => '<button class="nav-button" type="button" data-go="' + key + '"' +
    (page === key ? ' aria-current="page"' : '') + '>' + glyph(key) + title + '</button>').join('')
  previewButton.textContent = preview ? '退出试玩' : '快速试玩'
  previewButton.setAttribute('aria-pressed', String(preview))
  previewTools.hidden = !preview
  if (preview) {
    previewTools.innerHTML = '<span>试玩存档 · ' + G.currentDay(state, Date.now(), preview) + ' · 行动以秒计</span>' +
      '<button class="quiet" data-next-day ' + (state.session ? 'disabled' : '') + '>模拟下一天</button>'
  }
  screen.innerHTML = views[page]()
  drawArt()
}

function modal(kind, title, body) {
  dialogKind = kind
  dialog.innerHTML = '<div class="panel-head"><h2 id="dialog-title">' + escape(title) +
    '</h2><button class="quiet" data-close aria-label="关闭弹窗">关闭</button></div>' + body
  if (!dialog.open) dialog.showModal()
  drawArt()
}

function hatchDialog(egg) {
  const body = egg.starter
    ? '<p>在现实里伸个懒腰，或抬头看一眼窗外。做完就回来敲敲蛋壳。</p>'
    : '<p>从' + G.places[egg.place].name + '带回来的蛋，轻轻碰一下好像会动。</p>'
  modal('hatch', egg.grade + ' 级宠物蛋', '<canvas class="dialog-art" data-art="e' + egg.id + '" aria-hidden="true"></canvas>' +
    body + '<button class="button" data-confirm-hatch="' + egg.id + '">' + (egg.starter ? '我做完了，敲敲蛋壳' : '敲敲蛋壳') + '</button>')
}

function petDialog(pet, newborn = false) {
  modal('pet', newborn ? pet.nickname + '破壳了' : pet.nickname,
    '<canvas class="dialog-art" data-art="p' + pet.id + '" aria-hidden="true"></canvas>' +
    '<p>' + pet.grade + ' 级 · ' + G.petName(pet) + ' · ' + G.personalities[pet.personality].name + '</p>' +
    '<p class="quote">' + escape(pet.lastReply || G.personalities[pet.personality].greeting) + '</p><p>' + G.evolution(pet).text + '</p>' +
    '<button class="button" data-switch="' + pet.id + '">带它同行</button>')
}

function talkDialog(reply) {
  const pet = G.active(state)
  modal('talk', '和' + pet.nickname + '聊几句', '<p class="quote" aria-live="polite">' +
    escape(reply || pet.lastReply || G.personalities[pet.personality].greeting) + '</p>' +
    '<div class="chips"><button class="chip" data-topic="tired">今天有点累</button><button class="chip" data-topic="happy">今天有件好事</button>' +
    '<button class="chip" data-topic="journey">接下来去哪里</button></div><form data-chat-form><label for="chat-input" class="note">想对它说的话</label>' +
    '<input id="chat-input" class="text-field" name="chat" maxlength="60" required placeholder="写一句话">' +
    '<div class="button-row"><button class="button" type="submit">说给它听</button></div></form>')
}

function drawArt() {
  cancelAnimationFrame(animation)
  const drawings = [...document.querySelectorAll('canvas[data-art]')].map((canvas) => {
    const ref = canvas.dataset.art
    const id = Number(ref.slice(1))
    const hero = canvas.classList.contains('stage-art')
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    const ratio = Math.min(devicePixelRatio || 1, 2)
    canvas.width = Math.round(width * ratio)
    canvas.height = Math.round(height * ratio)
    const ctx = canvas.getContext('2d')
    const subject = (ref[0] === 'p' ? state.pets : state.eggs).find((item) => item.id === id)
    return { ctx, subject, width, height, ratio, hero }
  }).filter((item) => item.subject && item.height)
  if (document.hidden) return
  let previous = -100
  function frame(at) {
    if (at - previous > 24 || reducedMotion.matches) {
      previous = at
      for (const item of drawings) {
        const { ctx, subject, width, height, ratio, hero } = item
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
        ctx.clearRect(0, 0, width, height)
        const scale = Math.min(width / (hero ? 208 : 184), height / (hero ? 230 : 212), hero ? 1.33 : .74)
        A.paint(ctx, subject, width * .5, height * (hero ? .59 : .53), scale, reducedMotion.matches ? 0 : at / 1000, hero)
      }
    }
    if (!reducedMotion.matches && drawings.some((item) => item.hero)) animation = requestAnimationFrame(frame)
  }
  frame(0)
}

function setPressed(selector, id, key) {
  document.querySelectorAll(selector).forEach((element) => {
    element.setAttribute('aria-pressed', String(element.dataset[key] === id))
  })
}

document.addEventListener('click', (event) => {
  const button = event.target.closest('button')
  if (!button || button.disabled) return
  const data = button.dataset
  if (button === previewButton) {
    preview = !preview
    if (entry.searchParams.has('preview')) {
      entry.searchParams.delete('preview')
      if (location.protocol !== 'file:') history.replaceState(null, '', entry)
    }
    try { localStorage.setItem('isle-preview-mode', preview ? 'yes' : 'no') } catch (_) {}
    state = G.load(read(storageKey()))
    durationIndex = state.defaults[action]
    place = 'focus'
    go('home')
  } else if (data.go) go(data.go)
  else if (data.action) chooseAction(data.action)
  else if (data.nextDay !== undefined) perform({ type: 'next-day' })
  else if (data.close !== undefined) dialog.close()
  else if (data.hatch) {
    const egg = state.eggs.find((item) => item.id === Number(data.hatch))
    if (egg) hatchDialog(egg)
  } else if (data.confirmHatch) {
    const result = perform({ type: 'hatch', id: Number(data.confirmHatch) }, false)
    if (result.ok) petDialog(result.pet, true)
  } else if (data.pet) {
    petDialog(state.pets.find((item) => item.id === Number(data.pet)))
  } else if (data.switch) {
    const result = perform({ type: 'switch', id: Number(data.switch) }, false)
    if (result.ok) {
      dialog.close()
      go('home')
    }
  } else if (data.talk !== undefined) talkDialog()
  else if (data.topic) {
    const result = perform({ type: 'talk', topic: data.topic }, false)
    if (result.ok) talkDialog(result.reply)
  } else if (data.rename !== undefined) {
    const pet = G.active(state)
    modal('rename', '给它取个名字', '<form data-name-form><label class="note" for="pet-name">昵称 · 最多 8 个字</label>' +
      '<input class="text-field" id="pet-name" name="name" value="' + escape(pet.nickname) + '" maxlength="16" required>' +
      '<div class="button-row"><button class="button" type="submit">保存昵称</button></div></form>')
  } else if (data.duration !== undefined || data.suggestion !== undefined) {
    durationIndex = Number(data.duration ?? data.suggestion)
    const result = perform({ type: 'configure', action, index: durationIndex }, false)
    if (result.ok) screen.querySelector('[data-duration="' + durationIndex + '"]')?.focus()
  } else if (data.start !== undefined) {
    rating = 'fine'
    perform({ type: 'start', action, index: durationIndex })
  } else if (data.timer) perform({ type: data.timer })
  else if (data.endEarly !== undefined) modal('early', '回顾这一轮', '<p>提前结束会保存回顾和时长建议。</p>' + reviewForm(state.session, true))
  else if (data.rating) {
    rating = data.rating
    setPressed('button[data-rating]', rating, 'rating')
  } else if (data.review) {
    const reviewed = state.session?.action
    const result = perform({ type: 'review', id: Number(data.review), done: data.done === 'yes', rating }, false)
    if (result.ok) {
      if (dialog.open) dialog.close()
      if (reviewed) {
        action = reviewed
        durationIndex = state.defaults[action]
      }
      render()
      if (!storageIssue) announce(result.awarded ? '带回一条线索 · 获得 1 次探索机会' : result.message)
    }
  } else if (data.discover) {
    place = data.discover
    go('explore')
  } else if (data.place) {
    place = data.place
    render()
    screen.querySelector('[data-place="' + place + '"]')?.focus()
  } else if (data.choice) {
    routeChoice = data.choice
    setPressed('button[data-choice]', routeChoice, 'choice')
  } else if (data.explore !== undefined) {
    const result = perform({ type: 'explore', place, choice: routeChoice }, false)
    if (result.ok) {
      const found = result.find
      modal('find', found.evolved ? '进化了！' : '找到一枚蛋',
        '<canvas class="dialog-art" data-art="' + (found.evolved ? 'p' + state.activeId : 'e' + found.eggId) + '" aria-hidden="true"></canvas>' +
        '<p>' + escape(found.evolved ? found.partner + '进化为' + found.evolved + '，还' : '') + '带回来 ' + found.grade +
        ' 级蛋' + (found.hidden ? '，里面是隐藏物种。' : '。') + '</p><button class="button" data-hatch="' + found.eggId + '">看看这枚蛋</button>')
    }
  }
})

document.addEventListener('submit', (event) => {
  const form = event.target
  if (!form.matches('[data-chat-form], [data-name-form]')) return
  event.preventDefault()
  const fields = new FormData(form)
  if (form.matches('[data-chat-form]')) {
    const result = perform({ type: 'talk', text: fields.get('chat') }, false)
    if (result.ok) talkDialog(result.reply)
  } else if (perform({ type: 'rename', name: fields.get('name') }).ok) dialog.close()
})

function updateTimer() {
  if (page !== 'action' || !state.session || document.hidden) return
  const time = G.remaining(state.session, Date.now())
  const element = document.querySelector('#timer')
  if (time === 0 && timerPhase !== 'review') {
    if (dialogKind === 'early' && dialog.open) dialog.close()
    render()
  } else if (element) element.textContent = timerFormat(time)
}

dialog.addEventListener('close', () => {
  dialogKind = ''
  drawArt()
})
window.addEventListener('resize', drawArt)
document.addEventListener('visibilitychange', () => {
  drawArt()
  updateTimer()
})
reducedMotion.addEventListener('change', drawArt)
setInterval(updateTimer, 220)
render()
