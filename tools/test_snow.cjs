const assert = require('node:assert/strict');
const {readFileSync, readdirSync} = require('node:fs');
const {join, resolve} = require('node:path');
const {chromium, webkit} = require(process.env.PLAYWRIGHT_MODULE || '/Users/rusanivsky/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const BASE = process.env.SITE_URL || 'http://127.0.0.1:4175';
const ROOT = resolve(__dirname, '..');

// Acceptance contract (docs/design-system.md §8): snow falls behind the content
// in December and January, settles on the top edges of the header, pictures and
// buttons, never takes a click, never moves the layout, and does not exist for
// visitors who prefer reduced motion.
const WINTER = new Date('2026-12-25T12:00:00Z');
const SUMMER = new Date('2027-06-25T12:00:00Z');

function pages(dir) {
 return readdirSync(join(ROOT, dir), {withFileTypes:true}).flatMap(entry =>
  entry.isDirectory() ? (['en','concerts','photo'].includes(entry.name) ? pages(join(dir, entry.name)) : [])
   : entry.name.endsWith('.html') ? [join(dir, entry.name)] : []);
}
const inked = () => {
 const count = canvas => {
  if (!canvas.width || !canvas.height) return 0;
  const {data} = canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height);
  let n = 0; for (let i = 3; i < data.length; i += 4) if (data[i]) n++;
  return n;
 };
 const sum = selector => [...document.querySelectorAll(selector)].reduce((n,c) => n+count(c), 0);
 return {sky:sum('.snow-sky'), caps:sum('.snow-cap')};
};
async function open(browser, path, width, height, time, {seed, ...options}={}) {
 const context = await browser.newContext({viewport:{width,height}, timezoneId:'Europe/Kyiv', ...options});
 await context.addInitScript(() => sessionStorage.setItem('wm-seen','1'));
 // The same snow on every run, for tests that follow single dots.
 if (seed) await context.addInitScript(state => { Math.random = () => (state = state*16807%2147483647)/2147483647; }, seed);
 const page = await context.newPage();
 const errors = [];
 page.on('pageerror', error => errors.push(String(error)));
 await page.clock.install({time});
 await page.goto(BASE+path, {waitUntil:'load'});
 await page.waitForTimeout(150);
 return {page, context, errors};
}

