(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory()
  else root.IslandGame = factory()
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict'

  const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key)
  const activities = {
    focus: { name: '做一会儿', detail: '读书、工作或画一张草稿', place: '灯塔', clue: '玻璃里的一点灯光', event: '在灯塔守灯' },
    walk: { name: '走一走', detail: '散步、买东西或室内活动', place: '潮滩', clue: '潮水退后的一串脚印', event: '在潮滩认脚印' },
    rest: { name: '歇一会儿', detail: '伸展、喝水或坐下来休息', place: '温泉', clue: '沾着暖意的一片叶子', event: '在温泉边搭窝' },
  }
  const places = {
    focus: { name: '雾灯塔', detail: '雾里有一道灯光忽明忽暗。', pool: ['lantern', 'tide'] },
    walk: { name: '月潮滩', detail: '一串陌生的脚印止于潮线。', pool: ['tide', 'lantern'] },
    rest: { name: '暖石泉', detail: '温热的水汽从石头缝里冒出来。', pool: ['lantern', 'tide'] },
    hidden: { name: '隐雾暖房', detail: '叶片在灯下一透，露出了门的位置。', pool: ['lantern', 'tide'] },
  }
  const species = {
    lantern: { name: '灯耳兽', nickname: '小灯', forms: ['引灯兽', '护灯兽'] },
    tide: { name: '潮尾兽', nickname: '小潮', forms: ['巡潮兽', '护湾兽'] },
    cloud: { name: '云绒兽', nickname: '小云', forms: ['织雾兽', '栖云兽'] },
  }
  const personalities = {
    shy: { name: '胆小', greeting: '我可以坐在你的灯旁边吗？这里刚好暖一点。', tired: '我把光调暗一点。今天先坐一会儿。', happy: '那我把这颗亮石头放你那边。好事值得留一个记号。', journey: '我有点怕雾，但你要是提着灯，我愿意先试一步。', hello: '你回来了！我刚刚还在练习抬头和你打招呼。', return: '我找到了点东西。你先别走，我小声告诉你。' },
    curious: { name: '好奇', greeting: '你听见了吗？雾底下好像有枚蛋在敲壳！', tired: '泉边多了一个巴掌大的窝。我们去试试它舒不舒服？', happy: '是什么让你开心？我想用贝壳给今天取个名字！', journey: '我找到两条小路。先去看看有脚印的那条怎么样？', hello: '你回来得正好！猜我在窗边摆了几颗圆石头？', return: '我把线索带回来了！快来猜它是从哪儿掉下来的。' },
    bold: { name: '嘴硬', greeting: '我是在巡查小窝。顺便给你留了个位置。', tired: '凳子我已经擦过了。你坐你的，我刚好也要休息。', happy: '我就知道你行。喏，这颗石头才不是特地给你挑的。', journey: '雾有什么好怕的。我走前面，你可要跟紧一点。', hello: '又是你啊。窗边那颗果子，刚好多出来给你。', return: '凑巧有个发现。你想看的话我就拿出来。' },
  }
  const grades = ['D', 'C', 'B', 'A', 'S', 'SS']
  const base = [42, 29, 16, 9, 3, 1]
  const gains = [-4, -2, 2, 2, 1, 1]
  const rules = { maxBoost: 3, pity: 5, hiddenPity: 3, hiddenChance: 0.25, evolutionBond: 5, evolutionDays: 2 }
  const ratings = { short: '有点长，下次短一点', fine: '时长刚好', long: '还能再继续一会儿' }
  const minutes = [5, 10, 15, 25]
  const previewSeconds = [3, 6, 10, 15]

  function dateKey(now = Date.now(), offset = 0) {
    const date = new Date(now)
    date.setDate(date.getDate() + offset)
    return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
  }

  function newGame() {
    return {
      version: 1, nextId: 2, activeId: null, pets: [], eggs: [{ id: 1, grade: 'D', place: 'focus', starter: true }],
      tickets: 0, boost: 0, pity: 0, hiddenMisses: 0, clues: [], awardDays: [],
      session: null, reviews: [], memories: [], latestFind: null, defaults: { focus: 1, walk: 0, rest: 0 },
      previewOffset: 0,
    }
  }

  function load(raw) {
    try {
      const value = typeof raw === 'string' ? JSON.parse(raw) : raw
      if (value && value.version === 1 && Array.isArray(value.pets) && Array.isArray(value.eggs) &&
          Array.isArray(value.reviews) && Array.isArray(value.memories) && Array.isArray(value.clues) &&
          value.defaults && Number.isInteger(value.nextId)) {
        if (!Array.isArray(value.awardDays)) value.awardDays = value.lastAward ? [value.lastAward] : []
        return value
      }
    } catch (_) {}
    return newGame()
  }

  function active(state) {
    return state.pets.find((pet) => pet.id === state.activeId) || null
  }

  function petName(pet) {
    return pet.form === null ? species[pet.species].name : species[pet.species].forms[pet.form]
  }

  function currentDay(state, now, preview) {
    return dateKey(now, preview ? state.previewOffset : 0)
  }

  function canExplore(state, place) {
    if (!has(places, place)) return false
    if (place === 'hidden') return state.clues.includes('focus') && state.clues.includes('rest')
    return place === 'focus' || state.clues.includes(place)
  }

  function odds(state) {
    const pity = state.pity >= rules.pity - 1
    const weights = base.map((chance, index) => pity && index < 3 ? 0 : chance + gains[index] * state.boost)
    const total = weights.reduce((sum, chance) => sum + chance, 0)
    return grades.map((grade, index) => ({ grade, weight: weights[index], chance: weights[index] / total }))
  }

  function hiddenOdds(state) {
    return state.hiddenMisses >= rules.hiddenPity - 1 ? 1 : rules.hiddenChance
  }

  function evolution(pet) {
    if (!pet) return { ready: false, text: '先孵化一只幼宠。' }
    if (pet.form !== null) return { ready: false, text: '已进化为' + petName(pet) + '。' }
    const ready = pet.bond >= rules.evolutionBond && pet.days.length >= rules.evolutionDays
    return {
      ready,
      text: ready ? '下一次探索时会进化。' : '羁绊 ' + Math.min(pet.bond, rules.evolutionBond) + '/' + rules.evolutionBond +
        ' · 共同行动 ' + Math.min(pet.days.length, rules.evolutionDays) + '/' + rules.evolutionDays + ' 天',
    }
  }

  function remaining(session, now) {
    if (!session) return 0
    if (session.endsAt === null) return session.left
    return Math.max(0, Math.min(session.left, session.endsAt - now))
  }

  function duration(index, preview) {
    return preview ? previewSeconds[index] * 1000 : minutes[index] * 60000
  }

  function recommendation(state, action) {
    const review = state.reviews.find((item) => item.action === action)
    if (!review) return null
    const direction = review.rating === 'short' || !review.done ? -1 : review.rating === 'long' ? 1 : 0
    return Math.max(0, Math.min(minutes.length - 1, review.index + direction))
  }

  function memory(state, day, title, detail) {
    state.memories.unshift({ day, title, detail })
    state.memories.length = Math.min(state.memories.length, 40)
  }

  function choose(list, rng) {
    return list[Math.min(list.length - 1, Math.floor(rng() * list.length))]
  }

  function rollGrade(state, rng) {
    const choices = odds(state)
    let target = rng() * choices.reduce((sum, item) => sum + item.weight, 0)
    for (const item of choices) {
      target -= item.weight
      if (target < 0) return item.grade
    }
    return 'SS'
  }

  function topicFor(text) {
    if (/累|疲|难过|歇|烦|休息/.test(text)) return 'tired'
    if (/开心|快乐|高兴|好消息|成功|顺利/.test(text)) return 'happy'
    if (/探|雾|去哪|小岛|线索|潮|灯塔/.test(text)) return 'journey'
    return 'hello'
  }

  function apply(previous, command, options = {}) {
    const state = JSON.parse(JSON.stringify(previous))
    const now = options.now ?? Date.now()
    const preview = !!options.preview
    const day = currentDay(state, now, preview)
    const rng = options.random || Math.random
    const pet = active(state)
    const fail = (message) => ({ ok: false, state: previous, message })
    const pass = (message, extra = {}) => ({ ok: true, state, message, ...extra })

    switch (command.type) {
      case 'hatch': {
        const index = state.eggs.findIndex((egg) => egg.id === command.id)
        if (index < 0) return fail('这枚蛋已经离开了孵化巢。')
        const [egg] = state.eggs.splice(index, 1)
        const pool = places[egg.place].pool
        const alternate = grades.indexOf(egg.grade) >= 4 ? .65 : grades.indexOf(egg.grade) >= 2 ? .45 : .25
        const kind = egg.hidden ? 'cloud' : egg.starter ? 'lantern' : pool[Number(rng() < alternate)]
        const newborn = {
          id: egg.id, grade: egg.grade, species: kind, nickname: species[kind].nickname,
          personality: choose(Object.keys(personalities), rng), form: null, bond: 0,
          days: [], lastTalk: '', counts: { focus: 0, walk: 0, rest: 0 }, guided: 0, helped: 0, lastReply: '',
        }
        state.pets.push(newborn)
        if (!pet) state.activeId = newborn.id
        if (egg.starter) state.tickets += 1
        memory(state, day, newborn.nickname + '破壳了', species[kind].name + ' · ' + personalities[newborn.personality].name +
          (egg.starter ? ' · 灯塔送来一次探索机会' : ''))
        return pass(newborn.nickname + '破壳了！', { pet: newborn })
      }
      case 'switch': {
        const next = state.pets.find((item) => item.id === command.id)
        if (!next) return fail('这只幼宠还没孵出来。')
        state.activeId = next.id
        return pass('接下来和' + next.nickname + '同行。')
      }
      case 'rename': {
        if (!pet) return fail('先孵化一只幼宠。')
        const name = String(command.name ?? '').trim()
        if (!name || Array.from(name).length > 8 || /[\r\n\t]/.test(name)) return fail('请输入 1–8 个字的昵称。')
        pet.nickname = name
        return pass('它听见你叫「' + name + '」。')
      }
      case 'talk': {
        if (!pet) return fail('先孵化一只幼宠。')
        const text = String(command.text ?? '').trim()
        const topic = command.topic || (text && topicFor(text))
        const reply = has(personalities[pet.personality], topic) && topic !== 'name'
          ? personalities[pet.personality][topic] : ''
        if (!reply) return fail('选一句话，或者写点想说的。')
        pet.lastReply = reply
        if (pet.lastTalk !== day) {
          pet.lastTalk = day
          pet.bond += 1
          memory(state, day, '和' + pet.nickname + '聊了一会儿', reply)
        }
        return pass(reply, { reply })
      }
      case 'configure': {
        if (!has(activities, command.action) || !validDuration(command.index)) return fail('请选择一个有效时长。')
        state.defaults[command.action] = command.index
        return pass('已保存下次时长。')
      }
      case 'start': {
        if (!pet) return fail('带一只幼宠一起开始。')
        if (state.session) return fail('先回顾正在进行的行动。')
        if (!has(activities, command.action) || !validDuration(command.index)) return fail('请选择一个有效时长。')
        const left = duration(command.index, preview)
        state.defaults[command.action] = command.index
        state.session = { id: state.nextId++, action: command.action, petId: pet.id, index: command.index, left, endsAt: now + left }
        return pass(pet.nickname + '也出发了。')
      }
      case 'pause': {
        const timer = state.session
        if (!timer || timer.endsAt === null || remaining(timer, now) === 0) return fail('这轮可以回顾了。')
        timer.left = remaining(timer, now)
        timer.endsAt = null
        return pass('暂停了。随时可以继续。')
      }
      case 'resume': {
        const timer = state.session
        if (!timer || timer.endsAt !== null) return fail('当前没有已暂停的计时。')
        timer.endsAt = now + timer.left
        return pass('继续这一轮。')
      }
      case 'review': {
        const timer = state.session
        if (!timer || timer.id !== command.id) return fail('这轮行动已记录。')
        if (!has(ratings, command.rating)) return fail('请选择这次的感受。')
        const done = command.done === true
        if (done && remaining(timer, now) > 0) return fail('计时结束后可以确认完成。')
        const partner = state.pets.find((item) => item.id === timer.petId)
        const activity = activities[timer.action]
        const record = { action: timer.action, index: timer.index, rating: command.rating, day, done, petId: partner.id }
        state.reviews.unshift(record)
        state.reviews.length = Math.min(state.reviews.length, 60)
        state.session = null
        if (!done) {
          memory(state, day, activity.name + ' · 下次再试', ratings[command.rating])
          return pass('记下来了。下一次从合适的长度开始。')
        }
        partner.counts[timer.action] += 1
        if (!partner.days.includes(day)) {
          partner.days.push(day)
          partner.bond += 2
        }
        if (!state.clues.includes(timer.action)) state.clues.push(timer.action)
        const awarded = !state.awardDays.includes(day)
        record.awarded = awarded
        if (awarded) {
          state.tickets += 1
          state.boost = Math.min(rules.maxBoost, state.boost + 1)
          state.awardDays.push(day)
        }
        const reaction = personalities[partner.personality].return
        partner.lastReply = reaction
        memory(state, day, partner.nickname + '从' + activity.place + '回来了', activity.clue + ' · ' + ratings[command.rating])
        return pass(reaction, { awarded, clue: activity.clue })
      }
      case 'explore': {
        if (!pet) return fail('先找一只搭档。')
        if (!canExplore(state, command.place)) return fail('先带回这条路线的线索。')
        if (state.tickets < 1) return fail('完成当天的现实行动可以获得一次探索机会。')
        if (!['guide', 'help'].includes(command.choice)) return fail('挑一种办法和幼宠继续前进。')
        const place = places[command.place]
        const grade = rollGrade(state, rng)
        const hidden = command.place === 'hidden' && rng() < hiddenOdds(state)
        const egg = { id: state.nextId++, grade, place: command.place, hidden }
        state.eggs.push(egg)
        state.tickets -= 1
        state.boost = 0
        state.pity = grades.indexOf(grade) >= grades.indexOf('A') ? 0 : state.pity + 1
        if (command.place === 'hidden') state.hiddenMisses = hidden ? 0 : state.hiddenMisses + 1
        if (command.choice === 'help') pet.helped += 1
        else pet.guided += 1
        let evolved = ''
        if (evolution(pet).ready) {
          const exploring = 2 + pet.counts.focus + pet.counts.walk + pet.guided * 2 + Number(pet.personality === 'curious')
          const protecting = 2 + pet.counts.rest + pet.helped * 2 + Number(pet.personality === 'shy')
          pet.form = rng() * (exploring + protecting) < exploring ? 0 : 1
          evolved = petName(pet)
        }
        state.latestFind = { eggId: egg.id, place: command.place, grade, hidden, evolved, partner: pet.nickname, choice: command.choice }
        memory(state, day, '在' + place.name + '找到一枚蛋', grade + ' 级' + (hidden ? ' · 隐藏物种' : '') +
          (evolved ? ' · ' + pet.nickname + '进化为' + evolved : ''))
        return pass('从' + place.name + '带回一枚蛋。', { find: state.latestFind })
      }
      case 'next-day': {
        if (!preview || state.session) return fail('结束当前行动后可模拟下一天。')
        state.previewOffset += 1
        return pass('进入试玩的下一天。')
      }
      default:
        return fail('这一步暂时不可用。')
    }
  }

  function validDuration(index) {
    return Number.isInteger(index) && index >= 0 && index < minutes.length
  }

  return {
    activities, places, species, personalities, grades, rules, ratings, minutes, previewSeconds,
    dateKey, newGame, load, active, petName, currentDay, canExplore, odds, hiddenOdds, evolution,
    remaining, duration, recommendation, apply,
  }
})
