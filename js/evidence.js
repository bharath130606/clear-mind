import {day, inPeriod} from './dates.js'
import {confirmed, kinds} from './model.js'

export function normalize(value) {
  return value.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

const ignore = new Set(('the and with this that what when why where how for from has had have been was were will ' +
  'would could should can cant dont didnt about into just feel feeling might maybe want need think know going ' +
  'really like very still again they them their there then than someone something anyone people who person new ' +
  'some more much make get got did does are but not its ill all any too out time before after because worried ' +
  'worry nervous afraid scared unsure over situation happened being ive youll your youre myself him her she').split(' '))

// Treat common ways of describing an introduction as the same search term.
const introductions = new Set(['talk', 'spoke', 'speak', 'approach', 'introduc', 'introduce'])
export function keywords(text) {
  return new Set(normalize(text).split(' ').filter(word => word.length > 2 && !ignore.has(word))
    .map(word => word.length > 5 ? word.replace(/(ing|ed|s)$/, '') : word)
    .map(word => introductions.has(word) ? 'conversation' : word))
}

export function similar(data, query, category = '', except = null) {
  const wanted = keywords(query)
  const notes = new Map()
  for (const note of data.reminders) {
    if (note.source) notes.set(note.source, (notes.get(note.source) || '') + ' ' + note.text)
  }
  const matches = []
  for (const r of data.records) {
    if (!confirmed.includes(r.result) || r.id === except) continue
    const words = keywords([r.text, r.prediction, r.step, notes.get(r.id)].join(' '))
    const common = [...wanted].filter(word => words.has(word))
    const same = category && category === r.category
    if (!same && common.length < 2 && !common.some(word => word.length >= 5)) continue
    matches.push({r, score: common.length * 2 + Number(Boolean(same))})
  }
  return matches.sort((a, b) => b.score - a.score || b.r.resolvedAt.localeCompare(a.r.resolvedAt))
    .slice(0, 3).map(match => match.r)
}

const searchIndex = new WeakMap()
export function history(items, {query = '', category = '', filter = '', date = ''} = {}) {
  const terms = normalize(query).split(' ').filter(Boolean)
  return items.filter(r => {
    if (filter === 'favorite' ? !r.favorite : filter && r.status !== filter) return false
    if (category && category !== r.category) return false
    if (date && day(r.createdAt) !== date) return false
    if (!terms.length) return true
    if (!searchIndex.has(r)) {
      searchIndex.set(r, normalize([r.text, r.facts, r.assumption, r.control, r.step, r.category, r.prediction,
        r.actual, r.lesson, r.next].join(' ')))
    }
    return terms.every(term => searchIndex.get(r).includes(term))
  })
}

export function summarize(records) {
  const breakdown = confirmed.map(result => {
    const count = records.filter(r => r.result === result).length
    return {result, count, percent: records.length ? Math.round(100 * count / records.length) : 0}
  })
  return {total: records.length, breakdown}
}

export function insights(data, period, now = new Date()) {
  const within = date => inPeriod(date, period, now)
  const resolved = data.records.filter(r => r.status === 'resolved' && within(r.resolvedAt))
  const counted = resolved.filter(r => r.prediction && confirmed.includes(r.result))
  const groups = []
  for (const kind of Object.keys(kinds)) {
    const records = counted.filter(r => r.kind === kind)
    if (!records.length) continue
    const strong = records.filter(r => ['likely', 'certain'].includes(r.confidence))
    groups.push({kind, ...summarize(records), strong: strong.length >= 3 ? summarize(strong) : null})
  }
  const categories = new Map()
  let pending = 0
  for (const r of data.records) {
    if (!within(r.createdAt)) continue
    if (r.category) categories.set(r.category, (categories.get(r.category) || 0) + 1)
    if (r.prediction && !r.resolvedAt) pending++
  }
  return {
    groups, resolved: resolved.length, pending, reviewed: counted.length,
    saved: data.reminders.filter(r => within(r.createdAt)).length,
    recurring: [...categories].filter(([, count]) => count >= 3).sort((a, b) => b[1]-a[1]).slice(0, 3),
    recent: counted.sort((a, b) => b.resolvedAt.localeCompare(a.resolvedAt)).slice(0, 3)
  }
}
