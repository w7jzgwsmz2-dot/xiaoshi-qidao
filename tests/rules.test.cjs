'use strict'

const { test } = require('node:test')
const assert = require('node:assert/strict')
const G = require('../core/game.js')

const clock = new Date(2026, 10, 27, 11).getTime()
function play(state, command, options = {}) {
  const result = G.apply(state, command, { now: clock, preview: true, random: () => 0.2, ...options })
  assert.equal(result.ok, true, result.message)
  return result.state
}
const first = () => play(G.newGame(), { type: 'hatch', id: 1 })
function finish(state, action, options = {}) {
  state = play(state, { type: 'start', action, index: 0 }, options)
  const result = G.apply(state, { type: 'review', id: state.session.id, done: true, rating: 'fine' },
    { preview: true, now: (options.now || clock) + 3000 })
  assert.equal(result.ok, true, result.message)
  return result.state
}

test('starter egg keeps D rank, chooses a personality and gives one exploration', () => {
  const original = G.newGame()
  const result = play(original, { type: 'hatch', id: 1 }, { random: () => .9 })
  assert.equal(original.eggs.length, 1)
  assert.equal(result.eggs.length, 0)
  assert.equal(result.tickets, 1)
  assert.equal(G.active(result).grade, 'D')
  assert.equal(G.active(result).personality, 'bold')
  assert.equal(G.active(result).species, 'lantern')
  assert.equal(G.apply(result, { type: 'hatch', id: 1 }).ok, false)
})

test('different personalities respond differently; only the first talk each day awards bond', () => {
  const shy = play(G.newGame(), { type: 'hatch', id: 1 }, { random: () => 0 })
  const bold = play(G.newGame(), { type: 'hatch', id: 1 }, { random: () => .9 })
  const talked = play(shy, { type: 'talk', text: '今天有点累' })
  assert.notEqual(G.active(talked).lastReply, G.active(play(bold, { type: 'talk', topic: 'tired' })).lastReply)
  assert.equal(G.active(play(talked, { type: 'talk', topic: 'happy' })).bond, 1)
})

test('timer pauses, persists, resumes and accepts a completion only once', () => {
  let state = play(first(), { type: 'start', action: 'focus', index: 0 })
  const id = state.session.id
  assert.equal(G.apply(state, { type: 'review', id, done: true, rating: 'fine' }, { now: clock + 400 }).ok, false)
  state = play(state, { type: 'pause' }, { now: clock + 1000 })
  assert.equal(G.remaining(state.session, clock + 16000), 2000)
  assert.equal(G.remaining(G.load(JSON.stringify(state)).session, clock + 16000), 2000)
  assert.equal(G.apply(state, { type: 'next-day' }, { preview: true }).ok, false)
  state = play(state, { type: 'resume' }, { now: clock + 16000 })
  state = play(state, { type: 'review', id, done: true, rating: 'fine' }, { now: clock + 18000 })
  assert.equal(state.tickets, 2)
  assert.equal(G.apply(state, { type: 'review', id, done: true, rating: 'fine' }).ok, false)
})

test('early exit records a shorter suggestion without awarding anything', () => {
  let state = play(first(), { type: 'start', action: 'focus', index: 2 })
  state = play(state, { type: 'review', id: state.session.id, done: false, rating: 'short' })
  assert.equal(G.recommendation(state, 'focus'), 1)
  state = play(state, { type: 'configure', action: 'focus', index: 1 })
  assert.equal(state.defaults.focus, 1)
  assert.equal(state.tickets, 1)
  assert.equal(state.boost, 0)
  assert.deepEqual(state.clues, [])
})

test('several actions can unlock routes on one day; daily reward cannot be replayed', () => {
  let state = finish(first(), 'rest')
  assert.equal(G.canExplore(state, 'hidden'), false)
  state = finish(state, 'focus')
  assert.equal(G.canExplore(state, 'hidden'), true)
  assert.equal(state.tickets, 2)
  assert.equal(state.boost, 1)
  assert.equal(G.active(state).bond, 2)
  state = finish(state, 'walk', { now: clock + 86400000 })
  assert.equal(state.boost, 2)
  state = finish(state, 'walk')
  assert.equal(state.tickets, 3)
  assert.equal(state.boost, 2)
})

