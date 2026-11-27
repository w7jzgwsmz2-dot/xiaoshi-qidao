'use strict'

const G = require('./core/game.js')
const Art = require('./core/art.js')
const scene = require('./core/scene.json')

function mount(wx) {
  const canvas = wx.createCanvas()
  const ctx = canvas.getContext('2d')
  const island = typeof canvas.createImage === 'function' ? canvas.createImage() : wx.createImage()
  const colors = { background: '#142522', surface: '#20342c', deep: '#172923', line: '#91a68a50', light: '#f7ecd4', muted: '#afc0af', gold: '#edce88' }
  const tabs = { home: '小窝', action: '一起行动', explore: '岛屿探索', book: '图鉴回忆' }
  const keys = { normal: 'isle-wx-local-v1', preview: 'isle-wx-preview-v1' }
  let preview = false
  let state = G.load(read(keys.normal))
  let route = 'home'
  let activity = 'focus'
  let chosenPlace = 'focus'
  let choice = 'guide'
  let rating = 'fine'
  let message = ''
  let expires = 0
  let popup = null
  let imageReady = false
  let width, height, dpr, top, bottom, viewTop, viewBottom
  let hits = []
  let hitZone = 'content'
  let scroll = 0
  let maxScroll = 0
  let finger = null
  let running = false
  let loop

  function read(key) {
    try { return wx.getStorageSync(key) } catch (_) { return null }
  }

  function layout() {
    const info = typeof wx.getWindowInfo === 'function' ? wx.getWindowInfo() : wx.getSystemInfoSync()
    width = info.windowWidth
    height = info.windowHeight
    dpr = Math.min(info.pixelRatio || 1, 2)
    const safe = info.safeArea
    top = safe ? Math.max(0, Math.min(safe.top, 125)) : (info.statusBarHeight || 0)
    bottom = safe ? Math.max(0, Math.min(height - safe.bottom, 38)) : 0
    viewTop = top + 55
    viewBottom = height - bottom - 54
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    draw()
  }

  function flash(text) {
    message = text
    expires = Date.now() + 2800
  }

  function apply(command, feedback = true) {
    const result = G.apply(state, command, { preview })
    if (result.ok) {
      state = result.state
      try {
        wx.setStorageSync(preview ? keys.preview : keys.normal, JSON.stringify(state))
        if (feedback) flash(result.message)
      } catch (_) {
        flash('暂时无法保存进度。')
      }
    } else flash(result.message)
    return result
  }

  function go(target) {
    route = target
    scroll = 0
    popup = null
  }

  function panel(x, y, w, h, color = colors.surface, edge = '') {
    const r = Math.min(13, h / 2, w / 2)
    ctx.beginPath()
    ctx.moveTo(x + r, y)
    ctx.arcTo(x + w, y, x + w, y + h, r)
    ctx.arcTo(x + w, y + h, x, y + h, r)
    ctx.arcTo(x, y + h, x, y, r)
    ctx.arcTo(x, y, x + w, y, r)
    ctx.closePath()
    ctx.fillStyle = color
    ctx.fill()
    if (edge) {
      ctx.strokeStyle = edge
      ctx.stroke()
    }
  }

  function text(value, x, y, font = 14, color = colors.light, align = 'left', strong = false) {
    ctx.fillStyle = color
    ctx.textBaseline = 'top'
    ctx.textAlign = align
    ctx.font = (strong ? 'bold ' : '') + font + 'px sans-serif'
    ctx.fillText(String(value), x, y)
  }

  function lines(value, x, y, maxWidth, size = 13, maxLines = 3, color = colors.muted) {
    const rows = []
    let line = ''
    ctx.font = size + 'px sans-serif'
    for (const ch of String(value)) {
      if (line && ctx.measureText(line + ch).width > maxWidth) {
        rows.push(line)
        line = ''
      }
      line += ch
    }
    if (line) rows.push(line)
    rows.slice(0, maxLines).forEach((row, i) => {
      text(i === maxLines - 1 && rows.length > maxLines ? row.slice(0, -1) + '…' : row, x, y + i * (size + 7), size, color)
    })
    return y + Math.min(rows.length, maxLines) * (size + 7)
  }

  function button(label, x, y, w, h, onClick, variant = 'quiet') {
    const gold = variant === 'primary'
    panel(x, y, w, h, gold ? colors.gold : colors.deep, gold ? '' : variant === 'selected' ? colors.gold : colors.line)
    text(label, x + w / 2, y + h / 2 - 7, 13, gold ? colors.background : variant === 'disabled' ? colors.muted : colors.light, 'center', gold)
    if (onClick) hits.push({ x, y, w, h, zone: hitZone, fn: onClick })
  }

  function headline(name, sub, y) {
    text(name, 16, y, 28, colors.light, 'left', true)
    return lines(sub, 16, y + 36, width - 32, 13, 2) + 14
  }

  function stats(pet, y) {
    const w = width - 32
    panel(16, y, w, 95, colors.surface, colors.line)
    text('同行记录', 29, y + 12, 15, colors.light, 'left', true)
    text('探索机会 ' + state.tickets + '   稀有加成 ' + state.boost + '/' + G.rules.maxBoost, 29, y + 36, 13, colors.gold)
    lines(G.evolution(pet).text, 29, y + 63, w - 26, 12, 1)
    return y + 109
  }

  function card(label, detail, x, y, w, h, onClick, current = false) {
    panel(x, y, w, h, colors.surface, current ? colors.gold : colors.line)
    text(label, x + 12, y + 10, 15, colors.light, 'left', true)
    lines(detail, x + 12, y + 34, w - 24, 12, 2)
    hits.push({ x, y, w, h, zone: hitZone, fn: onClick })
  }

  function home(pet, y, time) {
    const w = width - 32
    const h = Math.min(294, Math.round(w * .83))
    const egg = state.eggs[0]
    panel(16, y, w, h, '#25483f', colors.line)
    if (imageReady) {
      ctx.save()
      ctx.clip()
      const ratio = Math.max(w / island.width, h / island.height)
      const imageWidth = island.width * ratio
      const imageHeight = island.height * ratio
      ctx.drawImage(island, 16 - (imageWidth - w) * .36, y - (imageHeight - h) * .5, imageWidth, imageHeight)
      ctx.restore()
    }
    const shade = ctx.createLinearGradient(16, 0, 16 + w, 0)
    shade.addColorStop(0, 'rgba(15,29,26,.96)')
    shade.addColorStop(.47, 'rgba(15,29,26,.67)')
    shade.addColorStop(.83, 'rgba(15,29,26,.05)')
    panel(16, y, w, h, shade)
    Art.paint(ctx, pet || egg, 16 + w * .75, y + h * .68, Math.min(w / 335, 1.04), time)
    const label = pet ? G.petName(pet) + ' · ' + G.personalities[pet.personality].name : '雾岛 · 孵化巢'
    text(label, 29, y + 22, 12, colors.gold)
    const titleY = lines(pet ? pet.nickname + '的小窝' : '雾里有一枚蛋。', 29, y + 46,
      w * .53, 26, 2, colors.light)
    lines(pet ? '带着它做一件现实里的小事。' : '伸个懒腰，唤醒你的第一只岛上伙伴。', 29, titleY + 7, w * .44, 12, 3, colors.light)
    button(pet ? state.session ? '回到这一轮' : '一起做件小事' : '看看这枚蛋', 29, y + h - 50, 128, 36,
      () => pet ? go('action') : openEgg(egg), 'primary')
    y += h + 15
    if (pet) {
      panel(16, y, w, 110, colors.surface, colors.line)
      lines(pet.lastReply || G.personalities[pet.personality].greeting, 28, y + 12, w - 24, 14, 2, colors.light)
      button('聊几句', 28, y + 65, 88, 32, () => { popup = { kind: 'talk' } })
      button('取个名字', 124, y + 65, 88, 32, () => keyboard('rename', pet.nickname))
      y += 124
    }
    return stats(pet, y)
  }

  function action(pet, y) {
    y = headline('一起行动', '你做你的小事，伙伴去做岛上的那件。', y)
    const timer = state.session
    const w = width - 32
    if (!pet) {
      button('先孵化一枚蛋', 16, y, w, 43, () => go('home'), 'primary')
      return y + 57
    }
    if (timer) {
      const remaining = G.remaining(timer, Date.now())
      if (!remaining) return review(timer, y)
      const partner = state.pets.find((item) => item.id === timer.petId)
      const seconds = Math.ceil(remaining / 1000)
      panel(16, y, w, 169, colors.surface, colors.line)
      text(partner.nickname + '正在' + G.activities[timer.action].event, 30, y + 12, 14, colors.muted)
      text(Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0'), 30, y + 37, 54, colors.gold)
      const command = timer.endsAt === null ? 'resume' : 'pause'
      button(command === 'resume' ? '继续' : '暂停', 30, y + 105, 85, 39, () => apply({ type: command }), 'primary')
      button('提前结束', 124, y + 105, 98, 39, () => {
        popup = { kind: 'early', id: timer.id }
      })
      return y + 183
    }
    Object.entries(G.activities).forEach(([key, item]) => {
      card(item.name, item.detail, 16, y, w, 62, () => { activity = key }, activity === key)
      y += 70
    })
    const select = state.defaults[activity]
    const recommend = G.recommendation(state, activity)
    const scale = preview ? G.previewSeconds : G.minutes
    const unit = preview ? ' 秒' : ' 分钟'
    text(pet.nickname + '会' + G.activities[activity].event, 16, y + 4, 14, colors.muted)
    const ww = (w - 15) / 4
    scale.forEach((time, index) => {
      button(time + unit, 16 + index * (ww + 5), y + 31, ww, 37,
        () => apply({ type: 'configure', action: activity, index }, false), select === index ? 'selected' : 'quiet')
    })
    y += 82
    if (recommend !== null) {
      button('采用回顾建议 · ' + scale[recommend] + unit, 16, y, w, 35,
        () => apply({ type: 'configure', action: activity, index: recommend }))
      y += 46
    }
    button('开始这一轮', 16, y, w, 44, () => {
      if (apply({ type: 'start', action: activity, index: select }).ok) {
        scroll = 0
        rating = 'fine'
      }
    }, 'primary')
    y += 56
    const recent = state.reviews[0]
    if (recent) {
      text('最近一轮的回顾', 16, y, 17, colors.light, 'left', true)
      const previous = G.activities[recent.action]
      const recap = recent.done ? '带回了「' + previous.clue + '」' + (recent.awarded ? '，并得到 1 次探索机会。' : '。') :
        '已记录「下次再试」。可以采用时长建议再开始。'
      y = lines(recap, 16, y + 27, w, 13, 3) + 7
      if (recent.done) {
        button('带着线索去探索', 16, y, w, 36, () => {
          chosenPlace = recent.action
          go('explore')
        })
        y += 47
      }
    }
    return y
  }

  function review(timer, y, early = false) {
    const w = width - 32
    text(early ? '提前结束这轮' : '时间到了，回顾这一轮', 16, y, 19, colors.light, 'left', true)
    y += 35
    for (const [key, label] of Object.entries(G.ratings)) {
      button(label, 16, y, w, 37, () => { rating = key }, rating === key ? 'selected' : 'quiet')
      y += 43
    }
    function saveReview(done) {
      const result = apply({ type: 'review', id: timer.id, done, rating })
      if (result.ok) {
        popup = null
        scroll = 0
        activity = timer.action
        if (result.awarded) flash('带回一条线索 · 得到 1 次探索机会')
      }
    }
    if (!early) {
      button('完成了，保存回顾', 16, y + 4, w, 41, () => saveReview(true), 'primary')
      y += 49
    }
    button('下次再试', 16, y + 4, w, 36, () => saveReview(false))
    return y + 53
  }

  function explore(pet, y) {
    const w = width - 32
    y = headline('岛屿探索', '沿着现实里带回的线索，去找下一枚蛋。', y)
    const cell = (w - 8) / 2
    Object.entries(G.places).forEach(([key, item], index) => {
      const unlocked = G.canExplore(state, key)
      const detail = unlocked ? item.detail : key === 'hidden' ? '需要灯塔、温泉线索' : '需要对应行动的线索'
      card(item.name, detail, 16 + index % 2 * (cell + 8), y + Math.floor(index / 2) * 86,
        cell, 77, () => { chosenPlace = key }, chosenPlace === key)
    })
    y += 175
    const open = G.canExplore(state, chosenPlace)
    if (open) {
      text('路边传来细细的响声。', 16, y, 15, colors.light)
      button('提灯去看看', 16, y + 24, cell, 36, () => { choice = 'guide' }, choice === 'guide' ? 'selected' : 'quiet')
      button('陪幼兽回巢', 24 + cell, y + 24, cell, 36, () => { choice = 'help' }, choice === 'help' ? 'selected' : 'quiet')
      const ready = pet && state.tickets
      button(ready ? '出发 · 消耗 1 次机会' : '需要宠物和探索机会', 16, y + 68, w, 41, ready ? () => {
        const result = apply({ type: 'explore', place: chosenPlace, choice }, false)
        if (result.ok) popup = { kind: 'find', find: result.find }
      } : null, ready ? 'primary' : 'disabled')
      y += 121
    } else {
      y = lines('带回相应的行动线索后，这条路就会打开。', 16, y, w) + 13
    }
    const odds = G.odds(state)
    const detail = odds.map((item) => item.grade + ' ' + (item.chance * 100).toFixed(item.chance * 100 % 1 ? 1 : 0) + '%').join('  ')
    panel(16, y, w, 114, colors.surface, colors.line)
    text('本次蛋级概率', 29, y + 11, 16, colors.light, 'left', true)
    const next = lines(detail, 29, y + 36, w - 25, 12, 2, colors.gold)
    const hidden = chosenPlace === 'hidden' && open ? ' · 隐藏 ' + 100 * G.hiddenOdds(state) + '%' : ''
    lines('保底进度 ' + state.pity + '/' + (G.rules.pity - 1) + hidden, 29, next + 6, w - 25, 12, 1)
    y += 126
    if (state.latestFind) {
      const find = state.latestFind
      const egg = state.eggs.find((item) => item.id === find.eggId)
      y = lines('上次发现 · ' + find.grade + ' 级蛋' + (find.evolved ? ' · ' + find.evolved : ''), 16, y, w, 13, 2) + 6
      if (egg) {
        button('去孵化', 16, y, w, 36, () => openEgg(egg))
        y += 47
      }
    }
    return y
  }

  function book(pet, y) {
    const w = width - 32
    y = headline('图鉴回忆', '新伙伴和一起走过的路都在这里。', y)
    text('幼宠 · ' + state.pets.length + ' 只', 16, y, 17, colors.light, 'left', true)
    y += 26
    for (const item of state.pets) {
      card(item.nickname + (item.id === pet.id ? ' · 同行' : ''), item.grade + ' 级 · ' + G.petName(item) +
        ' · ' + G.personalities[item.personality].name, 16, y, w, 62, () => { popup = { kind: 'pet', pet: item } })
      y += 69
    }
    text('孵化巢 · ' + state.eggs.length + ' 枚', 16, y + 6, 17, colors.light, 'left', true)
    y += 32
    for (const egg of state.eggs) {
      card(egg.grade + ' 级宠物蛋', egg.hidden ? '隐藏物种' : G.places[egg.place].name, 16, y, w, 62, () => openEgg(egg))
      y += 69
    }
    text('岛上回忆', 16, y + 6, 17, colors.light, 'left', true)
    y += 34
    for (const event of state.memories.slice(0, 15)) {
      text(event.day.slice(5) + ' · ' + event.title, 16, y, 13, colors.light)
      y = lines(event.detail, 16, y + 21, w, 12, 2) + 10
    }
    return y
  }

  function keyboard(type, initial = '') {
    if (typeof wx.showKeyboard !== 'function') return flash('当前设备暂不能输入文字。')
    const confirm = (event) => {
      const result = apply(type === 'rename' ? { type, name: event.value } : { type: 'talk', text: event.value }, false)
      if (type === 'rename' && result.ok) flash(result.message)
    }
    const cleanup = () => {
      wx.offKeyboardConfirm(confirm)
      wx.offKeyboardComplete(cleanup)
    }
    wx.onKeyboardConfirm(confirm)
    wx.onKeyboardComplete(cleanup)
    wx.showKeyboard({
      defaultValue: initial, maxLength: type === 'rename' ? 16 : 60, multiple: false, confirmType: 'done',
      fail() { cleanup(); flash('暂时无法打开键盘。') },
    })
  }

  function openEgg(egg) {
    if (egg) popup = { kind: 'egg', egg }
  }

  function modal(pet, time) {
    const { kind } = popup
    let y = Math.max(viewTop + 5, (viewTop + viewBottom - 358) / 2)
    ctx.fillStyle = 'rgba(6,18,15,.8)'
    ctx.fillRect(0, viewTop, width, viewBottom - viewTop)
    hits = []
    panel(8, y, width - 16, kind === 'talk' ? 310 : 339, '#20372f', colors.line)
    button('关闭', width - 70, y + 10, 51, 31, () => { popup = null })
    y += 17
    if (kind === 'early') {
      review(state.session, y + 27, true)
      return
    }
    if (kind === 'talk') {
      text('和' + pet.nickname + '聊几句', 17, y, 18, colors.light, 'left', true)
      lines(pet.lastReply || G.personalities[pet.personality].greeting, 17, y + 39, width - 34, 14, 3, colors.gold)
      const topics = { tired: '今天有点累', happy: '今天有件好事', journey: '接下来去哪里' }
      let lineY = y + 107
      for (const [topic, label] of Object.entries(topics)) {
        button(label, 17, lineY, width - 34, 33, () => apply({ type: 'talk', topic }, false))
        lineY += 39
      }
      button('写一句话', 17, lineY + 4, width - 34, 36, () => keyboard('talk'), 'primary')
      return
    }
    const find = kind === 'find' ? popup.find : null
    const subject = kind === 'pet' ? popup.pet : kind === 'egg' ? popup.egg :
      find.evolved ? pet : state.eggs.find((item) => item.id === find.eggId)
    const title = kind === 'pet' ? subject.nickname : kind === 'egg' ? subject.grade + ' 级宠物蛋' :
      find.evolved ? '伙伴进化了！' : '找到一枚蛋'
    text(title, 17, y, 18, colors.light, 'left', true)
    Art.paint(ctx, subject, width / 2, y + 123, .85, time)
    const paragraph = kind === 'pet' ? G.petName(subject) + ' · ' + G.personalities[subject.personality].name + '。' + G.evolution(subject).text :
      kind === 'egg' ? subject.starter ? '伸个懒腰，或者抬头看看窗外。回来后敲敲蛋壳。' : '轻敲蛋壳，迎接新伙伴。' :
        (find.evolved ? find.partner + '进化成了' + find.evolved + '，还找到 ' : '你们带回了 ') + find.grade + ' 级蛋。' +
        (find.hidden ? '里面是一种隐藏物种。' : '')
    lines(paragraph, 17, y + 209, width - 34, 14, 2, colors.light)
    const label = kind === 'pet' ? '带它同行' : kind === 'egg' ? '敲敲蛋壳' : '看看这枚蛋'
    button(label, 17, y + 267, width - 34, 41, () => {
      if (kind === 'egg') {
        const result = apply({ type: 'hatch', id: subject.id }, false)
        if (result.ok) popup = { kind: 'pet', pet: result.pet }
      } else if (kind === 'pet') {
        if (apply({ type: 'switch', id: subject.id }, false).ok) go('home')
      } else openEgg(state.eggs.find((item) => item.id === find.eggId))
    }, 'primary')
  }

  const views = { home, action, explore, book }
  function draw() {
    const time = Date.now() / 1000
    const pet = G.active(state)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.fillStyle = colors.background
    ctx.fillRect(0, 0, width, height)
    hits = []
    hitZone = 'content'
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, viewTop, width, viewBottom - viewTop)
    ctx.clip()
    let y = viewTop + 10 - scroll
    if (preview) {
      const day = G.currentDay(state, Date.now(), true).slice(5)
      text('试玩 · ' + day + ' · 秒级行动', 16, y + 7, 12, colors.gold)
      button('下一天', width - 91, y, 75, 28, state.session ? null : () => apply({ type: 'next-day' }))
      y += 39
    }
    const end = views[route](pet, y, time)
    maxScroll = Math.max(0, Math.ceil(end + scroll - viewBottom))
    if (popup) modal(pet, time)
    ctx.restore()
    hitZone = 'chrome'
    text('✦  小事栖岛', 16, top + 15, 19, colors.light, 'left', true)
    button(preview ? '退出试玩' : '快速试玩', width - 166, top + 10, 74, 31, () => {
      preview = !preview
      state = G.load(read(preview ? keys.preview : keys.normal))
      go('home')
    })
    panel(0, viewBottom, width, height - viewBottom, '#182a25')
    const w = width / 4
    Object.entries(tabs).forEach(([key, label], index) => {
      button(label, index * w + 3, viewBottom + 8, w - 6, 38, () => go(key), key === route ? 'selected' : 'quiet')
    })
    if (expires > Date.now()) {
      panel(16, viewBottom - 54, width - 32, 41, '#142722', colors.gold)
      lines(message, 27, viewBottom - 44, width - 54, 12, 1, colors.gold)
    }
  }

  function tick() {
    if (!running) return
    draw()
    loop = setTimeout(tick, popup || route === 'home' ? 45 : 120)
  }

  function start() {
    if (running) return
    running = true
    tick()
  }

  function stop() {
    running = false
    clearTimeout(loop)
  }

  island.onload = () => { imageReady = true; draw() }
  wx.onTouchStart((event) => {
    const touch = event.touches[0]
    if (touch) finger = { x: touch.clientX, y: touch.clientY, from: scroll, moved: false }
  })
  wx.onTouchMove((event) => {
    const touch = event.touches[0]
    if (!finger || !touch || popup || finger.y < viewTop || finger.y >= viewBottom) return
    if (Math.abs(touch.clientY - finger.y) > 8) {
      finger.moved = true
      scroll = Math.max(0, Math.min(maxScroll, finger.from + finger.y - touch.clientY))
      draw()
    }
  })
  wx.onTouchEnd((event) => {
    const point = event.changedTouches[0]
    const start = finger
    finger = null
    if (!point || !start || start.moved || Math.hypot(point.clientX - start.x, point.clientY - start.y) > 14) return
    const { clientX: x, clientY: y } = point
    const hit = hits.slice().reverse().find((item) => x >= item.x && y >= item.y && x < item.x + item.w && y < item.y + item.h)
    if (!hit) return
    if (hit.zone === 'content' && (y < viewTop || y >= viewBottom)) return
    hit.fn()
    draw()
  })
  if (typeof wx.onTouchCancel === 'function') wx.onTouchCancel(() => { finger = null })
  if (typeof wx.onWindowResize === 'function') wx.onWindowResize(layout)
  wx.onShow(start)
  wx.onHide(stop)
  layout()
  if (scene.image) island.src = scene.image
  start()
  return { stop }
}

if (typeof wx !== 'undefined') mount(wx)
module.exports = mount
