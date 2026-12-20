import {midnightDelay} from './dates.js'
import {draft, emptyData, InputError, put, saveRecord} from './model.js'
import {commit, initialPrivacy, load, mirror, openDatabase} from './storage.js'
import {$, button, close, confirmAction, errorMessage, notify, tool} from './ui.js'
import {home} from './flows.js'
import {library, report, detail, clearFilters} from './library.js'
import {settings} from './settings.js'

export let data = emptyData()
export let temporary = draft()
export let lastBackup = null
export let offlineReady = false
let db, state, busy = false, view, editing, refreshTimer
const destinations = {Home: home, History: library, Insights: report, Settings: settings}

export function clearDraft() { temporary = draft() }
export function resetView() {
  clearDraft()
  clearFilters()
  home()
}
export function record(id) { return data.records.find(r => r.id === id) }

function navigate(name) {
  if (busy) return
  const open = () => { close(); destinations[name]() }
  if (editing) confirmAction('Leave this screen?', 'Unsaved changes on this screen will be lost.', 'Leave', open, true)
  else open()
}

const cover = $('#cover')
export function hide() {
  if (!cover.open) cover.showModal()
}
cover.oncancel = event => event.preventDefault()
$('#cover button').onclick = () => cover.close()
$('.brand').onclick = () => navigate('Home')

export function page(render, tab, content, {wide = false, guard = false} = {}) {
  const same = view === render
  view = render
  editing = guard
  $('#notice').textContent = ''
  $('nav').replaceChildren(...['Home', 'History', 'Insights'].map(name => {
    const link = button(name, () => navigate(name), 'nav', name.toLowerCase())
    if (name === tab) link.setAttribute('aria-current', 'page')
    return link
  }))
  $('#tools').replaceChildren(...(data.preferences.discreet ? [tool('Hide screen', 'hide', hide)] : []),
    tool('Settings', 'settings', () => navigate('Settings')))
  const main = $('main')
  main.className = wide ? 'wide' : ''
  main.replaceChildren(...content.filter(Boolean))
  if (!same || guard) {
    window.scrollTo(0, 0)
    main.focus({preventScroll: true})
  }
}

function failure(error) {
  if (error instanceof InputError) errorMessage(error.message)
  else if (error?.name === 'QuotaExceededError') errorMessage('Storage is full. No changes saved. Export a backup and free space.')
  else errorMessage('Could not save changes. Check browser storage and try again.')
}

export function attempt(action) {
  try { return action() } catch (error) { failure(error) }
}

export async function persist(next, success, options = {}) {
  if (busy) return
  if (!db) return errorMessage('Storage unavailable. Your changes were not saved.')
  busy = true
  try {
    state = await commit(db, state, next, options)
  } catch (error) {
    failure(error)
    return
  } finally { busy = false }
  data = state.data
  lastBackup = state.lastBackup
  mirror(options.reset ? null : data.preferences)
  if (!options.keepModal) close()
  success()
}

export function save(input, previous, message, after = detail) {
  attempt(() => {
    const item = saveRecord(input, previous)
    persist({...data, records: put(data.records, item)}, () => {
      if (!previous) clearDraft()
      after(item)
      if (message) notify(message)
    })
  })
}

function refresh() {
  clearTimeout(refreshTimer)
  refreshTimer = setTimeout(refresh, midnightDelay() + 50)
  if (view === home && !document.hidden) home(true)
}
window.addEventListener('focus', refresh)
window.addEventListener('pageshow', refresh)
document.addEventListener('visibilitychange', () => {
  if (document.hidden && data.preferences.discreet) hide()
  else if (!document.hidden) refresh()
})
window.addEventListener('pagehide', () => { if (data.preferences.discreet) hide() })

if (initialPrivacy() && document.hidden) hide()
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js', {scope: './'}).then(() => navigator.serviceWorker.ready)
    .then(() => {
      offlineReady = true
      const status = $('#offline')
      if (status) status.textContent = 'Ready to reopen offline'
    }).catch(() => { offlineReady = false })
}

async function start() {
  try {
    db = await openDatabase()
    state = await load(db)
    data = state.data
    lastBackup = state.lastBackup
    mirror(data.preferences)
    if (document.hidden && data.preferences.discreet) hide()
  } catch {
    db = null
    $('#warning').textContent = 'Local data unavailable. Saving and backup are disabled. Check browser storage and reload.'
  }
  home()
  refresh()
}
export function available() { return Boolean(db) }
start()
