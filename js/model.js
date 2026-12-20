import {validDay, validTime, periods} from './dates.js'

export const kinds = {fear: 'Something I fear', hope: 'Something I hope for', neutral: 'A neutral expectation'}
export const estimates = {unlikely: 'Unlikely', possible: 'Possible', likely: 'Likely', certain: 'Almost certain'}
export const results = {
  happened: 'Happened', partial: 'Partly happened', missed: 'Did not happen',
  waiting: 'Still waiting', unknown: 'Cannot determine', skipped: 'Did not attempt the action'
}
export const statuses = {open: 'Open', waiting: 'Waiting', resolved: 'Resolved', released: 'Released'}
export const confirmed = ['missed', 'partial', 'happened']
export const questions = {
  facts: 'What do you know for certain?',
  assumption: 'What are you assuming might happen?',
  control: 'What can you actually control?',
  step: "What's the smallest useful next step?"
}

export function emptyData() {
  return {
    records: [], reminders: [],
    categories: ['Personal', 'Family', 'Friends', 'Career', 'Relationships', 'Confidence', 'Decisions', 'Future', 'Other'],
    preferences: {discreet: false, period: 'all'}
  }
}

// This object has no persistent identity until the user explicitly saves.
export function draft() {
  return {
    text: '', facts: '', assumption: '', control: '', step: '', category: '',
    prediction: '', predictedAt: null, confidence: '', kind: 'fear',
    status: 'open', due: '', resolvedAt: null, actual: '', result: '', lesson: '', next: '', favorite: false
  }
}

export class InputError extends Error {}
function requireValue(condition, message = 'Invalid entry or incomplete backup.') {
  if (!condition) throw new InputError(message)
}
function shape(value, keys) {
  requireValue(value && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key)))
}
const choice = (map, key) => typeof key === 'string' && Object.hasOwn(map, key)
const validID = id => typeof id === 'string' && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id)
const recordKeys = ['id', 'createdAt', ...Object.keys(draft())]
const stringFields = Object.keys(draft()).filter(key => typeof draft()[key] === 'string')

export function validateRecord(r) {
  shape(r, recordKeys)
  requireValue(validID(r.id) && validTime(r.createdAt) && typeof r.favorite === 'boolean')
  requireValue(stringFields.every(key => typeof r[key] === 'string'))
  requireValue(r.text.trim() || r.prediction.trim(), 'Write a thought or prediction first.')
  requireValue(choice(statuses, r.status) && choice(kinds, r.kind))
  requireValue(!r.confidence || choice(estimates, r.confidence))
  const closed = ['resolved', 'released'].includes(r.status)
  requireValue(closed ? validTime(r.resolvedAt) && r.resolvedAt >= r.createdAt : r.resolvedAt === null)
  requireValue(!r.due || (!closed && validDay(r.due)), 'Choose a valid review date.')
  if (r.prediction) {
    requireValue(r.prediction.trim() && validTime(r.predictedAt) && r.predictedAt >= r.createdAt)
    requireValue(!closed || r.resolvedAt >= r.predictedAt)
    requireValue(!r.result || choice(results, r.result))
    if (closed) requireValue(r.result && r.result !== 'waiting')
    else requireValue(!r.result || (r.result === 'waiting' && r.status === 'waiting'))
    requireValue(r.status !== 'released' || r.result === 'unknown')
  } else {
    requireValue(r.predictedAt === null && !r.confidence && !r.result && !r.actual && !r.lesson && !r.next)
  }
  return r
}

// Preserve the expectations made before an outcome was known.
export function saveRecord(input, previous = null, now = new Date().toISOString()) {
  const r = {...input, id: previous?.id ?? crypto.randomUUID(), createdAt: previous?.createdAt ?? now}
  for (const key of stringFields) r[key] = r[key].trim()
  if (previous?.prediction) {
    for (const key of ['prediction', 'predictedAt', 'confidence', 'kind']) r[key] = previous[key]
  } else if (r.prediction) r.predictedAt = now
  if (['resolved', 'released'].includes(r.status)) {
    r.resolvedAt = previous?.resolvedAt ?? now
    r.due = ''
    if (r.prediction && (!r.result || r.result === 'waiting' || r.status === 'released')) r.result = 'unknown'
  } else {
    r.resolvedAt = null
    if (r.result !== 'waiting' || r.status !== 'waiting') r.result = ''
  }
  return validateRecord(r)
}

export function outcome(record, values, now) {
  requireValue(choice(results, values.result), 'Choose what happened to your prediction.')
  const waiting = values.result === 'waiting'
  return saveRecord({...record, ...values, status: waiting ? 'waiting' : 'resolved'}, record, now)
}

export function reopen(record) {
  return saveRecord({...record, status: record.prediction ? 'waiting' : 'open', result: '',
    actual: '', lesson: '', next: ''}, record)
}

export function reminder(text, source = null, previous = null) {
  requireValue(text.trim(), 'Write a reminder first.')
  return previous ? {...previous, text: text.trim()} : {
    id: crypto.randomUUID(), createdAt: new Date().toISOString(), text: text.trim(), source, favorite: false
  }
}

export function put(items, item) {
  return items.some(x => x.id === item.id) ? items.map(x => x.id === item.id ? item : x) : [item, ...items]
}

export function removeRecord(data, id) {
  return {...data, records: data.records.filter(r => r.id !== id),
    reminders: data.reminders.map(r => r.source === id ? {...r, source: null} : r)}
}

export function categoryChange(data, oldName, value) {
  const name = value.trim()
  requireValue(name || oldName, 'Enter a category name.')
  requireValue(name.length <= 60, 'Use a shorter category name.')
  const others = data.categories.filter(c => c !== oldName)
  requireValue(!others.some(c => c.toLowerCase() === name.toLowerCase()), 'That category already exists.')
  return {...data, categories: name ? [...others, name] : others,
    records: data.records.map(r => oldName && r.category === oldName ? {...r, category: name} : r)}
}

export function validateData(data) {
  shape(data, ['categories', 'preferences', 'records', 'reminders'])
  const {categories, preferences, records, reminders} = data
  shape(preferences, ['discreet', 'period'])
  requireValue(typeof preferences.discreet === 'boolean' && choice(periods, preferences.period))
  requireValue([categories, records, reminders].every(Array.isArray))
  const names = new Set()
  for (const name of categories) {
    requireValue(typeof name === 'string' && name.trim() && name.trim() === name && name.length <= 60)
    requireValue(!names.has(name.toLowerCase()))
    names.add(name.toLowerCase())
  }
  const ids = new Set()
  function unique(id) {
    requireValue(!ids.has(id), 'Duplicate identifier in backup.')
    ids.add(id)
  }
  const allowed = new Set(['', ...categories])
  for (const r of records) {
    validateRecord(r)
    requireValue(allowed.has(r.category), 'Missing category.')
    unique(r.id)
  }
  const sources = new Set(ids)
  for (const r of reminders) {
    shape(r, ['id', 'createdAt', 'text', 'source', 'favorite'])
    requireValue(validID(r.id) && validTime(r.createdAt) && typeof r.favorite === 'boolean')
    requireValue(typeof r.text === 'string' && r.text.trim())
    requireValue(r.source === null || sources.has(r.source), 'Missing source experience.')
    unique(r.id)
  }
  return data
}
