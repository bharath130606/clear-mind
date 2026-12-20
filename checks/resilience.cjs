const assert = require('node:assert/strict')
const fs = require('node:fs')

module.exports = async function resilience(browser, url) {
  const page = await browser.newPage({timezoneId: 'Asia/Kolkata', viewport:{width:360,height:800}})
  page.setDefaultTimeout(12000)
  const issues = []
  page.on('pageerror', e => issues.push(e.message))
  page.on('request', r => {
    if (!r.url().startsWith(url) || r.postData() || r.url().includes('private-sentinel')) issues.push('Unexpected network request')
  })
  page.on('console', e => { if (e.text().includes('private-sentinel')) issues.push('Private log') })
  const click = name => page.getByRole('button',{name,exact:true}).click()
  const expect = text => page.getByText(text,{exact:true}).first().waitFor()
  const importFile = buffer => page.locator('input[type=file]').setInputFiles({
    name:'<script>test</script>.json', mimeType:'application/json', buffer
  })
  await page.goto(url)
  await page.locator('#thought').waitFor()
  const {backup} = await import('../js/backup.js')
  const {draft,saveRecord,outcome,emptyData} = await import('../js/model.js')
  const data = emptyData()
  const unsafe = '<img src=x onerror="window.injected=true"><script>window.injected=true</script> private-sentinel'
  for (let i = 0; i < 5000; i++) {
    const at = new Date(Date.UTC(2010,0,i+1)).toISOString()
    const r = saveRecord({...draft(), text:'Presentation ' + i, category:'Career', prediction:'They may ask for a second demo.'},null,at)
    data.records.push(outcome(r, {result:i%2 ? 'partial' : 'missed', actual:i === 4999 ? unsafe + 'x'.repeat(800) : 'They asked for notes.'},at))
  }
  const file = Buffer.from(backup(data))
  await click('Settings')
  await importFile(file)
  await click('Replace all data')
  await expect('Backup verified and restored.')
  await click('History')
  await expect('5000 experiences')
  assert.equal(await page.locator('.row').count(),40)
  for (let i=0;i<3;i++) await click('Show more')
  assert.equal(await page.locator('.row').count(),160)
  const metrics = await page.evaluate(async () => {
    let start = performance.now()
    for (let i=0;i<12;i++) {
      window.scrollBy(0,400)
      await new Promise(resolve=>requestAnimationFrame(resolve))
    }
    const scroll = performance.now() - start
    const input = document.querySelector('[type=search]')
    start = performance.now()
    input.value = 'Presentation 4999'
    input.dispatchEvent(new Event('input'))
    return {scroll12FramesMs:Math.round(scroll), searchMs:Math.round(performance.now()-start)}
  })
  assert.ok(metrics.searchMs < 2000 && metrics.scroll12FramesMs < 3000)
  await expect('1 experience')
  await page.locator('.row').first().click()
  assert.ok((await page.locator('.actual').innerText()).includes(unsafe))
  assert.equal(await page.locator('main img, main script').count(),0)
  assert.equal(await page.evaluate(()=>window.injected),undefined)
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth))
  await click('Insights')
  await expect('5000 confirmed')
  await expect('2500 · 50%')
  await click('Home')
  await page.fill('#thought','Ask about the next rehearsal.')
  await click('Let it go')
  const start = Date.now()
  await click('Save as resolved')
  await expect('Saved as resolved.')
  metrics.saveMs = Date.now() - start
  assert.ok(metrics.saveMs < 3000)
  await click('Settings')
  const download = page.waitForEvent('download')
  await click('Export JSON')
  const exported = fs.readFileSync(await (await download).path())
  const current = JSON.parse(exported).data
  assert.equal(current.records.length,5001)
  assert.deepEqual(current.records.slice(1), data.records.reverse())
  await importFile(exported)
  await click('Replace all data')
  await expect('Backup verified and restored.')
  await click('Settings')
  await importFile(Buffer.from('{"app":"clear-mind"}'))
  await expect('Invalid or unsupported Clear Mind backup.')
  await expect('Data & backup')
  const rollback = await page.evaluate(async () => {
    const {commit,openDatabase,load} = await import('./js/storage.js')
    const {emptyData} = await import('./js/model.js')
    const db = await openDatabase()
    const before = await load(db)
    const results = []
    for (const reason of ['abort','mismatch','quota']) {
      const original = IDBObjectStore.prototype.put
      IDBObjectStore.prototype.put = function (item) {
        if (reason === 'quota') throw new DOMException('Insufficient space','QuotaExceededError')
        if (reason === 'mismatch') item = {...item, categories:['Unexpected']}
        const request = original.call(this,item)
        if (reason === 'abort') request.onsuccess = () => this.transaction.abort()
        return request
      }
      try {
        await commit(db,before,emptyData(),{replace:true})
        results.push('unexpected success')
      } catch (e) {
        const after = await load(db)
        results.push([reason,JSON.stringify(after) === JSON.stringify(before),e.name])
      } finally { IDBObjectStore.prototype.put = original }
    }
    db.close()
    return results
  })
  assert.deepEqual(rollback.map(row=>row[1]),[true,true,true])
  assert.equal(rollback[2][2],'QuotaExceededError')
  assert.deepEqual(issues,[])
  console.log('5,000-entry browser history, JSON, inert import and three failure injections passed',metrics)
  await page.close()
}
