import {day, displayDate, queue, validDay} from './dates.js'
import {estimates, kinds, outcome, questions, results, statuses} from './model.js'
import {history, similar} from './evidence.js'
import {$, actions, area, block, box, button, choices, close, el, errorMessage, field, hint,
  icon, label, modal, prose, select} from './ui.js'
import {attempt, clearDraft, data, page, save, temporary} from './app.js'
import {detail, historyRow, reminderDetail} from './library.js'

const question = "What's on your mind?"
function category(obj) {
  const input = select('Category', [['', 'Add category'], ...data.categories.map(c => [c, c])],
    obj.category, value => { obj.category = value })
  return box('category', icon('tag'), input, icon('down'))
}

function example() {
  modal('An example', hint('This example stays out of your history.'),
    block('On my mind', 'I want to show a friend my project, but I keep putting it off.'),
    block('What I know', 'The demo works. My friend hasn’t seen it yet.'),
    block('What I’m assuming', 'They’ll laugh at it.'),
    block('What I can control', 'I can explain how I built it.'),
    block('My next step', 'Send a short demo today.'),
    block('What actually happened', 'They liked the project and asked about the design.'),
    button('Back to my thought', close, 'primary'))
}

function matches(obj, previous) {
  const list = similar(data, [obj.text, obj.assumption, obj.prediction].join(' '), obj.category, previous?.id)
  modal('Have I faced this before?', list.length ? hint('From your completed predictions.') : hint('No close matches found.'),
    ...list.map(r => box('match', label(displayDate(r.resolvedAt)),
      block('Situation', r.text || r.step), block('I expected', r.prediction),
      block('What actually happened', r.actual || results[r.result]), block('I learned', r.lesson))),
    actions(button('Back to my thought', close, 'primary'),
      button('Search history', () => {
        const input = el('input', {type: 'search', placeholder: 'Search experiences', 'aria-label': 'Search experiences',
          autocomplete: 'off', spellcheck: false})
        const rows = box('rows')
        const search = () => {
          const found = history(data.records, {query: input.value}).filter(r => r.id !== previous?.id)
          rows.replaceChildren()
          const show = r => modal('Past experience', block('Situation', r.text || r.step),
            block('I expected', r.prediction), block('What actually happened', r.actual || results[r.result]),
            block('I learned', r.lesson), button('Back to my thought', close, 'primary'))
          function more(start) {
            const batch = found.slice(start, start + 30)
            rows.append(...batch.map(r => historyRow(r, () => show(r))))
            const next = start + batch.length
            if (next < found.length) rows.append(button('Show more', e => { e.currentTarget.remove(); more(next) }))
          }
          more(0)
          if (!found.length) rows.append(hint('No entries found.'))
        }
        input.oninput = search
        modal('Search history', input, rows, button('Back to my thought', close))
        search()
        input.focus()
      })))
}

function context(obj, previous) {
  return box('spread context', category(obj), data.records.some(r => r.resolvedAt && r.prediction)
    && button('Have I faced this before?', () => matches(obj, previous), 'plain small', 'history'))
}

function release(obj, previous) {
  modal('Let it go', prose(previous ? 'Discard these changes or keep this entry as resolved.'
    : 'Clearing removes this draft. Nothing will be saved in History.'),
    actions(button(previous ? 'Discard changes' : 'Clear without saving', () => {
      close()
      if (previous) detail(previous)
      else { clearDraft(); home(); $('#thought').focus() }
    }, 'primary'), button('Save as resolved', () => {
      if (!obj.text.trim()) return errorMessage('Write a thought first.')
      save({...obj, status: 'resolved'}, previous, 'Saved as resolved.', () => home())
    }, 'secondary')))
}

function homeList() {
  const groups = queue(data.records)
  const rows = []
  const descriptions = {
    ready: ['Ready to review', 'calendar'], upcoming: ['Upcoming', 'clock'],
    waiting: ['Waiting for an outcome', 'target'], open: ['Open thoughts & actions', 'bulb']
  }
  for (const [key, items] of Object.entries(groups)) {
    if (!items.length) continue
    const [title, symbol] = descriptions[key]
    const list = box('rows')
    let shown = 0
    function more() {
      for (const r of items.slice(shown, shown + 8)) {
        const review = () => r.prediction ? reviewOutcome(r, home) : detail(r)
        list.append(historyRow(r, review, true))
      }
      shown += 8
      if (shown < items.length) list.append(button('Show more', event => { event.currentTarget.remove(); more() }))
    }
    const section = el('details', {className: 'queue'}, el('summary', {}, icon(symbol), el('span', {}, title),
      el('span', {className: 'count'}, String(items.length)), icon('down')), list)
    section.ontoggle = () => { if (section.open && !shown) more() }
    rows.push(section)
  }
  if (data.reminders.length) rows.push(button('Show me something I learned', () => {
    reminderDetail(data.reminders[0], 0)
  }, 'plain learn', 'bookmark'))
  return rows
}

