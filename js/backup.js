import {displayDate, validTime} from './dates.js'
import {estimates, InputError, kinds, questions, results, statuses, validateData} from './model.js'

export function backup(data, exportedAt = new Date().toISOString()) {
  return JSON.stringify({app: 'clear-mind', schemaVersion: 1, exportedAt, data: validateData(data)}, null, 2)
}

export function parseBackup(text) {
  let file
  try { file = JSON.parse(text) } catch { throw new InputError('Invalid JSON. Choose a Clear Mind backup.') }
  if (file?.app !== 'clear-mind' || file.schemaVersion !== 1 || !validTime(file.exportedAt)
    || Object.keys(file).length !== 4) throw new InputError('Invalid or unsupported Clear Mind backup.')
  return validateData(file.data)
}

export function readable(r) {
  const fields = [
    ['Created', displayDate(r.createdAt)], ['Status', statuses[r.status]], ['Category', r.category],
    ['Situation', r.text], ...Object.entries(questions).map(([key, label]) => [label, r[key]]),
    ['Prediction made', r.predictedAt && displayDate(r.predictedAt)], [kinds[r.kind], r.prediction],
    ['Confidence', estimates[r.confidence]], ['Review', r.due && displayDate(r.due)],
    ['Result', results[r.result]], ['What actually happened', r.actual],
    ['What I learned', r.lesson], ['Next time', r.next], ['Closed', r.resolvedAt && displayDate(r.resolvedAt)]
  ]
  return 'Clear Mind\n\n' + fields.filter(([, value]) => value)
    .map(([label, value]) => label + '\n' + value).join('\n\n')
}
