// Review days are local calendar labels. Event times are UTC instants.
export function day(value = new Date(), offset = 0) {
  const date = new Date(value)
  date.setDate(date.getDate() + offset)
  return [date.getFullYear().toString().padStart(4, '0'),
    String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
}

export function validDay(value) {
  return typeof value === 'string' && /^[1-9]\d{3}-\d\d-\d\d$/.test(value)
    && day(value + 'T12:00:00') === value
}

export function validTime(value) {
  return typeof value === 'string' && value.length === 24 && validDay(value.slice(0, 10))
    && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value
}

const format = new Intl.DateTimeFormat(undefined, {day: 'numeric', month: 'short', year: 'numeric'})
export function displayDate(date) {
  return format.format(new Date(date.length === 10 ? date + 'T12:00:00' : date))
}

export function midnightDelay(now = new Date()) {
  const tomorrow = new Date(now)
  tomorrow.setHours(24, 0, 0, 0)
  return tomorrow - now
}

export const periods = {'30': 'Last 30 days', '90': 'Last 90 days', year: 'This year', all: 'All time'}

export function inPeriod(value, period, now) {
  if (!value) return false
  const today = day(now)
  const from = period === 'all' ? '' : period === 'year' ? today.slice(0, 4) + '-01-01'
    : day(now, 1 - Number(period))
  const date = day(value)
  return date >= from && date <= today
}

export function queue(records, today = day()) {
  const groups = {ready: [], upcoming: [], waiting: [], open: []}
  for (const item of records) {
    if (item.resolvedAt) continue
    if (item.due) groups[item.due <= today ? 'ready' : 'upcoming'].push(item)
    else groups[item.status === 'waiting' ? 'waiting' : 'open'].push(item)
  }
  for (const list of [groups.ready, groups.upcoming]) list.sort((a, b) => a.due.localeCompare(b.due))
  return groups
}