(async () => {
 for (const file of pages('.')) {
  const html = readFileSync(join(ROOT, file), 'utf8');
  assert.equal((html.match(/<script src="\/assets\/snow\.js\?v=8" defer><\/script>/g) || []).length, 1, file+': loads snow.js once');
 }
 const browser = await (process.env.BROWSER === 'webkit' ? webkit : chromium).launch();
 try {
  for (const [width,height] of [[1440,900],[390,844]]) for (const path of ['/','/en/','/concerts.html','/artists.html','/photo.html']) {
   const label = `${path} ${width}`;
   const {page, context, errors} = await open(browser, path, width, height, WINTER);
   const geometry = () => page.evaluate(() => {
    const scroller = getComputedStyle(document.querySelector('main')).overflowY === 'auto' ? document.querySelector('main') : document.documentElement;
    return {height:scroller.scrollHeight, overflow:document.documentElement.scrollWidth > innerWidth,
     boxes:[...document.querySelectorAll('.hdr,main h1,main section')].map(el => { const r = el.getBoundingClientRect(); return [r.x,r.y,r.width,r.height].map(Math.round).join(); })};
   });
   const before = await geometry();
   const start = await page.evaluate(inked);
   assert.ok(start.sky > 0, label+': it already snows when the page opens');
   await page.clock.runFor(20000);
   const middle = await page.evaluate(inked);
   assert.ok(middle.caps > 0, label+': snow settles on the surfaces');
   await page.clock.runFor(40000);
   const late = await page.evaluate(inked);
   assert.ok(late.caps > middle.caps, label+': settled snow keeps piling up');
   assert.deepEqual(await geometry(), before, label+': the layout does not move');
   assert.equal(before.overflow, false, label+': no horizontal scroll');
   const header = await page.evaluate(() => [!!document.querySelector('.hdr>.snow-cap:not([hidden])'), !!document.querySelector('.hdr>.logo>.snow-cap:not([hidden])')]);
   assert.deepEqual(header, [width > 1100, false], label+': the header catches snow only where it is a panel');
   const decor = await page.evaluate(() => [...document.querySelectorAll('.snow-sky,.snow-air,.snow-cap')].map(el =>
    getComputedStyle(el).pointerEvents === 'none' && !!el.closest('[aria-hidden="true"]')));
   assert.ok(decor.length && decor.every(Boolean), label+': snow is decorative and never takes a click');
   assert.deepEqual(errors, [], label+': no page errors');
   await context.close();
  }
  // The home logo has no panel at any size, so nothing settles above it, scrolled or not.
  for (const [width,height] of [[951,620],[951,900],[844,390],[390,844]]) {
   const {page, context} = await open(browser, '/', width, height, WINTER);
   await page.evaluate(() => { document.querySelector('#about').scrollIntoView({behavior:'instant'}); });
   await page.clock.runFor(20000);
   assert.equal(await page.evaluate(() => { const cap = document.querySelector('.hdr>.logo>.snow-cap'); return !cap || cap.hidden; }), true, `home ${width}x${height}: no snow above the bare logo`);
   await context.close();
  }
  // The pointer and a finger sweep the snow off; it then falls again.
  for (const [name,width,height,selector,options] of [['mouse',1440,900,'.hdr',{}],['finger',390,844,'.menu-btn',{hasTouch:true}]]) {
   const {page, context, errors} = await open(browser, '/', width, height, WINTER, options);
   await page.clock.runFor(30000);
   const amount = () => page.evaluate(target => {
    const canvas = document.querySelector(target+'>.snow-cap');
    return canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data.filter((v,i) => i%4 === 3 && v).length;
   }, selector);
   const full = await amount();
   const box = await page.locator(selector).boundingBox();
   for (let x = box.x-10; x <= box.x+box.width+10; x += 20) {
    if (name === 'mouse') await page.mouse.move(x, box.y-6);
    else await page.evaluate(([x,y]) => {
     const finger = new Touch({identifier:1,target:document.body,clientX:x,clientY:y});
     document.body.dispatchEvent(new TouchEvent('touchmove',{bubbles:true,touches:[finger],changedTouches:[finger]}));
    }, [x, box.y-6]);
    await page.clock.runFor(16);
   }
   assert.equal(await page.locator('.snow-air:not([hidden])').count(), 1, name+': swept snow flies');
   await page.clock.runFor(1500);
   const swept = await amount();
   assert.ok(swept < full*.35, `${name}: the sweep clears the edge (${full} -> ${swept})`);
   await page.clock.runFor(40000);
   assert.ok(await amount() > swept, name+': snow piles up again');
   assert.deepEqual(errors, [], name+': no page errors');
   await context.close();
  }
  // On phones the panels change places on a concert page: the one that leaves shakes its snow off (owner, 26.12.2026).
  {
   const {page, context, errors} = await open(browser, '/concert.html', 390, 844, WINTER, {hasTouch:true});
   const state = () => page.evaluate(() => {
    const ink = canvas => canvas && !canvas.hidden ? canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data.filter((v,i) => i%4 === 3 && v).length : 0;
    const subnav = document.querySelector('.subnav'), box = subnav.getBoundingClientRect();
    const cap = [...document.querySelectorAll('.snow-cap')].filter(el => !el.closest('.hdr')).find(el => { const r = el.getBoundingClientRect(); return r.width > 0 && Math.abs(r.left-box.left) < 3 && Math.abs(r.width-box.width) < 3 && r.top < box.top && r.bottom >= box.top-1 && r.bottom < box.bottom+1; });
    return {logo:ink(document.querySelector('.hdr>.logo>.snow-cap')), subnav:ink(cap), clipped:!!cap && subnav.contains(cap) && getComputedStyle(subnav).overflowY !== 'visible',
     flying:!!document.querySelector('.snow-air:not([hidden])'), hidden:document.querySelector('.hdr').classList.contains('is-hidden')};
   });
   const go = async (y, time) => { await page.evaluate(top => scrollTo({top,behavior:'instant'}), y); await page.clock.runFor(time); };
   const dock = await page.evaluate(() => document.querySelector('.subnav').getBoundingClientRect().top + scrollY);
   await go(dock-400, 8000);
   const before = await state();
   assert.ok(before.logo > 100 && !before.hidden, `the logo panel carries snow: ${JSON.stringify(before)}`);
   await go(dock+200, 300);
   const leaving = await state();
   assert.ok(leaving.hidden && leaving.flying, `the leaving logo panel shakes its snow into the air: ${JSON.stringify(leaving)}`);
   assert.ok(leaving.logo < before.logo*.8, `the snow comes off the logo panel: ${before.logo} -> ${leaving.logo}`);
   await go(dock+200, 9000);
   const docked = await state();
   assert.ok(docked.subnav > 100 && !docked.clipped, `the docked submenu carries visible snow: ${JSON.stringify(docked)}`);
   await go(dock-150, 700);
   const back = await state();
   assert.ok(!back.hidden && back.flying && back.subnav < docked.subnav*.35, `the undocked submenu shakes its snow off: ${docked.subnav} -> ${JSON.stringify(back)}`);
   assert.ok(back.logo > 0, 'the logo panel returns with fresh snow');
   await page.clock.runFor(4000);
   assert.equal((await state()).flying, false, 'the shaken snow comes to rest');
   assert.deepEqual(errors, [], 'panels: no page errors');
   await context.close();
  }
  // Scrolling carries the falling snow along, near dots faster than far ones (owner, 26.12.2026).
  for (const [path,width,height] of [['/concert.html',390,844],['/en/artists.html',1440,900],['/',390,844],['/',1440,900]]) {
   const label = `parallax ${path} ${width}`;
   const {page, context, errors} = await open(browser, path, width, height, WINTER, {seed:7});
   await page.clock.pauseAt(new Date(WINTER.getTime()+60000)); // nothing falls: only the scroll moves the dots
   const dots = () => page.evaluate(() => {
    const canvas = document.querySelector('body>.snow-sky'), {width:w,height:h} = canvas;
    const {data} = canvas.getContext('2d').getImageData(0,0,w,h), seen = new Uint8Array(w*h), found = [];
    for (let start = 0; start < w*h; start++) {
     if (seen[start] || !data[start*4+3]) continue;
     const stack = [start]; let mass = 0, x = 0, y = 0; seen[start] = 1;
     while (stack.length) {
      const at = stack.pop(), alpha = data[at*4+3], cx = at%w, cy = (at-cx)/w;
      mass += alpha; x += cx*alpha; y += cy*alpha;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
       const nx = cx+dx, ny = cy+dy, next = ny*w+nx;
       if (nx >= 0 && nx < w && ny >= 0 && ny < h && !seen[next] && data[next*4+3]) { seen[next] = 1; stack.push(next); }
      }
     }
     found.push({x:x/mass, y:y/mass, mass});
    }
    return found;
   });
   const go = async y => {
    const position = await page.evaluate(top => {
     const main = document.querySelector('main'), scroller = getComputedStyle(main).overflowY === 'auto' ? main : document.scrollingElement;
     scroller.scrollTo({top,behavior:'instant'});
     return scroller.scrollTop;
    }, y);
    await page.waitForTimeout(200);
    return position;
   };
   const before = await dots(), moved = await go(path === '/' ? height : 200), after = await dots();
   assert.ok(moved >= 150, label+': the page scrolls');
   // A dot keeps its column, so a column with one dot in both pictures shows how far it went.
   const alone = (list, x) => { const near = list.filter(d => Math.abs(d.x-x) < 1.2); return near.length === 1 && near[0]; };
   const inside = d => d.y > 4 && d.y < height-4;
   const shifts = before.filter(d => inside(d) && alone(before,d.x)).map(d => ({d, to:alone(after,d.x)}))
    .filter(({d,to}) => to && inside(to) && Math.abs(to.x-d.x) < .5 && Math.abs(to.mass/d.mass-1) < .25)
    .map(({d,to}) => ({mass:d.mass, share:((d.y-to.y+height+8)%(height+8))/moved}));
   const heaviest = Math.max(...shifts.map(s => s.mass));
   const mean = list => list.reduce((n,s) => n+s.share, 0)/list.length;
   const near = shifts.filter(s => s.mass > heaviest*.6), far = shifts.filter(s => s.mass < heaviest*.45);
   assert.ok(near.length > 3 && far.length > 8, `${label}: enough dots to compare (${near.length}, ${far.length})`);
   assert.ok(shifts.every(s => s.share > .08 && s.share < .85), `${label}: every dot follows the page, slower than the content: ${shifts.map(s => s.share.toFixed(2))}`);
   assert.ok(mean(near) > mean(far)+.2, `${label}: near snow moves faster than far snow: ${mean(near).toFixed(2)} and ${mean(far).toFixed(2)}`);
   assert.ok(Math.abs(after.length-before.length) < before.length*.2, label+': the snow stays as dense');
   assert.deepEqual(errors, [], label+': no page errors');
   await context.close();
  }
  for (const colorScheme of ['light','dark']) {
   const {page, context} = await open(browser, '/', 1440, 900, WINTER, {colorScheme});
   await page.evaluate(() => document.querySelector('.about').scrollIntoView({behavior:'instant'}));
   await page.clock.runFor(1000);
   const [snow,text] = await page.evaluate(() => [getComputedStyle(document.querySelector('.hdr>.snow-cap')).color, getComputedStyle(document.querySelector('.about')).color]);
   assert.equal(snow, text, colorScheme+': header snow stays visible over the inverted section');
   await context.close();
  }
  { // Folding a phone moves the page: no drift may stay where its picture used to be (owner, 27.12.2026).
   const {page, context} = await open(browser, '/', 669, 819, WINTER);
   const visit = async selector => { await page.evaluate(s => document.querySelector(s).scrollIntoView({behavior:'instant'}), selector); await page.clock.runFor(500); await page.waitForTimeout(150); };
   for (const scene of ['.home-archive','.home-media','.home-locations','.home-contact']) await visit(scene);
   await page.setViewportSize({width:382, height:580});
   await page.clock.runFor(500);
   await visit('.home-contact');
   const drifts = await page.evaluate(() => {
    const edges = [...document.querySelectorAll('main :is(.btn,.btn-o,.pic,.ph,.vid)')].map(el => el.getBoundingClientRect().top);
    return [...document.querySelectorAll('.snow-caps .snow-cap')].filter(el => !el.hidden).map(el => el.getBoundingClientRect())
     .filter(box => box.bottom > 0 && box.top < innerHeight).map(box => edges.some(top => Math.abs(top-box.top-28) < 2));
   });
   assert.ok(drifts.length >= 2 && drifts.every(Boolean), 'folded phone: every drift lies on an edge: '+drifts);
   await context.close();
  }
  for (const [name,time,options] of [['summer',SUMMER,{}],['1 February',new Date('2027-02-01T06:00:00Z'),{}],['30 November',new Date('2027-11-30T12:00:00Z'),{}],['reduced motion',WINTER,{reducedMotion:'reduce'}]]) {
   const {page, context} = await open(browser, '/', 1440, 900, time, options);
   await page.clock.runFor(5000);
   assert.equal(await page.locator('.snow-sky,.snow-air,.snow-cap,.snow-caps').count(), 0, name+': no snow');
   await context.close();
  }
  for (const [name,time] of [['31 January','2027-01-31T18:00:00Z'],['1 December','2027-12-01T12:00:00Z']]) {
   const {page, context} = await open(browser, '/', 390, 844, new Date(time));
   assert.ok((await page.evaluate(inked)).sky > 0, name+': it snows');
   await context.close();
  }
  const {page, context} = await open(browser, '/', 1440, 900, WINTER);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.waitForFunction(() => !document.querySelector('.snow-sky,.snow-air,.snow-cap,.snow-caps'));
  await context.close();
  console.log('snow ok');
 } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exit(1); });