export function home(refreshOnly = false) {
  if (refreshOnly && $('#queues')) {
    const queues = $('#queues')
    if (queues.dataset.today !== day()) {
      queues.replaceChildren(...homeList())
      queues.dataset.today = day()
    }
    return
  }
  const placeholder = matchMedia('(max-width: 370px)').matches ? "Write it as you think it…" : "Write it exactly as you're thinking it..."
  const text = area(temporary, 'text', placeholder, 5, question)
  text.id = 'thought'
  const help = () => {
    if (!temporary.text.trim()) { text.focus(); return errorMessage('Write a thought first.') }
    reflect(temporary)
  }
  const queues = box('queues', ...homeList())
  queues.id = 'queues'
  queues.dataset.today = day()
  page(home, 'Home', [
    box('spread intro', el('h1', {}, question), button('See an example', example, 'plain small', 'example')),
    box('pad', text, context(temporary)),
    box('main-actions', button('Help me think', help, 'primary', 'bulb'),
      button('Track a prediction', () => predict({...temporary, prediction: temporary.text, text: ''}, null, home),
        'secondary', 'target'), button('Let it go', () => release(temporary), 'plain release', 'feather')),
    box('privacy', icon('lock'), 'Your thoughts stay on this device.'), queues
  ])
}

const backButton = (back, title = 'Back') => button(title, () => back(), 'plain back', 'back')
function title(text) { return el('h1', {}, text) }

function schedule(obj, allowNone = true) {
  const custom = el('input', {type: 'date', min: day(), value: obj.due, 'aria-label': 'Custom date'})
  const presets = [['0', 'Later today'], ['1', 'Tomorrow'], ['3', 'In 3 days'], ['7', 'In 1 week'], ['custom', 'Custom date']]
  const options = [...(allowNone ? [['', 'No date']] : []), ...presets]
  const key = obj.due ? presets.find(([n]) => n !== 'custom' && day(new Date(), Number(n)) === obj.due)?.[0] ?? 'custom' : ''
  custom.hidden = key !== 'custom'
  custom.oninput = () => { obj.due = custom.value }
  const dropdown = select('Review date', options, key, value => {
    custom.hidden = value !== 'custom'
    obj.due = custom.hidden ? (value ? day(new Date(), Number(value)) : '') : custom.value
    if (!custom.hidden) custom.focus()
  })
  const valid = () => {
    // The form may have remained open across a change of local day.
    if (dropdown.value && dropdown.value !== 'custom') obj.due = day(new Date(), Number(dropdown.value))
    if ((dropdown.value === 'custom' || !allowNone) && (!validDay(obj.due) || obj.due < day())) {
      errorMessage('Choose today or a later date.')
      return false
    }
    return true
  }
  return {node: box('schedule', dropdown, custom), valid}
}

export function reschedule(obj, previous, after = detail) {
  const change = {due: obj.due && obj.due >= day() ? obj.due : day(new Date(), 1)}
  const date = schedule(change, false)
  modal('When should you revisit this?', date.node, actions(button('Save review date', () => {
    if (!date.valid()) return
    save({...obj, due: change.due, status: 'waiting'}, previous, 'Review date saved.', after)
  }, 'primary'), button('Cancel', close)))
}

