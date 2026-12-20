// All dynamic text enters the DOM as a text node or a form control value.
const icons = {
  home: 'M3 10l9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z',
  history: 'M3 4v5h5 M3.5 9a9 9 0 1 1 0 6 M12 7v5l3 2',
  insights: 'M5 20v-7M12 20V4M19 20V9',
  settings: 'M10 2h4l.6 2.5 2.1.9L19 4.1l2.9 3.3-1.5 2 .6 2.1 2 1-.9 4-2.6.1-1.5 1.7.2 2.4-3.9 1.4L13 20h-2l-1.3 2.1-3.9-1.4.2-2.4-1.5-1.7-2.6-.1-.9-4 2-1 .6-2.1-1.5-2L5 4.1l2.3 1.3 2.1-.9z M15.5 12a3.5 3.5 0 1 0-7 0 3.5 3.5 0 1 0 7 0',
  down: 'M6 9l6 6 6-6', right: 'M9 6l6 6-6 6', back: 'M20 12H4m7 7-7-7 7-7',
  tag: 'M3 3h9l9 9-9 9-9-9z M8 8h.1v.1H8z',
  bulb: 'M9 17c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9z M10 21h4',
  target: 'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 0 1 19 0 M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0 M12 12h.1v.1H12z',
  feather: 'M3 21 15 9M6 18v-6l8-8a4.3 4.3 0 0 1 6 6l-3 3h-4l2 2-3 3z',
  lock: 'M6 10h12a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1 M8 10V7a4 4 0 0 1 8 0v3 M12 14v3',
  eye: 'M2 12q10-16 20 0-10 16-20 0 M15 12a3 3 0 1 0-6 0 3 3 0 1 0 6 0',
  hide: 'M3 3l18 18M9 5q7-2 13 7l-3 4M5 8l-3 4q6 9 14 7M9 10q-1 6 5 5',
  star: 'M12 2l3 6.5 7 1-5 5 1.2 7L12 18l-6.2 3.5 1.2-7-5-5 7-1z',
  bookmark: 'M6 3h12v18l-6-4-6 4z', close: 'M6 6l12 12M6 18 18 6',
  calendar: 'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18', plus: 'M12 4v16M4 12h16',
  search: 'M17 10A7 7 0 1 1 3 10a7 7 0 1 1 14 0m-2 5 6 6',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 7v5l3 2',
  arrow: 'M4 12h16m-7-7 7 7-7 7', check: 'M4 12l5 5 11-11',
  download: 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  edit: 'M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4',
  example: 'M6 3h10l4 4v14H4V3z M8 10h8M8 14h8M8 18h4'
}

export const $ = selector => document.querySelector(selector)
export function el(tag, attributes, ...children) {
  const node = document.createElement(tag)
  for (const [name, value] of Object.entries(attributes || {})) {
    if (name.startsWith('aria-') || name === 'role') node.setAttribute(name, value)
    else node[name] = value
  }
  node.append(...children.flat().filter(c => c !== null && c !== false && c !== undefined))
  return node
}
export const box = (className, ...content) => el('div', {className}, ...content)
export const heading = text => el('h2', {}, text)
export const hint = text => el('p', {className: 'hint'}, text)
export const prose = text => el('p', {className: 'prose', dir: 'auto'}, text)
export const label = text => el('span', {className: 'label'}, text)
export const block = (title, text) => text && box('block', label(title), prose(text))

export function icon(name) {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  const path = document.createElementNS(ns, 'path')
  path.setAttribute('d', icons[name])
  svg.append(path)
  return svg
}

export function button(text, onclick, className = 'plain', symbol = '') {
  return el('button', {type: 'button', className, onclick}, symbol && icon(symbol), text)
}
export function tool(name, symbol, action) {
  const node = button('', action, 'tool', symbol)
  node.setAttribute('aria-label', name)
  node.title = name
  return node
}
export const actions = (...items) => box('actions', ...items)
export const field = (title, input, note) => el('label', {className: 'field'}, el('span', {}, title),
  note && hint(note), input)

export function area(obj, key, placeholder = '', rows = 2, name = '') {
  const input = el('textarea', {placeholder, rows, value: obj[key], dir: 'auto', autocomplete: 'off',
    spellcheck: false, oninput: () => { obj[key] = input.value }})
  if (name) input.setAttribute('aria-label', name)
  return input
}
export function select(name, options, value, change) {
  const items = Array.isArray(options) ? options : Object.entries(options)
  const node = el('select', {'aria-label': name, onchange: () => change(node.value)},
    items.map(([key, text]) => el('option', {value: key}, text)))
  node.value = value
  return node
}

export function choices(title, items, obj, key, change, optional = false) {
  const group = box('choices')
  for (const [value, text] of Object.entries(items)) {
    const node = button(text, () => {
      obj[key] = optional && obj[key] === value ? '' : value
      for (const child of group.children) child.setAttribute('aria-pressed', child.value === obj[key])
      change?.()
    }, 'choice')
    node.value = value
    node.setAttribute('aria-pressed', obj[key] === value)
    group.append(node)
  }
  return el('fieldset', {}, el('legend', {}, title), group)
}

export function close() { $('#modal').close(); $('#modal').replaceChildren() }
export function modal(title, ...children) {
  const node = $('#modal')
  node.oncancel = close
  const screen = $('#tools [aria-label="Hide screen"]')
  node.replaceChildren(box('spread', el('h2', {id: 'modal-title'}, title),
    box('modal-tools', screen && tool('Hide screen', 'hide', screen.onclick), tool('Close', 'close', close))),
    ...children, box('error'))
  if (!node.open) node.showModal()
  if ($('#cover').open) {
    $('#cover').close()
    $('#cover').showModal()
  }
  node.scrollTop = 0
}
export function confirmAction(title, message, text, action, danger = false) {
  modal(title, prose(message), actions(button(text, action, danger ? 'danger' : 'primary'), button('Cancel', close)))
}
let timer
export function notify(text, error = false) {
  const target = $('#notice')
  clearTimeout(timer)
  target.className = error ? 'failure' : ''
  target.textContent = text
  timer = setTimeout(() => { target.textContent = '' }, error ? 8500 : 3200)
}
export function errorMessage(message) {
  if ($('#modal').open) {
    const error = $('#modal .error')
    error.setAttribute('role', 'alert')
    error.textContent = message
    error.scrollIntoView({block: 'nearest'})
  } else notify(message, true)
}

export function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], {type}))
  const link = el('a', {href: url, download: name})
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
