import {emptyData, InputError, validateData} from './model.js'

const stores = ['records', 'reminders', 'meta']
const prefKey = 'clear-mind:v1:preferences'

// IndexedDB is authoritative so replacing preferences and entries is atomic.
// The lightweight mirror provides the privacy preference during startup.
export function mirror(preferences) {
  try {
    if (!preferences) localStorage.removeItem(prefKey)
    else localStorage.setItem(prefKey, JSON.stringify(preferences))
  } catch { /* Optional cache. Private browsing can disable localStorage. */ }
}
export function initialPrivacy() {
  try { return JSON.parse(localStorage.getItem(prefKey))?.discreet === true }
  catch { return false }
}

export function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('clear-mind-v1', 1)
    request.onupgradeneeded = () => {
      for (const name of stores) request.result.createObjectStore(name, {keyPath: 'id'})
    }
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new InputError('Close other Clear Mind tabs and reload.'))
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close()
      resolve(request.result)
    }
  })
}

function transaction(db, mode, run) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode)
    let result, failure
    tx.oncomplete = () => resolve(result)
    tx.onabort = () => reject(failure || tx.error || new Error('Interrupted transaction'))
    tx.onerror = event => { failure ??= event.target.error }
    const guard = fn => () => {
      try { fn() } catch (error) {
        failure = error
        tx.abort()
      }
    }
    guard(() => run(tx, value => { result = value }, guard))()
  })
}

function readAll(tx, guard, done) {
  const records = tx.objectStore('records').getAll()
  const reminders = tx.objectStore('reminders').getAll()
  const meta = tx.objectStore('meta').get('state')
  meta.onsuccess = guard(() => {
    const {categories, preferences, revision = '', lastBackup = null} = meta.result || emptyData()
    done({data: {categories, preferences, records: records.result, reminders: reminders.result}, revision, lastBackup})
  })
}

export const newest = (a, b) => b.createdAt.localeCompare(a.createdAt)
export function load(db) {
  return transaction(db, 'readonly', (tx, done, guard) => readAll(tx, guard, state => {
    validateData(state.data)
    state.data.records.sort(newest)
    state.data.reminders.sort(newest)
    done(state)
  }))
}

function writeCollection(store, before, after, replace) {
  const previous = new Map(before.map(item => [item.id, item]))
  if (replace) store.clear()
  for (const item of after) {
    if (replace || previous.get(item.id) !== item) store.put(item)
    previous.delete(item.id)
  }
  if (!replace) for (const id of previous.keys()) store.delete(id)
}

function canonical(data) {
  const sorted = items => [...items].sort((a, b) => a.id.localeCompare(b.id))
  return JSON.stringify({categories: data.categories, preferences: data.preferences,
    records: sorted(data.records), reminders: sorted(data.reminders)})
}

export function commit(db, current, data, {replace = false, lastBackup = current.lastBackup} = {}) {
  if (replace) validateData(data)
  const revision = crypto.randomUUID()
  return transaction(db, 'readwrite', (tx, done, guard) => {
    const meta = tx.objectStore('meta')
    const request = meta.get('state')
    request.onsuccess = guard(() => {
      if ((request.result?.revision ?? '') !== current.revision) {
        throw new InputError('Another tab changed your data. Reload before saving. Copy unsaved writing first.')
      }
      for (const key of ['records', 'reminders']) {
        if (replace || current.data[key] !== data[key]) {
          writeCollection(tx.objectStore(key), current.data[key], data[key], replace)
        }
      }
      meta.put({id: 'state', revision, categories: data.categories, preferences: data.preferences, lastBackup})
      const finish = () => done({data, revision, lastBackup})
      // Verify every restored field in the same transaction, while rollback is still possible.
      if (replace) readAll(tx, guard, restored => {
        if (restored.revision !== revision || canonical(restored.data) !== canonical(data)) {
          throw new InputError('Restore verification failed. No changes were saved.')
        }
        finish()
      })
      else finish()
    })
  })
}
