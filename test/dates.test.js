import test from 'node:test'
import assert from 'node:assert/strict'
import {day, validDay, midnightDelay, inPeriod, queue} from '../js/dates.js'
import {emptyData, draft, saveRecord, outcome} from '../js/model.js'
import {insights} from '../js/evidence.js'

process.env.TZ = 'Asia/Kolkata'
const now = new Date('2026-12-31T18:29:59.000Z')
for (const [offset, expected] of [[0,'2026-12-31'],[1,'2027-01-01'],[3,'2027-01-03'],[7,'2027-01-07']]) {
  test('local calendar offset ' + offset + ' over the new year', () => assert.equal(day(now, offset), expected))
}
test('custom dates and leap boundaries', () => {
  assert.ok(validDay('2028-02-29'))
  assert.ok(!validDay('2027-02-29'))
  assert.equal(day('2028-02-28T22:00', 1), '2028-02-29')
  assert.equal(day('2028-02-28T22:00', 2), '2028-03-01')
})
test('midnight occurs at 18:30 UTC in Asia/Kolkata', () => {
  assert.equal(midnightDelay(now), 1000)
  assert.equal(day(new Date(now.getTime() + 1000)), '2027-01-01')
})
test('overdue or sleeping tabs never auto-resolve', () => {
  const entries = ['2026-12-30','2026-12-31','2027-01-03',''].map(due => ({status: 'waiting', due}))
  assert.deepEqual(queue(entries, day(now)).ready, entries.slice(0,2))
  assert.deepEqual(queue(entries, day(now)).upcoming, [entries[2]])
  const later = queue(entries, day(now,5))
  assert.deepEqual(later.ready, entries.slice(0,3))
  assert.deepEqual(later.waiting, entries.slice(3))
  assert.ok(entries.every(r => r.status === 'waiting'))
})
test('rolling ranges include today and exclude tomorrow', () => {
  for (const period of ['30','90']) {
    assert.ok(inPeriod(day(now, 1 - Number(period)) + 'T12:00', period, now))
    assert.ok(!inPeriod(day(now, -Number(period)) + 'T12:00', period, now))
  }
  assert.ok(!inPeriod('2027-01-01T01:00', 'year', now))
  assert.ok(inPeriod('2026-01-01T00:00', 'year', now))
})
test('periods use resolution instead of creation for completed predictions', () => {
  const p = saveRecord({...draft(), prediction: 'It may rain.'}, null, '2024-04-11T00:00:00.000Z')
  const records = [outcome(p, {result:'partial'}, now.toISOString())]
  assert.equal(insights({...emptyData(), records}, '30', now).reviewed, 1)
  assert.equal(insights({...emptyData(), records}, 'year', new Date('2027-01-02')).reviewed, 0)
})
