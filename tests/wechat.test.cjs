'use strict'

const { test } = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const build = require('../scripts/build.cjs')

test('WeChat export opens, accepts touches and stores prototype progression through WeChat APIs', () => {
  const folder = build().wxOutput
  const mount = require(path.join(folder, 'game.js'))
  const callbacks = {}
  const values = new Map()
  const gradient = { addColorStop() {} }
  let drawn = new Map()
  const ctx = new Proxy({
    setTransform() { drawn = new Map() },
    createLinearGradient() { return gradient },
    createRadialGradient() { return gradient },
    measureText(str) { return { width: Array.from(str).length * 12 } },
    fillText(label, x, y) { drawn.set(label, { clientX: x, clientY: y + 5 }) },
  }, { get(target, key) { return key in target ? target[key] : () => {} } })
  const canvas = { getContext: () => ctx, createImage: () => ({}) }
  const wx = {
    createCanvas: () => canvas,
    getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 2, safeArea: { top: 48, bottom: 813 } }),
    getStorageSync: (key) => values.get(key),
    setStorageSync: (key, raw) => values.set(key, raw),
    onShow: (fn) => { callbacks.show = fn },
    onHide: (fn) => { callbacks.hide = fn },
    onTouchStart: (fn) => { callbacks.start = fn },
    onTouchEnd: (fn) => { callbacks.end = fn },
    onTouchMove: (fn) => { callbacks.move = fn },
    onTouchCancel: (fn) => { callbacks.cancel = fn },
  }
  const tap = (label) => {
    const point = drawn.get(label)
    assert.ok(point, 'button rendered: ' + label)
    callbacks.start({ touches: [point] })
    callbacks.end({ changedTouches: [point] })
  }
  const app = mount(wx)
  try {
    assert.equal(canvas.width, 780)
    assert.equal(canvas.height, 1688)
    tap('看看这枚蛋')
    tap('敲敲蛋壳')
    tap('带它同行')
    const state = JSON.parse(values.get('isle-wx-local-v1'))
    assert.equal(state.pets.length, 1)
    assert.equal(state.tickets, 1)
    tap('聊几句')
    tap('今天有点累')
    assert.equal(JSON.parse(values.get('isle-wx-local-v1')).pets[0].bond, 1)
    tap('关闭')
    tap('岛屿探索')
    tap('出发 · 消耗 1 次机会')
    assert.equal(JSON.parse(values.get('isle-wx-local-v1')).eggs.length, 1)
    assert.ok(drawn.has('找到一枚蛋'))
    callbacks.hide()
    callbacks.show()
    assert.ok(drawn.has('找到一枚蛋'))
  } finally {
    app.stop()
  }

  const restored = mount(wx)
  try {
    assert.ok(drawn.has('聊几句'))
    assert.equal(JSON.parse(values.get('isle-wx-local-v1')).pets.length, 1)
  } finally {
    restored.stop()
  }
})
