import {day, displayDate, periods} from './dates.js'
import {estimates, kinds, put, questions, reminder, removeRecord, reopen, results, statuses} from './model.js'
import {history, insights} from './evidence.js'
import {readable} from './backup.js'
import {attempt, data, page, persist, record, save} from './app.js'
import {edit, home, predict, reflect, reschedule, reviewOutcome} from './flows.js'
import {actions, area, block, box, button, close, confirmAction, download, el, field, heading, hint, icon, label,
  modal, notify, prose, select, tool} from './ui.js'

let filters = {}
export function clearFilters() { filters = {} }

function favorite(item, collection, after) {
  const name = item.favorite ? 'Remove from favorites' : 'Favorite'
  const star = tool(name, 'star', () => {
    const updated = {...item, favorite: !item.favorite}
    persist({...data, [collection]: put(data[collection], updated)}, () => after(updated))
  })
  star.setAttribute('aria-pressed', item.favorite)
  return star
}

export function historyRow(item, open = () => detail(item), pending = false, note = false) {
  const hidden = data.preferences.discreet
  const generic = note ? 'Personal reminder' : item.prediction ? 'Prediction' : 'Thought'
  const text = pending ? item.prediction || item.step || item.text : item.text || item.prediction
  const description = hidden ? generic : text.slice(0, 150)
  const row = button('', open, 'row')
  const date = displayDate((pending && item.due) || item.createdAt)
  const meta = [date, !hidden && item.category].filter(Boolean).join(' · ')
  row.append(box('preview', el('strong', {dir: 'auto'}, description), hint(meta)),
    note ? icon('bookmark') : el('span', {className: 'status ' + item.status}, statuses[item.status]), icon('right'))
  return row
}

export function library() {
  const notes = filters.filter === 'reminders'
  const rows = box('rows')
  const search = el('input', {type: 'search', placeholder: 'Search history', value: filters.query || '',
    'aria-label': 'Search history', spellcheck: false, autocomplete: 'off'})
  const count = hint('')
  const update = () => {
    rows.replaceChildren()
    const list = history(notes ? data.reminders : data.records,
      {...filters, filter: notes ? (filters.starred ? 'favorite' : '') : filters.filter,
        category: notes ? '' : filters.category})
    let shown = 0
    function more() {
      const batch = list.slice(shown, shown + 40)
      rows.append(...batch.map(r => notes ? historyRow(r, () => reminderDetail(r), false, true) : historyRow(r)))
      shown += batch.length
      if (shown < list.length) rows.append(button('Show more', e => { e.currentTarget.remove(); more() }))
    }
    more()
    count.textContent = list.length + (notes ? ' reminder' : ' experience') + (list.length === 1 ? '' : 's')
    if (!list.length) {
      const empty = !(notes ? data.reminders : data.records).length
      rows.append(box('empty', heading(empty ? notes ? 'No reminders yet' : 'No experiences yet' : 'No matches'),
        hint(empty ? notes ? 'Write a reminder or save a lesson from an experience.'
          : 'Thoughts and predictions you save will appear here.' : 'Try another search or change the filters.'),
        !empty && button('Clear filters', () => { clearFilters(); library() })))
    }
  }
  search.oninput = () => { filters.query = search.value; update() }
  const tabs = box('tabs')
  for (const [key, text] of Object.entries({'': 'All', open: 'Open', waiting: 'Waiting', resolved: 'Resolved',
    released: 'Released', favorite: 'Favorites', reminders: 'Reminders'})) {
    const tab = button(text, () => { filters.filter = key; library() }, 'tab')
    tab.setAttribute('aria-pressed', (filters.filter || '') === key)
    tabs.append(tab)
  }
  const category = select('Filter by category', [['', 'All categories'], ...data.categories.map(c => [c, c])],
    filters.category || '', value => { filters.category = value; update() })
  const date = el('input', {type: 'date', 'aria-label': 'Created on', value: filters.date || '',
    onchange: () => { filters.date = date.value; update() }})
  const starred = el('input', {type: 'checkbox', checked: Boolean(filters.starred),
    onchange: () => { filters.starred = starred.checked; update() }})
  page(library, 'History', [box('spread intro', el('h1', {}, 'History'), button('New reminder', () => writeReminder(),
    'secondary small', 'plus')), box('search', icon('search'), search), tabs,
    el('details', {className: 'more', open: Boolean(filters.date || (notes ? filters.starred : filters.category))},
      el('summary', {}, 'More filters', icon('down')), box('pair', notes ? el('label', {className: 'check'}, starred,
        'Favorite reminders') : field('Category', category), field('Created on', date))),
    count, rows], {wide: true})
  update()
}

