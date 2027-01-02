const {chromium}=require('C:/Users/fachr/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({headless:true,channel:'chrome'});try{
 for(const width of [360,390,1280]){
  const page=await browser.newPage({viewport:{width,height:844}});
  await page.route('https://ticker.test/api/today-orders?v=2',route=>route.fulfill({json:{day:new Date(Date.now()+7*3600000).toISOString().slice(0,10),orders:[{name:'D***',time:'08.25',outlet:'RS Mitra Plumbon (Container)'},{name:'A***',time:'08.30',outlet:'Ruko Grand Wisata Bekasi'}]}}));
  await page.route('https://ticker.test/',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><body style="margin:12px"><main>'+fs.readFileSync('index.html','utf8').match(/<section class="today-orders"[\s\S]*?<\/section>/)[0]+'</main></body>'}));
  await page.goto('https://ticker.test/');await page.addStyleTag({content:fs.readFileSync('assets/css/today-orders.css','utf8')});await page.addScriptTag({content:fs.readFileSync('assets/js/today-orders.js','utf8')});
  await page.waitForSelector('[data-today-orders]:not([hidden])');
  assert((await page.locator('[data-today-track]').innerText()).includes('08.25 WIB'));
  assert(!(await page.locator('[data-today-track]').innerText()).includes('Desi'));
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.locator('[data-today-pause]').click();assert.equal(await page.locator('[data-today-pause]').getAttribute('aria-pressed'),'true');
  await page.screenshot({path:'../today-orders-'+width+'.png'});
  await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.locator('[data-today-track]').evaluate(el=>getComputedStyle(el).animationName),'none');
  await page.close();console.log('PASS layout/pause/reduced-motion '+width);
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