test('pending action credits its original pet even if active pet changed', () => {
  let state = play(first(), { type: 'explore', place: 'focus', choice: 'guide' })
  const otherId = state.latestFind.eggId
  state = play(state, { type: 'hatch', id: otherId })
  state = play(state, { type: 'start', action: 'focus', index: 0 })
  state = play(state, { type: 'switch', id: otherId })
  state = play(state, { type: 'review', id: state.session.id, done: true, rating: 'fine' }, { now: clock + 4000 })
  assert.equal(G.active(state).bond, 0)
  assert.equal(state.pets.find((pet) => pet.id === 1).bond, 2)
})

test('exact odds change with boosts and fifth pull guarantees A or higher', () => {
  let state = { ...first(), tickets: 7 }
  const upper = (input) => G.odds(input).slice(3).reduce((sum, item) => sum + item.chance, 0)
  assert.equal(Math.round(100 * upper(state)), 13)
  assert.equal(Math.round(100 * upper({ ...state, boost: 3 })), 25)
  for (let i = 0; i < 4; i += 1) state = play(state, { type: 'explore', place: 'focus', choice: 'guide' })
  assert.equal(upper(state), 1)
  state = play(state, { type: 'explore', place: 'focus', choice: 'guide' })
  assert.ok(['A', 'S', 'SS'].includes(state.latestFind.grade))
  assert.equal(state.pity, 0)
  assert.equal(state.boost, 0)
  assert.equal(state.tickets, 2)
})

test('locked hidden route spends nothing; the third hidden visit guarantees a cloud pet', () => {
  let state = first()
  assert.equal(G.apply(state, { type: 'explore', place: 'hidden', choice: 'guide' }).ok, false)
  state = finish(finish(state, 'focus'), 'rest')
  state = finish(state, 'rest', { now: clock + 86400000 })
  const explore = { type: 'explore', place: 'hidden', choice: 'guide' }
  for (let i = 0; i < 2; i += 1) {
    state = play(state, explore, { random: () => .9 })
    assert.equal(state.latestFind.hidden, false)
  }
  assert.equal(G.hiddenOdds(state), 1)
  state = play(state, explore, { random: () => .9 })
  assert.equal(state.latestFind.hidden, true)
  state = play(state, { type: 'hatch', id: state.latestFind.eggId })
  assert.equal(state.pets.at(-1).species, 'cloud')
})

test('evolution waits for two days and keeps name, rank, personality and original pet identity', () => {
  let state = play(first(), { type: 'rename', name: '阿灯' })
  state = finish(state, 'focus')
  state = play(state, { type: 'talk', topic: 'tired' })
  state = play(state, { type: 'explore', place: 'focus', choice: 'guide' })
  assert.equal(state.latestFind.evolved, '')
  state = play(state, { type: 'next-day' })
  state = finish(state, 'rest')
  const pet = G.active(state)
  assert.equal(G.evolution(pet).ready, true)
  const result = play(state, { type: 'explore', place: 'hidden', choice: 'help' })
  assert.ok(result.latestFind.evolved)
  const evolved = G.active(result)
  for (const field of ['id', 'nickname', 'grade', 'personality']) assert.equal(evolved[field], pet[field])
  assert.equal(evolved.bond, 5)
  assert.equal(G.evolution(evolved).ready, false)
  assert.equal(G.apply(state, { type: 'next-day' }, { preview: false }).ok, false)
})

test('restored saves migrate, and corrupt or unsupported saves recover to starter', () => {
  const state = first()
  delete state.awardDays
  state.lastAward = '2026-11-27'
  assert.deepEqual(G.load(JSON.stringify(state)).awardDays, ['2026-11-27'])
  assert.equal(G.load('broken-json').eggs.length, 1)
  assert.equal(G.load({ version: 7 }).eggs[0].grade, 'D')
})
