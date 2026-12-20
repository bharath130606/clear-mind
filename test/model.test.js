import test from 'node:test'
import assert from 'node:assert/strict'
import {draft, emptyData, saveRecord, put, outcome, reopen, removeRecord, categoryChange, reminder} from '../js/model.js'
import {insights, history, normalize, similar, keywords, summarize} from '../js/evidence.js'
import {readable} from '../js/backup.js'

const thought = fields => saveRecord({...draft(), text: 'Should I share my demo?', ...fields})
const prediction = fields => thought({prediction: 'They will laugh at it.', status: 'waiting', ...fields})
const completed = (result, fields) => outcome(prediction(fields), {result})
const dataset = (...records) => ({...emptyData(), records})
const stats = (...records) => insights(dataset(...records), 'all')

test('an ordinary thought needs no optional details', () => {
  const r = thought()
  assert.equal(r.status, 'open')
  assert.equal(r.predictedAt, null)
  assert.equal(r.category, '')
  assert.ok(r.id)
})
test('Unicode, newlines and reflection answers survive editing', () => {
  const r = thought({text: 'Hi 👋\nनमस्ते', control: '自分の行動'})
  const edit = saveRecord({...r, facts: 'My project works.'}, r)
  assert.deepEqual(put([r], edit), [{...r, facts: 'My project works.'}])
})
test('empty and whitespace-only thoughts are rejected', () => {
  assert.throws(() => thought({text: '  \n '}))
  assert.throws(() => saveRecord(draft()))
})
test('only a prediction is required to start tracking', () => {
  assert.equal(prediction({text: ''}).kind, 'fear')
})
test('a temporary thought has no storage identity and can be discarded', () => {
  const data = emptyData()
  let temp = {...draft(), text: 'Ephemeral', facts: 'Temporary'}
  assert.ok(!temp.id)
  temp = draft()
  assert.equal(temp.text + temp.facts, '')
  assert.deepEqual(data, emptyData())
})
test('resolved and released thoughts have no review date or prediction count', () => {
  for (const status of ['resolved', 'released']) {
    const r = thought({status, due: '2027-01-01'})
    assert.ok(r.resolvedAt)
    assert.equal(r.due, '')
    assert.equal(stats(r).reviewed, 0)
  }
})
test('conversion and rescheduling keep a single connected record', () => {
  const original = thought({assumption: 'I might stumble.'})
  const tracked = saveRecord({...original, prediction: original.assumption, status: 'waiting'}, original)
  const updated = saveRecord({...tracked, due: '2028-03-01'}, tracked)
  assert.equal(updated.id, original.id)
  assert.equal(updated.createdAt, original.createdAt)
  assert.equal(updated.due, '2028-03-01')
  assert.deepEqual(put(put([original], tracked), updated), [updated])
})
test('fixture A — original expectation and optional lesson survive outcome edits', () => {
  const p = prediction({text: 'Showing a personal project to a friend.', confidence: 'likely'})
  const r = outcome(p, {actual: 'They appreciated the project.', result: 'missed', lesson: 'Give them a chance to respond.'})
  const edit = outcome(r, {result: 'missed', prediction: 'Revised', confidence: 'unlikely'})
  assert.equal(edit.prediction, 'They will laugh at it.')
  assert.equal(edit.confidence, 'likely')
  assert.equal(edit.predictedAt, p.predictedAt)
  assert.equal(edit.resolvedAt, r.resolvedAt)
  assert.equal(reminder(edit.lesson, r.id).source, p.id)
  assert.match(readable(edit), /They appreciated the project/)
  assert.equal(stats(edit).groups[0].breakdown[0].count, 1)
  assert.equal(stats(edit).resolved, 1)
})
for (const result of ['happened','partial','missed','waiting','unknown','skipped']) {
  test('classification ' + result + ' has the right status and denominator', () => {
    const r = completed(result)
    assert.equal(r.status, result === 'waiting' ? 'waiting' : 'resolved')
    assert.equal(stats(r).reviewed, ['happened','partial','missed'].includes(result) ? 1 : 0)
  })
}
test('outcomes require an explicit classification', () => {
  assert.throws(() => outcome(prediction(), {actual: 'It went well.'}))
})
test('reopening a wrong outcome resets evidence, then permits a new result', () => {
  const r = completed('happened')
  const open = reopen(r)
  assert.equal(open.resolvedAt, null)
  assert.equal(open.id, r.id)
  assert.equal(stats(open).reviewed, 0)
  assert.equal(outcome(open, {result: 'partial'}).result, 'partial')
})
test('fixture B — mixed outcomes count exactly 10 confirmed fears at 60/20/20', () => {
  const many = (n, result, kind = 'fear') => Array.from({length: n}, () => completed(result, {kind}))
  const result = stats(...many(6,'missed'), ...many(2,'partial'), ...many(2,'happened'),
    ...many(3,'waiting'), ...many(2,'unknown'), ...many(1,'skipped'), ...many(4,'happened','hope'),
    ...Array.from({length: 5}, () => thought()))
  assert.deepEqual(result.groups.map(g => [g.kind, g.total]), [['fear',10], ['hope',4]])
  assert.deepEqual(result.groups[0].breakdown.map(b => b.percent), [60,20,20])
  assert.equal(result.pending, 3)
})
test('neutral predictions are separate and unconfirmed records cannot dilute counts', () => {
  const r = stats(completed('partial', {kind: 'neutral'}), prediction(), thought())
  assert.equal(r.groups.length, 1)
  assert.equal(r.groups[0].kind, 'neutral')
  assert.equal(r.groups[0].breakdown[1].percent, 100)
})
test('percentages round independently with no division by zero', () => {
  assert.deepEqual(summarize([]).breakdown.map(b => b.percent), [0,0,0])
  assert.deepEqual(stats(completed('partial'),completed('missed'),completed('missed')).groups[0].breakdown
    .map(b => b.percent), [67,33,0])
})
test('small samples suppress category and confidence conclusions', () => {
  const make = () => completed('missed', {confidence: 'likely', category: 'Career'})
  const small = stats(make(), make())
  assert.equal(small.groups[0].strong, null)
  assert.deepEqual(small.recurring, [])
  const more = stats(make(), make(), make())
  assert.equal(more.groups[0].strong.total, 3)
  assert.deepEqual(more.recurring, [['Career',3]])
})
test('edits and deletions recalculate totals', () => {
  const r = completed('partial')
  const data = dataset(r)
  data.records = put(data.records, outcome(r, {result: 'missed'}))
  assert.equal(insights(data,'all').groups[0].breakdown[0].percent, 100)
  assert.equal(insights(removeRecord(data,r.id),'all').groups.length, 0)
})
test('search normalization and stop words', () => {
  assert.equal(normalize('  Café! Don’t   PANIC. '), 'cafe dont panic')
  assert.deepEqual([...keywords('I am worried about the future')], ['future'])
})
test('fixture D — a related situation retrieves the actual previous outcome', () => {
  const r = outcome(prediction({text: 'Approaching a new person', prediction: 'They will ignore me.'}),
    {actual: 'We spoke about music.', result: 'missed'})
  const data = dataset(completed('partial'), r)
  assert.deepEqual(similar(data, 'I am nervous about approaching a new person.'), [r])
  assert.deepEqual(similar(data, 'What will happen about my exams?'), [])
  assert.deepEqual(similar(data, 'I feel worried.'), [])
})
test('category and linked reminders can match but pending predictions cannot', () => {
  const r = completed('happened', {category: 'Career'})
  const data = dataset(r, prediction({category: 'Career'}))
  data.reminders.push(reminder('Check the internship deadline.', r.id))
  assert.deepEqual(similar(data,'','Career'), [r])
  assert.deepEqual(similar(data,'My internship'), [r])
  assert.deepEqual(similar(data,'My internship','',r.id), [])
  assert.equal(similar(dataset(...Array.from({length: 5}, () => completed('partial'))),'project demo').length, 0)
})
test('similarity returns at most three matches', () => {
  const records = Array.from({length: 5}, () => completed('happened', {text:'Meeting with mentor'}))
  assert.equal(similar(dataset(...records),'mentor').length, 3)
})
test('favorites, categories and full text search', () => {
  const r = thought({favorite: true, category: 'Career', facts: 'Résumé uploaded'})
  assert.deepEqual(history([thought(), r], {filter:'favorite', category:'Career', query:'resume'}), [r])
  const renamed = categoryChange(dataset(r), 'Career', 'Work')
  assert.equal(renamed.records[0].category, 'Work')
  assert.equal(categoryChange(renamed, 'Work', '').records[0].category, '')
})
test('reminders retain independent text and favorites after source deletion', () => {
  const r = thought()
  const first = reminder('Write back.', r.id)
  const updated = reminder('Reply tomorrow.', null, {...first, favorite: true})
  const data = removeRecord({...dataset(r), reminders: [updated]}, r.id)
  assert.equal(data.records.length, 0)
  assert.deepEqual(data.reminders, [{...first, text: 'Reply tomorrow.', source: null, favorite: true}])
})
