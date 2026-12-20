import {backup, parseBackup} from './backup.js'
import {day} from './dates.js'
import {categoryChange, emptyData} from './model.js'
import {newest} from './storage.js'
import {attempt, available, data, lastBackup, offlineReady, page, persist, resetView, temporary} from './app.js'
import {clearFilters} from './library.js'
import {actions, box, button, close, confirmAction, download, el, errorMessage, field,
  heading, hint, icon, modal, notify, prose, tool} from './ui.js'

function counts({records, reminders}) {
  const entries = records.length === 1 ? '1 experience' : records.length + ' experiences'
  const notes = reminders.length === 1 ? '1 reminder' : reminders.length + ' reminders'
  return entries + ' · ' + notes
}

function exportAll(keepModal = false) {
  attempt(() => {
    const at = new Date().toISOString()
    const text = backup(data, at)
    download('clear-mind-backup-' + day(at) + '.json', text, 'application/json')
    persist(data, () => {
      settings()
      if (!keepModal) notify('Download requested. Check your downloads.')
    }, {lastBackup: at, keepModal})
  })
}

async function preview(file) {
  if (!file) return
  let text
  try { text = await file.text() } catch { return errorMessage('Could not read the file.') }
  attempt(() => {
    const incoming = parseBackup(text)
    incoming.records.sort(newest)
    incoming.reminders.sort(newest)
    const replace = () => persist(incoming, () => {
      resetView()
      notify('Backup verified and restored.')
    }, {replace: true, lastBackup: null})
    modal('Replace your data?', prose(file.name),
      hint(counts(incoming) + ' · '
        + incoming.categories.length + ' categories'),
      prose('This replaces all current entries, reminders, categories and preferences, and clears unsaved writing. You cannot undo this.'),
      button('Export current data first', () => exportAll(true), 'plain', 'download'),
      actions(button('Replace all data', replace, 'danger'), button('Cancel', close)))
  })
}

function reset() {
  const input = el('input', {autocomplete: 'off', spellcheck: false})
  const remove = button('Reset all data', () => {
    if (input.value !== 'RESET') return
    persist(emptyData(), () => {
      resetView()
      notify('Clear Mind data removed.')
    }, {replace: true, lastBackup: null, reset: true})
  }, 'danger')
  remove.disabled = true
  input.oninput = () => { remove.disabled = input.value !== 'RESET' }
  modal('Reset Clear Mind?', prose('This permanently removes all local experiences, reminders, categories, preferences and drafts. Downloaded files stay on your device.'),
    field('Type RESET to confirm', input), actions(remove, button('Cancel', close)))
  input.focus()
}

function changeCategory(oldName = '') {
  const input = el('input', {value: oldName, maxLength: 60, autocomplete: 'off', spellcheck: false})
  function apply(name) {
    attempt(() => persist(categoryChange(data, oldName, name), () => {
      if (oldName && temporary.category === oldName) temporary.category = name
      clearFilters()
      settings()
    }))
  }
  modal(oldName ? 'Edit category' : 'New category', field('Category name', input),
    actions(button('Save category', () => {
      if (!input.value.trim()) return errorMessage('Enter a category name.')
      apply(input.value.trim())
    }, 'primary'), oldName && button('Delete', () => confirmAction('Delete category?',
      'The category will be removed from all entries. The entries themselves will stay in History.',
      'Delete category', () => apply(''), true), 'plain red')))
  input.focus()
}

function backupSection() {
  if (!available()) return hint('Backup is unavailable while storage is blocked.')
  const bytes = new Blob([JSON.stringify(data)]).size
  const size = bytes >= 1048576 ? (bytes / 1048576).toFixed(1) + ' MB' : Math.ceil(bytes / 1024) + ' KB'
  const input = el('input', {type: 'file', accept: '.json,application/json', hidden: true,
    onchange: () => { preview(input.files[0]); input.value = '' }})
  return box('section', heading('Data & backup'),
    prose(counts(data) + ' · About ' + size.replace(' ', '\u00a0')),
    hint('Last backup requested on this device — ' + (lastBackup ? new Date(lastBackup).toLocaleString() : 'Never')),
    input, actions(button('Export JSON', () => exportAll(), 'primary', 'download'),
      button('Import backup', () => input.click(), 'secondary')),
    hint('Backups contain private text. Store them safely. To move devices, transfer the JSON file yourself and import it there. There is no sync.'))
}

export function settings() {
  const toggle = el('input', {type: 'checkbox', checked: data.preferences.discreet,
    onchange: () => {
      const discreet = toggle.checked
      toggle.checked = !discreet
      persist({...data, preferences: {...data.preferences, discreet}}, settings)
    }})
  page(settings, 'Settings', [el('h1', {}, 'Settings'),
    box('section', el('label', {className: 'spread toggle'}, heading('Discreet mode'), toggle),
      hint('Hides personal previews and covers the screen when you switch away. Use the crossed eye in the header to hide it at any time. This only provides visual privacy.'),
      el('details', {className: 'more'}, el('summary', {}, 'About local privacy', icon('down')),
        prose('Entries stay in this browser profile. Anyone with access to the profile may be able to read them. There is no encryption or sign-in.'),
        prose('Other GitHub Pages projects on the same origin can access browser storage. Separate storage names prevent accidental conflicts but provide no security boundary.'),
        prose('Clearing site data, private browsing or storage eviction can erase your history. Keep a current backup.'))),
    backupSection(),
    el('details', {className: 'section more'}, el('summary', {}, 'Categories', icon('down')),
      data.categories.map(name => box('spread metric', name, tool('Edit ' + name, 'edit', () => changeCategory(name)))),
      button('Add category', () => changeCategory(), 'plain', 'plus')),
    box('section', heading('Offline use'), el('p', {id: 'offline'}, offlineReady ? 'Ready to reopen offline' : 'Offline availability not yet confirmed'),
      hint('After the first online visit, reopen this address in the same browser. For quicker access, use Install app or Add to Home Screen where supported. Review dates appear only when you open Clear Mind.')),
    available() && button('Reset all data', reset, 'plain red')
  ])
}
