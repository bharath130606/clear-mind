import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {emptyData, draft, saveRecord, outcome, reminder} from '../js/model.js'
import {backup, parseBackup} from '../js/backup.js'
import {commit, initialPrivacy, mirror} from '../js/storage.js'
import {history, insights} from '../js/evidence.js'

function sample() {
  const data = emptyData()
  const record = saveRecord({...draft(), text: 'Weekend plans\n週末 🌱', facts: 'The group is meeting.',
    assumption: 'It may be crowded.', control: 'When I arrive', step: 'Take the bus.', category: 'Friends',
    prediction: 'The bus will be late.', confidence: 'possible', favorite: true, due: '2028-01-01'})
  data.records.push(outcome(record, {result: 'partial', actual: 'Five minutes late.', lesson: 'Check the schedule.'}),
    saveRecord({...draft(), text: 'Talk to the group.', due: '2028-02-29'}))
  data.reminders.push(reminder('Check the schedule.', record.id))
  data.preferences = {period: '90', discreet: true}
  return data
}
test('complete JSON round trip preserves Unicode, links, dates, preferences and all fields', () => {
  const data = sample()
  assert.deepEqual(parseBackup(backup(data)), data)
})
test('malformed JSON is rejected without exposing input', () => {
  assert.throws(() => parseBackup('{"private":"a thought"'), /^Error: Invalid JSON/)
})
const invalid = {
  'version': file => { file.schemaVersion++ },
  'app identifier': file => { file.app = 'other' },
  'export time': file => { file.exportedAt = '2026-02-30T00:00:00.000Z' },
  'duplicate IDs across collections': file => { file.data.reminders[0].id = file.data.records[0].id },
  'duplicate record IDs': file => { file.data.records.push(file.data.records[0]) },
  'invalid ID': file => { file.data.records[0].id = 'bogus' },
  'invalid review day': file => { file.data.records[1].due = '2025-02-29' },
  'invalid resolution time': file => { file.data.records[0].resolvedAt = '2001-10-10T12:00:00.000Z' },
  'unknown category': file => { file.data.records[0].category = 'Absent' },
  'dangling link': file => { file.data.reminders[0].source = crypto.randomUUID() },
  'invalid field type': file => { file.data.records[0].control = [] },
  'missing field': file => { delete file.data.records[0].text },
  'unexpected field': file => { file.data.records[0].extra = 1 },
  'invalid status': file => { file.data.records[0].status = 'open' },
  'invalid classification': file => { file.data.records[0].result = 'maybe' },
  'prototype key in enum': file => { file.data.records[0].kind = '__proto__' },
  'invalid preferences': file => { file.data.preferences.discreet = 1 }
}
for (const [name, corrupt] of Object.entries(invalid)) {
  test('import rejects ' + name + ' before touching existing data', () => {
    const current = sample()
    const initial = structuredClone(current)
    const file = JSON.parse(backup(current))
    corrupt(file)
    assert.throws(() => parseBackup(JSON.stringify(file)))
    assert.deepEqual(current, initial)
  })
}

// Force terminal transaction events independently of individual request success.
// The browser suite exercises native IndexedDB commit, abort and rollback.
function failingDB(mode) {
  return {transaction() {
    const request = {}
    const tx = {
      objectStore: () => ({
        get: () => request,
        put() {
          if (mode === 'quota') throw new DOMException('Full', 'QuotaExceededError')
        }
      }),
      abort() { tx.onabort() }
    }
    queueMicrotask(() => {
      if (mode === 'conflict') request.result = {revision: 'changed'}
      request.onsuccess()
      if (mode === 'interrupted') tx.abort()
    })
    return tx
  }}
}

for (const mode of ['quota', 'interrupted', 'conflict']) {
  test(mode + ' rejects the commit without advancing the local state', async () => {
    const state = {revision:'', data:emptyData()}
    const before = structuredClone(state)
    await assert.rejects(commit(failingDB(mode),state,sample()),
      {quota:/Full/, interrupted:/Interrupted/, conflict:/Another tab/}[mode])
    assert.deepEqual(state,before)
  })
}

test('invalid replacement never opens a write transaction', () => {
  const broken = sample()
  broken.records.push(broken.records[0])
  let called = false
  assert.throws(() => commit({transaction: () => { called = true }}, {}, broken, {replace:true}), /Duplicate/)
  assert.equal(called, false)
})
test('reset protects other localStorage keys and records never enter the preference cache', () => {
  const entries = new Map([['other-app','untouched']])
  Object.defineProperty(globalThis,'localStorage',{configurable:true, value:{
    getItem:key=>entries.get(key), setItem:(key,value)=>entries.set(key,value), removeItem:key=>entries.delete(key)
  }})
  try {
    mirror(sample().preferences)
    assert.equal(initialPrivacy(),true)
    assert.ok(!JSON.stringify([...entries]).includes('Weekend'))
    mirror(null)
    assert.deepEqual([...entries],[['other-app','untouched']])
  } finally { delete globalThis.localStorage }
})
test('no HTML sinks, logs, dynamic URLs or outbound APIs in application modules', () => {
  const read = file => readFileSync(new URL('../' + file,import.meta.url),'utf8')
  const modules = ['app','storage','backup','dates','flows','evidence','library','model','settings','ui']
  for (const name of modules) {
    const js = read('js/' + name + '.js')
    assert.doesNotMatch(js,/innerHTML|outerHTML|insertAdjacentHTML|console\.|fetch\(|XMLHttpRequest|WebSocket|sendBeacon|localStorage\.clear|location\.|pushState|https:\/\//)
  }
  assert.match(read('index.html'), /form-action 'none'/)
  assert.match(read('sw.js'), /!assets.has\(event.request.url\)/)
})
test('fixture E — multi-year history of 5,000 experiences searches, counts and restores', () => {
  const data = emptyData()
  for (let i=0;i<5000;i++) {
    const time = new Date(Date.UTC(2008,0,i+1)).toISOString()
    const record = saveRecord({...draft(), text: 'Conversation ' + i, prediction:'It might rain.'}, null, time)
    data.records.push(outcome(record, {result: i%2 ? 'happened' : 'missed'},time))
  }
  const copy = parseBackup(backup(data))
  assert.deepEqual(copy,data)
  assert.equal(history(copy.records,{query:'conversation 4999'}).length,1)
  const result = insights(copy,'all')
  assert.equal(result.reviewed,5000)
  assert.equal(result.groups[0].breakdown[0].percent,50)
})