export function reflect(obj, previous = null) {
  const back = () => previous ? detail(previous) : home()
  const answers = Object.entries(questions).map(([key, text], i) =>
    el('details', {className: 'question', open: i === 0 || Boolean(obj[key])},
      el('summary', {}, text, icon('down')), area(obj, key, i === 0 ? 'Just the facts.' : 'Optional', 2, text)))
  const takeAction = () => {
    const plan = {...obj}
    const step = area(plan, 'step', 'One small action', 2, 'Next step')
    const date = schedule(plan)
    const track = el('input', {type: 'checkbox'})
    const saveAction = button('Save next step', () => {
      if (!plan.step.trim()) { step.focus(); return errorMessage('Write a next step.') }
      if (!date.valid()) return
      if (track.checked) {
        close()
        obj.step = plan.step
        predict({...plan, prediction: plan.assumption}, previous, () => reflect(obj, previous))
      } else save({...plan, status: 'open'}, previous, 'Next step saved.')
    }, 'primary')
    track.onchange = () => { saveAction.textContent = track.checked ? 'Continue to prediction' : 'Save next step' }
    modal('Take action', field('Your next step', step), field('Check progress', date.node),
      el('label', {className: 'check'}, track, 'Check what actually happens'), actions(saveAction, button('Cancel', close)))
    step.focus()
  }
  page(reflect, 'Home', [backButton(back), title('Help me think'),
    box('pad compact', area(obj, 'text', 'Your thought', 2, 'Your thought'), context(obj, previous)),
    box('spread', hint('All answers are optional.'), button('Skip to decision', () => {
      $('#decision').scrollIntoView({block: 'center'}); $('#decision button').focus()
    }, 'plain small')),
    box('questions', ...answers), el('div', {id: 'decision'}, actions(button('Take action', takeAction, 'primary'),
      button('Revisit later', () => reschedule(obj, previous), 'secondary', 'calendar'),
      button('Let it go', () => release(obj, previous), 'plain', 'feather'))),
    button('Save as open', () => save({...obj, status: 'open'}, previous, 'Thought saved.'), 'plain small')
  ], {guard: true})
}

export function predict(obj, previous, back) {
  const date = schedule(obj)
  const prediction = area(obj, 'prediction', 'I think…', 3)
  const submit = () => {
    if (!obj.prediction.trim()) { prediction.focus(); return errorMessage('Write your prediction first.') }
    if (!date.valid()) return
    save({...obj, status: 'waiting'}, previous, 'Prediction saved.', () => home())
  }
  page(predict, 'Home', [backButton(back), title('Track a prediction'),
    box('form prediction-form', field('What are you planning to do?', area(obj, 'step', 'Optional', 1)),
      field('What do you think will happen?', prediction),
      choices('How likely does that feel?', estimates, obj, 'confidence', null, true),
      field('When should you check the outcome?', date.node),
      box('spread context', select('Type of prediction', kinds, obj.kind, value => { obj.kind = value }), category(obj)),
      actions(button('Save prediction', submit, 'primary'), button('Cancel', () => back())))
  ], {guard: true})
}

export function reviewOutcome(r, back = detail) {
  const values = {actual: r.actual, result: r.result, lesson: r.lesson, next: r.next, due: r.due}
  if (!values.due || values.due <= day()) values.due = day(new Date(), 1)
  const date = schedule(values)
  const waiting = box('waiting', field('Check again', date.node))
  const submit = button('Save outcome', () => attempt(() => {
    if (values.result === 'waiting' && !date.valid()) return
    const updated = outcome(r, values)
    save(updated, r, values.result === 'waiting' ? 'Review updated.' : 'Outcome saved.')
  }), 'primary')
  function update() {
    waiting.hidden = values.result !== 'waiting'
    submit.textContent = waiting.hidden ? 'Save outcome' : 'Save review'
  }
  update()
  page(reviewOutcome, 'History', [backButton(() => back(r)), title('Review prediction'),
    box('expectation', label('What you expected'), prose(r.prediction), hint([estimates[r.confidence],
      displayDate(r.predictedAt)].filter(Boolean).join(' · '))),
    box('form', field('What actually happened?', area(values, 'actual', 'Describe the result in your own words…', 3)),
      choices('How did your prediction turn out?', results, values, 'result', update), waiting,
      el('details', {className: 'more', open: Boolean(r.lesson || r.next)}, el('summary', {}, 'Add a lesson (optional)', icon('down')),
        field('What did you learn?', area(values, 'lesson')),
        field('What would you do differently next time?', area(values, 'next'))),
      actions(submit, button('Cancel', () => back(r))))
  ], {guard: true})
}

export function edit(r) {
  const obj = {...r}
  const options = r.prediction && r.resolvedAt ? null : select('Status', statuses, r.status, value => { obj.status = value })
  const fields = Object.entries(questions).map(([key, title]) => field(title, area(obj, key)))
  page(edit, 'History', [backButton(() => detail(r)), title('Edit experience'),
    box('form', field('Situation', area(obj, 'text', 'Your thought', 3)),
      r.prediction && block('Original prediction', r.prediction),
      box('spread context', options, category(obj)), ...fields,
      actions(button('Save changes', () => save(obj, r, 'Changes saved.'), 'primary'),
        button('Cancel', () => detail(r))))
  ], {guard: true})
}