function writeReminder(source = null, note = null) {
  const obj = {text: note?.text ?? source?.lesson ?? ''}
  const input = area(obj, 'text', 'Something you want to remember…', 4, 'Reminder')
  modal(note ? 'Edit reminder' : 'New reminder', input,
    source && hint('Linked to this experience. You can edit the reminder separately.'),
    actions(button('Save reminder', () => attempt(() => {
      const item = reminder(obj.text, source?.id, note)
      persist({...data, reminders: put(data.reminders, item)}, () => {
        if (source) detail(source)
        else { filters = {filter: 'reminders'}; library() }
        notify('Reminder saved.')
      })
    }), 'primary'), button('Cancel', close)))
  input.focus()
}

export function reminderDetail(item, index = null) {
  const source = record(item.source)
  const remove = () => confirmAction('Delete reminder?', 'This permanently removes the reminder. Any original experience stays in History.',
    'Delete reminder', () => persist({...data, reminders: data.reminders.filter(r => r.id !== item.id)}, () => {
      if (index === null) library()
      else home()
      notify('Reminder deleted.')
    }), true)
  modal('Personal reminder', box('spread', hint(displayDate(item.createdAt)),
    favorite(item, 'reminders', updated => {
      if (index === null) library()
      reminderDetail(updated, index)
    })), prose(item.text),
    source && button('View original experience', () => { close(); detail(source) }, 'plain', 'history'),
    actions(button('Edit', () => writeReminder(null, item), 'secondary', 'edit'),
      index !== null && data.reminders.length > 1 && button('Another reminder', () => {
        const next = (index + 1) % data.reminders.length
        reminderDetail(data.reminders[next], next)
      }), button('Delete', remove, 'plain red')))
}

function comparison(r) {
  const meta = [kinds[r.kind], estimates[r.confidence], displayDate(r.predictedAt)].filter(Boolean)
  return box('comparison', box('expected', label('What I expected'), prose(r.prediction), hint(meta.join(' · '))),
    box('actual', label('What actually happened'), prose(r.actual || results[r.result]),
      hint([r.actual && results[r.result], displayDate(r.resolvedAt)].filter(Boolean).join(' · '))))
}

function deleteRecord(r) {
  const linked = data.reminders.some(item => item.source === r.id)
  confirmAction('Delete this experience?', 'This permanently deletes the entry and its outcome.'
    + (linked ? ' Saved reminders keep their text and lose the link to this entry.' : ''), 'Delete permanently',
    () => persist(removeRecord(data, r.id), () => { library(); notify('Experience deleted.') }), true)
}

