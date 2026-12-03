const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs = require('fs');
const assert = require('assert/strict');
const url = process.env.AIMAGE_URL || 'http://127.0.0.1:4173/';
const shots = require('path').resolve('test-results'); fs.mkdirSync(shots,{recursive:true}); fs.mkdirSync('work',{recursive:true});
const results = { engine: '', viewports: [], checks: [], errors: [] };
const delay = ms => new Promise(r => setTimeout(r, ms));
(async () => {
 const browser = await chromium.launch({headless:true, ...(process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH} : {}), args:['--no-sandbox']});
 results.engine = await browser.version();
 for (const [width,height] of [[390,844],[844,390],[768,1024],[1024,768],[1440,900]]) {
  const ctx = await browser.newContext({viewport:{width,height},hasTouch:width<1100,isMobile:width<900,deviceScaleFactor:1});
  const page = await ctx.newPage(); const errors = [], failed = [], requests = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('response', r => {if(r.status()>=400)failed.push(`${r.status()} ${r.url()}`);});
  page.on('request', r => requests.push(r.url()));
  await page.goto(url); await page.locator('#loading').waitFor({state:'hidden'}); await delay(350);
  assert.match(await page.locator('#counter').innerText(), /^01\s/);
  const wantSingle = false;
  assert.equal(await page.locator('#mode').innerText(), wantSingle ? 'SINGLE PAGE' : 'DOUBLE PAGE');
  assert.equal(await page.locator('.social-link').getAttribute('href'),'https://www.instagram.com/aimage_magazine/');
  const social=await page.locator('.social-link').boundingBox();assert(social.x>=0 && social.x+social.width<=width);
  assert.equal(requests.some(x=>x.includes('pages-hd')),false,'HD must not load before zoom');
  const geometry = await page.evaluate(() => {
    const r=document.querySelector('#book-object').getBoundingClientRect();
    const stage=document.querySelector('#stage').getBoundingClientRect();
    return {scroll:document.documentElement.scrollWidth,viewport:innerWidth,book:{x:r.x,y:r.y,w:r.width,h:r.height},stage:{x:stage.x,y:stage.y,w:stage.width,h:stage.height}};
  });
  assert(geometry.scroll<=width,'horizontal overflow');
  assert(geometry.book.y>=geometry.stage.y && geometry.book.y+geometry.book.h<=geometry.stage.y+geometry.stage.h,'vertical clipping');
  if (wantSingle) assert(geometry.book.x>=0 && geometry.book.x+geometry.book.w<=width,'single cover clipping');
  if(width===390) await page.screenshot({path:`${shots}/aimage-preview-mobile.png`});
  if(width===1440) await page.screenshot({path:`${shots}/aimage-preview-desktop.png`});
  // Real animated navigation; preserve the final visible state rather than inspecting hidden clones.
  await page.locator('#next').click(); await page.waitForTimeout(1000);
  assert.match(await page.locator('#counter').innerText(),wantSingle?/^02\s/:/^02–03\s/);
  if(width===1440) await page.screenshot({path:`${shots}/aimage-preview-first-spread.png`});
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(1000);
  assert.match(await page.locator('#counter').innerText(),wantSingle?/^03\s/:/^04–05\s/);
  if(width===1440) await page.screenshot({path:`${shots}/aimage-preview-spread.png`});
  const beforeZoom = await page.locator('#counter').innerText();
  await page.locator('#zoom').click(); await page.locator('#hd-loading').waitFor({state:'hidden'});
  assert.equal(await page.locator('#zoom-value').innerText(),'180%');
  await page.locator('#zoom-in').click(); assert.equal(await page.locator('#zoom-value').innerText(),'220%');
  const vp = await page.locator('#zoom-viewport').boundingBox();
  await page.mouse.move(vp.x+vp.width/2,vp.y+vp.height/2);await page.mouse.down();await page.mouse.move(vp.x+vp.width/2-90,vp.y+vp.height/2-90,{steps:8});await page.mouse.up();
  assert((await page.locator('#zoom-content').getAttribute('style')).includes('-90px'),'zoom pan not applied');
  await page.keyboard.press('Escape'); await delay(300);
  assert.equal(await page.locator('#counter').innerText(),beforeZoom,'zoom turned page');
  // Verify explicit view toggle independently of automatic fit.
  await page.locator('#view-mode').click();await delay(250);assert.equal(await page.locator('#mode').innerText(),wantSingle?'DOUBLE PAGE':'SINGLE PAGE');
  await page.locator('#view-mode').click();await delay(250);assert.equal(await page.locator('#mode').innerText(),wantSingle?'SINGLE PAGE':'DOUBLE PAGE');
  // Read all leaves using the public page selector and check image decode/order.
  const sequence=[];
  for(let i=1;i<=40;i++) {
    await page.locator('#page-range').evaluate((el,n)=>{el.value=n;el.dispatchEvent(new Event('change',{bubbles:true}));},i);
    const target= wantSingle||i===1||i===40 ? i : (i%2===0?i:i-1);
    await page.waitForFunction(n=>Number(document.querySelector('#page-range').value)===n,target);
    const image = await page.locator(`img[data-page="${i-1}"]`).first().evaluate(el=>({ok:el.complete&&el.naturalWidth>0,src:el.getAttribute('src')}));
    assert(image.ok,`image ${i} not decoded`); assert(image.src.endsWith(`${String(i).padStart(3,'0')}.webp`)); sequence.push(i);
  }
  assert.equal(await page.locator('#next').isDisabled(),true);
  await page.locator('#home').click();await delay(150);assert.match(await page.locator('#counter').innerText(),/^01\s/);
  // Resume keeps the cover as initial view and restores only after an explicit click.
  await page.locator('#page-range').evaluate(el=>{el.value=12;el.dispatchEvent(new Event('change',{bubbles:true}));});
  await delay(200);await page.reload();await page.locator('#loading').waitFor({state:'hidden'});assert.match(await page.locator('#counter').innerText(),/^01\s/);
  await page.locator('#resume').click();await delay(200);assert.match(await page.locator('#counter').innerText(),/^12/);
  assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);
  console.log('PASS viewport',width,height); results.viewports.push({width,height,mode:wantSingle?'single':'double',allPages:sequence.length,consoleErrors:errors.length,httpErrors:failed.length,geometry});
  await ctx.close();
 }
 // Touch swipe and two-finger zoom use CDP touch input, not synthetic DOM events.
 const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});const page=await ctx.newPage();
 await page.goto(url);await page.locator('#loading').waitFor({state:'hidden'});const cdp=await ctx.newCDPSession(page);
 const b=await page.locator('#book-object').boundingBox();const y=b.y+b.height*.65;
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:b.x+b.width*.88,y}]});
 for(let i=1;i<=12;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:b.x+b.width*(.88-.75*i/12),y}]});await delay(15);}
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await delay(1100);
 assert.match(await page.locator('#counter').innerText(),/^02–03/);results.checks.push('CDP touch swipe');
 await page.locator('#zoom').click();await page.locator('#hd-loading').waitFor({state:'hidden'});
 const v=await page.locator('#zoom-viewport').boundingBox(), cx=v.x+v.width/2, cy=v.y+v.height/2;
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:cx-30,y:cy,id:1},{x:cx+30,y:cy,id:2}]});
 await delay(60); for(let i=1;i<=5;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:cx-30-i*6,y:cy,id:1},{x:cx+30+i*6,y:cy,id:2}]});await delay(20);}
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await delay(100);
 assert(parseInt(await page.locator('#zoom-value').innerText())>180);results.checks.push('CDP pinch zoom');
 await page.locator('#zoom-close').click();assert.match(await page.locator('#counter').innerText(),/^02–03/);
 await page.setViewportSize({width:844,height:390});await delay(500);assert.equal(await page.locator('#mode').innerText(),'DOUBLE PAGE');results.checks.push('orientation change preserves spread');
 await ctx.close();
 for(const mode of ['reduced','library-blocked']){
  const c=await browser.newContext({viewport:{width:390,height:844},reducedMotion:mode==='reduced'?'reduce':'no-preference'});const p=await c.newPage();
  if(mode==='library-blocked')await p.route('**/vendor/page-flip.browser.js',route=>route.abort());
  await p.goto(url);await p.locator('#loading').waitFor({state:'hidden'});assert.equal(await p.locator('.plain-book').count(),1);await p.locator('#next').click();await delay(250);assert.match(await p.locator('#counter').innerText(),/^02/);results.checks.push(mode+' image fallback');await c.close();
 }
 await browser.close();
 fs.writeFileSync('work/browser-results.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results,null,2));
})().catch(e=>{console.error(e);fs.writeFileSync('work/browser-failure.txt',String(e.stack));process.exit(1)});
