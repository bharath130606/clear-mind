// Optional development check. Requires Playwright and Chromium, never loaded by the app.
const {chromium} = require('playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const http = require('node:http')
const root = path.resolve(__dirname, '..')
const types = {html:'text/html', js:'text/javascript', css:'text/css', webmanifest:'application/manifest+json',
  png:'image/png', svg:'image/svg+xml'}
const server = http.createServer((req,res) => {
  const file = req.url.slice('/clear-mind/'.length) || 'index.html'
  if (!req.url.startsWith('/clear-mind/') || !/^(?:js\/|icons\/)?[\w-]+\.\w+$/.test(file)
    || !fs.existsSync(path.join(root,file))) return res.writeHead(404).end()
  res.setHeader('Content-Type', types[file.split('.').pop()])
  res.end(fs.readFileSync(path.join(root,file)))
})

const sizes = [[1366,768],[1920,1080],[390,844],[360,800],[320,640]]
const captures = process.env.SCREENSHOTS
const fear = 'They will laugh at it.'
const situation = 'Showing a personal project to a friend.'
const actual = 'They appreciated the project.'
const lesson = 'I can give a friend the chance to respond before assuming how they’ll react.'
const privateText = 'I am rehearsing a conversation that may never happen.'
const errors = []
let url

async function fixture(browser, width, height) {
  const context = await browser.newContext({viewport:{width,height}, timezoneId:'Asia/Kolkata',
    isMobile: width < 600, hasTouch: width < 600, acceptDownloads:true})
  const page = await context.newPage()
  page.setDefaultTimeout(5000)
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', e => { if (e.type() === 'error' || e.text().includes(privateText)) errors.push(e.text()) })
  context.on('request', r => {
    if (!r.url().startsWith(url) || r.method() !== 'GET' || r.postData() ||
      !/^(?:(?:icons|js)\/)?[a-z0-9.-]*$/.test(r.url().slice(url.length))) errors.push('Unexpected request')
  })
  const button = name => page.getByRole('button', {name,exact:true})
  const click = name => button(name).click()
  const fill = (name, value) => page.getByLabel(name,{exact:true}).fill(value)
  const expect = text => page.getByText(text,{exact:true}).first().waitFor()
  const goto = async () => {
    await page.goto(url)
    await page.locator('#thought').waitFor()
  }
  const read = () => page.evaluate(async () => {
    const {load,openDatabase} = await import('./js/storage.js')
    const db = await openDatabase()
    try { return (await load(db)).data } finally { db.close() }
  })
  async function shot(name) {
    assert.equal(page.url(),url)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name + ' overflow ' + width)
    if (captures) {
      fs.mkdirSync(captures,{recursive:true})
      if (name === 'comparison' || name === 'pending' || name === 'decision') await page.locator('#notice:empty').waitFor({state:'attached'})
      await page.screenshot({path:path.join(captures, name+'-'+width+'.png'),fullPage:true})
    }
  }
  await goto()
  await page.evaluate(() => navigator.serviceWorker.ready)
  await shot('home')
  const release = await button('Let it go').boundingBox()
  assert.ok(release.y + release.height < height)
  await click('See an example')
  await click('Back to my thought')
  await page.fill('#thought', privateText)
  await click('Let it go')
  await click('Clear without saving')
  assert.equal(await page.inputValue('#thought'),'')
  await page.reload()
  await page.locator('#thought').waitFor()
  assert.equal(await page.inputValue('#thought'),'')
  assert.equal((await read()).records.length,0)
  assert.equal(await page.evaluate(value => JSON.stringify(localStorage).includes(value),privateText),false)

  await page.fill('#thought',fear)
  await click('Track a prediction')
  await fill('What are you planning to do?',situation)
  await click('Likely')
  await page.getByLabel('Review date').selectOption('0')
  await shot('prediction')
  await click('Save prediction')
  await expect('Ready to review')
  await shot('pending')
  await page.locator('summary').first().click()
  await page.locator('.row').first().click()
  await fill('What actually happened?',actual)
  await click('Did not happen')
  await page.locator('summary').click()
  await fill('What did you learn?',lesson)
  await shot('review')
  await click('Save outcome')
  await expect('Expectation vs reality')
  await expect(fear)
  await expect(actual)
  await shot('comparison')
  await click('Favorite')
  await click('Save as reminder')
  await click('Save reminder')
  await expect('Reminder saved.')
  let data = await read()
  assert.equal(data.records.length,1)
  assert.equal(data.records[0].confidence,'likely')
  assert.equal(data.records[0].result,'missed')
  assert.equal(data.reminders[0].source,data.records[0].id)
  assert.ok(data.records[0].favorite)
  await click('Home')
  await click('Show me something I learned')
  await shot('reminder')
  await click('Close')

  const concern = 'I want to share my new project at a meetup.'
  await page.fill('#thought',concern)
  await click('Have I faced this before?')
  await expect(actual)
  await shot('similar')
  await click('Back to my thought')
  assert.equal(await page.inputValue('#thought'),concern)
  await click('Help me think')
  await fill('What do you know for certain?', 'I have a working demo. I have not spoken at a meetup before.')
  await shot('reflection')
  const answers = ['I might forget what to say.', 'I can practice the first minute.',
    'Send a two-minute demo to one person.']
  for (let i=0;i<answers.length;i++) {
    const panel = page.locator('.question').nth(i+1)
    await panel.locator('summary').click()
    await panel.locator('textarea').fill(answers[i])
  }
  await click('Take action')
  await click('Save next step')
  await expect('My next step')
  await expect(answers[2])
  await shot('decision')
  await click('Track a prediction')
  assert.equal(await page.getByLabel('What do you think will happen?').inputValue(),answers[0])
  await page.getByLabel('Review date').selectOption('1')
  await click('Save prediction')
  await expect('Upcoming')
  assert.equal((await read()).records.length,2)
  await click('History')
  await shot('history')
  await click('Reminders')
  await shot('reminders')
  await click('Insights')
  await expect('1 confirmed')
  await shot('insights')
  await click('Settings')
  await expect('Ready to reopen offline')
  await shot('settings')
  await page.getByRole('checkbox').click()
  await button('Hide screen').waitFor()
  await click('History')
  await click('All')
  assert.ok(!(await page.locator('main').innerText()).includes(fear))
  await shot('discreet')
  await click('Hide screen')
  await shot('hidden')
  await click('Show screen')
  await click('Home')
  await page.locator('summary').first().click()
  assert.ok(!(await page.locator('main').innerText()).includes(answers[0]))
  await page.fill('#thought','An unfinished draft.')
  await page.evaluate(() => {
    Object.defineProperty(document,'hidden',{value:true,configurable:true})
    document.dispatchEvent(new Event('visibilitychange'))
    delete document.hidden
  })
  await expect('Screen hidden')
  await click('Show screen')
  await context.setOffline(true)
  await page.close()
  const offline = await context.newPage()
  offline.setDefaultTimeout(6000)
  offline.on('pageerror', e => errors.push(e.message))
  await offline.goto(url)
  await offline.locator('#thought').waitFor()
  assert.equal(await offline.inputValue('#thought'),'')
  const press = name => offline.getByRole('button',{name,exact:true}).click()
  await offline.fill('#thought','They will ask about the design.')
  await press('Track a prediction')
  await press('Save prediction')
  await offline.getByText('Waiting for an outcome',{exact:true}).waitFor()
  await press('History')
  await offline.locator('.row').first().click()
  await press('Edit')
  await offline.getByLabel('Situation',{exact:true}).fill('A short presentation.')
  await press('Save changes')
  await offline.getByText('A short presentation.').waitFor()
  await press('Record outcome')
  await press('Happened')
  await press('Save outcome')
  await offline.getByText('Expectation vs reality').waitFor()
  await press('Settings')
  async function exportData() {
    const download = offline.waitForEvent('download')
    await press('Export JSON')
    const file = await download
    const raw = fs.readFileSync(await file.path())
    await offline.getByText('Download requested. Check your downloads.').waitFor()
    return raw
  }
  const raw = await exportData()
  const before = JSON.parse(raw).data
  assert.equal(before.records.length,3)
  await offline.evaluate(() => localStorage.setItem('neighbor','unrelated'))
  await press('Reset all data')
  await offline.getByLabel('Type RESET to confirm').fill('RESET')
  await offline.locator('dialog').getByRole('button',{name:'Reset all data'}).click()
  await offline.locator('#thought').waitFor()
  assert.equal(await offline.evaluate(() => localStorage.getItem('neighbor')),'unrelated')
  await press('Settings')
  await offline.locator('input[type=file]').setInputFiles({name:'archive.json',mimeType:'application/json',buffer:raw})
  await press('Replace all data')
  await offline.getByText('Backup verified and restored.').waitFor()
  await press('Settings')
  assert.deepEqual(JSON.parse(await exportData()).data,before)
  await offline.reload()
  await offline.locator('#thought').waitFor()
  const cached = await offline.evaluate(async () => {
    const cache = await caches.open((await caches.keys())[0])
    return (await cache.keys()).map(r=>r.url)
  })
  assert.ok(cached.length >= 15 && cached.every(u=>u.startsWith(url) && !u.includes('?') && !u.endsWith('.json')))
  assert.deepEqual(errors,[])
  console.log(width+'×'+height+' passed • five workflows, privacy, offline round trip')
  await context.close()
}

async function run() {
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve))
  url = 'http://127.0.0.1:' + server.address().port + '/clear-mind/'
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM || undefined})
  try {
    await require('./resilience.cjs')(browser,url)
    await require('./lifecycle.cjs')(browser,url)
    for (const [width,height] of sizes) await fixture(browser,width,height)
  } finally { await browser.close() }
}
run().catch(error => { console.error(error,errors); process.exitCode = 1 }).finally(() => server.close())