export function detail(r) {
  const completed = r.prediction && r.resolvedAt
  const closed = Boolean(r.resolvedAt)
  const related = data.reminders.filter(item => item.source === r.id)
  const reflection = Object.entries(questions).filter(([key]) => key !== 'step' && r[key])
  const back = button('Return to History', () => { clearFilters(); library() }, 'plain back', 'back')
  const reopenEntry = () => confirmAction('Reopen this experience?',
    r.prediction ? 'This removes the outcome, lesson and resolution date. Saved reminders stay separate.'
      : 'This removes the resolution date and puts the thought back on Home.', 'Reopen', () => save(reopen(r), r, 'Reopened.'), true)
  const closeEntry = () => confirmAction('Close without an outcome?',
    'This will be marked “Cannot determine” and excluded from confirmed results.', 'Close prediction',
    () => save({...r, status: 'resolved', result: 'unknown'}, r, 'Prediction closed.'))
  const primary = r.prediction ? button(closed ? 'Edit outcome' : 'Record outcome', () => reviewOutcome(r),
    closed ? 'secondary' : 'primary', closed ? 'edit' : 'check') : !closed && button('Resolve',
      () => save({...r, status: 'resolved'}, r, 'Resolved.'), 'primary', 'check')
  page(detail, 'History', [
    box('spread', back, favorite(r, 'records', detail)),
    el('h1', {}, completed ? 'Expectation vs reality' : r.prediction ? 'Prediction' : 'Thought'),
    hint([statuses[r.status], 'Created ' + displayDate(r.createdAt), r.category, r.due && 'Review ' + displayDate(r.due)].filter(Boolean).join(' · ')),
    !completed && r.step && box('expectation', block('My next step', r.step)),
    block(r.prediction || r.step ? 'Situation' : 'My thought', r.text || (completed ? r.step : '')),
    completed ? comparison(r) : r.prediction && box('expectation', block('What I expect', r.prediction),
      hint([kinds[r.kind], estimates[r.confidence], displayDate(r.predictedAt)].filter(Boolean).join(' · '))),
    !completed && r.actual && block('So far', r.actual),
    block('What I learned', r.lesson), block('Next time', r.next),
    actions(primary, !closed && button('Reschedule', () => reschedule(r, r), 'secondary', 'calendar'),
      button('Save as reminder', () => writeReminder(r), completed ? 'primary' : 'plain', 'bookmark')),
    related.length && box('rows', related.map(item => historyRow(item, () => reminderDetail(item), false, true))),
    (reflection.length || (completed && r.step && r.text)) && el('details', {className: 'more'},
      el('summary', {}, 'My reflection', icon('down')), reflection.map(([key, name]) => block(name, r[key])),
      completed && r.text && block('My next step', r.step)),
    box('options', !closed && !r.prediction && button('Help me think', () => reflect({...r}, r), 'plain', 'bulb'),
      !closed && !r.prediction && button('Track a prediction', () => predict({...r, prediction: r.assumption}, r, () => detail(r)), 'plain', 'target'),
      closed ? button('Reopen', reopenEntry) : r.prediction && button('Close without an outcome', closeEntry),
      button('Edit', () => edit(r), 'plain', 'edit'),
      button('Export text', () => download('clear-mind-' + day(r.createdAt) + '.txt', readable(r), 'text/plain'), 'plain', 'download'),
      button('Delete', () => deleteRecord(r), 'plain red'))
  ], {wide: Boolean(completed)})
}

function distribution(group) {
  const names = {fear: 'Feared outcomes', hope: 'Hoped-for outcomes', neutral: 'Neutral expectations'}
  return box('section', box('spread', heading(names[group.kind]), hint(group.total + ' confirmed')),
    ...group.breakdown.map(({result, count, percent}) => {
      const bar = el('progress', {max: 100, value: percent, 'aria-label': results[result]})
      return box('stat', el('span', {}, results[result]), bar, el('strong', {}, count + ' · ' + percent + '%'))
    }), group.strong && hint('Of ' + group.strong.total + ' rated likely or almost certain, '
      + group.strong.breakdown.map(x => x.count + ' ' + results[x.result].toLowerCase()).join(', ') + '.'))
}

export function report() {
  const period = data.preferences.period
  const stats = insights(data, period)
  const periodInput = select('Period', periods, period, value => {
    persist({...data, preferences: {...data.preferences, period: value}}, report)
  })
  const counts = [['Situations resolved', stats.resolved], ['Confirmed predictions', stats.reviewed],
    ['Awaiting an outcome', stats.pending], ['Reminders saved', stats.saved]]
  page(report, 'Insights', [box('spread intro', el('h1', {}, 'Insights'), periodInput),
    ...stats.groups.map(distribution),
    !stats.groups.length && box('empty', heading('No confirmed outcomes yet'),
      hint('Review a prediction to compare your expectations with what happened in this period.')),
    counts.some(([, count]) => count) && box('section', heading('In this period'),
      counts.map(([name, count]) => box('spread metric', name, el('strong', {}, String(count)))),
      hint('Completed experiences use the date you resolved them. Pending predictions and reminders use the date you saved them.')),
    stats.recurring.length && !data.preferences.discreet && box('section', heading('Recurring categories'),
      hint('Selected on three or more entries created in this period.'),
      stats.recurring.map(([name, count]) => box('spread metric', name, String(count)))),
    stats.recent.length && box('section', heading('Recent evidence'), stats.recent.map(r => {
      if (data.preferences.discreet) return historyRow(r)
      const row = button('', () => detail(r), 'evidence')
      row.append(box('preview', label('Expected'), el('strong', {}, r.prediction.slice(0, 140))),
        box('preview', label('Actual'), el('strong', {}, (r.actual || results[r.result]).slice(0, 140))), icon('right'))
      return row
    })),
    stats.groups.length && hint('Only confirmed results are counted. These numbers describe the experiences you recorded here.')
  ])
}
