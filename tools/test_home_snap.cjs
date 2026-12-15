#!/usr/bin/env node
/* Home scrolls one full-screen slide at a time on desktop (document) and portrait mobile (<main> container); landscape phones and other pages scroll freely.
 * SITE_URL=http://127.0.0.1:4175 node tools/test_home_snap.cjs
 */
const assert = require('node:assert/strict');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || '/Users/rusanivsky/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const BASE = process.env.SITE_URL || 'http://127.0.0.1:4175';
const snapType = page => page.evaluate(() => getComputedStyle(document.documentElement).scrollSnapType);
const mainSnapType = page => page.evaluate(() => getComputedStyle(document.querySelector('body.home > main')).scrollSnapType);
(async () => {
  const browser = await chromium.launch();
  let failed = 0;
  const test = async (name, viewport, route, fn) => {
    const context = await browser.newContext({viewport, locale: 'uk-UA', timezoneId: 'Europe/Kyiv'});
    const page = await context.newPage();
    try { await page.goto(BASE + route, {waitUntil: 'networkidle'}); await fn(page); console.log('PASS', name); }
    catch (e) { failed++; console.log('FAIL', name, '\n', e.message); }
    await context.close();
  };
  for (const route of ['/', '/en/']) {
    await test(`${route} desktop snaps scene by scene`, {width: 1440, height: 900}, route, async page => {
      assert.equal(await snapType(page), 'y mandatory');
      const tops = await page.evaluate(() => [...document.querySelectorAll('.home-scene')].map(s => Math.round(s.getBoundingClientRect().top + scrollY)));
      assert.ok(tops.length >= 5);
      for (const target of tops.slice(1, 3)) {
        await page.keyboard.press('PageDown');
        await page.waitForFunction(t => Math.abs(scrollY - t) <= 1, target, {timeout: 3000})
          .catch(async () => assert.fail(`PageDown should land on ${target}, got ${await page.evaluate(() => scrollY)}`));
        await page.waitForTimeout(700); // let the snap animation settle before the next key press
        assert.ok(Math.abs(await page.evaluate(() => scrollY) - target) <= 1, `Scene ${target} must stay aligned`);
      }
      await page.evaluate(() => { location.hash = '#contacts'; });
      await page.waitForFunction(() => Math.abs(scrollY - (document.getElementById('contacts').getBoundingClientRect().top + scrollY)) <= 1, null, {timeout: 3000})
        .catch(async () => assert.fail(`#contacts should align to the top, got ${await page.evaluate(() => scrollY)}`));
    });
    for (const vp of [{width: 375, height: 667}, {width: 390, height: 844}, {width: 412, height: 915}]) {
      await test(`${route} mobile ${vp.width}x${vp.height} snaps cleanly with no bottom-menu overlap`, vp, route, async page => {
        assert.equal(await mainSnapType(page), 'y mandatory');
        const info = await page.evaluate(() => {
          const main = document.querySelector('body.home > main');
          const btn = document.querySelector('.menu-btn').getBoundingClientRect();
          const slides = [...document.querySelectorAll('.hero > .main, .hero > aside, .home-scene:not(.hero)')].map(s => {
            const cs = getComputedStyle(s);
            const r = s.getBoundingClientRect();
            return {
              id: s.id || s.tagName.toLowerCase(),
              top: Math.round(r.top + main.scrollTop),
              height: Math.round(r.height),
              overflowY: Math.round(s.scrollHeight - s.clientHeight),
              align: cs.scrollSnapAlign,
              stop: cs.scrollSnapStop,
            };
          });
          return {
            docW: document.documentElement.scrollWidth,
            btn: {top: Math.round(btn.top), bottom: Math.round(btn.bottom), left: Math.round(btn.left), right: Math.round(btn.right)},
            slides,
          };
        });
        assert.ok(info.docW <= vp.width, `docW ${info.docW} <= ${vp.width}`);
        assert.equal(info.slides.length, 7);
        assert.ok(info.btn.bottom <= vp.height && info.btn.top >= vp.height - 80, `menu button ${JSON.stringify(info.btn)} pinned at bottom`);
        for (let i = 0; i < info.slides.length; i++) {
          const slide = info.slides[i];
          assert.equal(slide.align, 'start', `${slide.id} scrollSnapAlign`);
          assert.equal(slide.stop, 'always', `${slide.id} scrollSnapStop`);
          assert.ok(Math.abs(slide.height - vp.height) <= 1, `${slide.id} height ${slide.height} !== ${vp.height}`);
          assert.ok(slide.overflowY <= 1, `${slide.id} overflowY ${slide.overflowY}`);
          await page.evaluate(top => document.querySelector('body.home > main').scrollTo({top, behavior: 'instant'}), slide.top);
          await page.waitForTimeout(250);
          const overlap = await page.evaluate(idx => {
            const main = document.querySelector('body.home > main');
            const s = [...document.querySelectorAll('.hero > .main, .hero > aside, .home-scene:not(.hero)')][idx];
            const b = document.querySelector('.menu-btn').getBoundingClientRect();
            const hits = [];
            for (const el of s.querySelectorAll('a, button, h1, h2, p, .venue-caption, footer > div, footer nav')) {
              const r = el.getBoundingClientRect();
              if (r.width === 0 || r.height === 0) continue;
              if (r.right > b.left && r.left < b.right && r.bottom > b.top - 4 && r.top < b.bottom) {
                hits.push(`${el.tagName}:${(el.innerText || '').trim().slice(0, 24)} bottom=${Math.round(r.bottom)} vs btnTop=${Math.round(b.top)}`);
              }
            }
            return {scrollTop: Math.round(main.scrollTop), expectedTop: idx * Math.round(s.getBoundingClientRect().height), hits};
          }, i);
          assert.ok(Math.abs(overlap.scrollTop - slide.top) <= 1, `${slide.id} scrollTop ${overlap.scrollTop} vs ${slide.top}`);
          assert.deepEqual(overlap.hits, [], `${slide.id} overlaps .menu-btn`);
        }
        await page.locator('.menu-btn').click();
        await page.waitForTimeout(300);
        await page.locator('#nav a[href$="#contacts"]').click();
        await page.waitForFunction(() => {
          const main = document.querySelector('body.home > main');
          const target = document.getElementById('contacts');
          return Math.abs(target.getBoundingClientRect().top) <= 2 && main.scrollTop > 0;
        }, null, {timeout: 3000});
      });
    }
  }
  await test('/ short landscape phone scrolls freely', {width: 844, height: 390}, '/', async page => {
    assert.equal(await snapType(page), 'none');
    assert.equal(await mainSnapType(page), 'none');
  });
  for (const [label, viewport] of [['desktop', {width: 1440, height: 900}], ['mobile', {width: 390, height: 844}]]) {
    await test(`/artists.html ${label} scrolls freely`, viewport, '/artists.html', async page => {
      assert.equal(await snapType(page), 'none');
    });
  }
  await browser.close();
  console.log(failed ? `Home snap: ${failed} failed` : 'Home snap: all passed');
  process.exit(failed ? 1 : 0);
})();
