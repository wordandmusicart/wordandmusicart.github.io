#!/usr/bin/env node
/* The current concert goes to the archive by itself at data-close (owner, 27.12.2026).
 * SITE_URL=http://127.0.0.1:4175 node tools/test_concert_rollover.cjs
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || '/Users/rusanivsky/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const BASE = process.env.SITE_URL || 'http://127.0.0.1:4175';
const tag = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8').match(/data-concert="([^"]+)" data-start="([^"]+)" data-close="([^"]+)"/);
if (!tag) { console.log('No current concert: nothing to roll over'); process.exit(0); }
const [, concert, start, close] = tag;
const closeAt = Date.parse(close);

const state = page => page.evaluate(slug => {
  const count = selector => document.querySelectorAll(selector).length;
  return {
    header: count('.hdr .btn-acc'), card: count('.hero aside'), upcoming: count('.upc'), chip: count('.chip[data-f="up"]'),
    sale: count('main a[href*="eventmate.app/"],.sticky-buy a'), status: count('.crumbs .status'), event: count('script[type="application/ld+json"]'),
    price: count('.price-range'),
    about: document.querySelector('#about .body .text')?.textContent || '', rows: count(`#archive .arow .t[href="${slug}"]`),
    first: document.querySelector('#archive .arow .t')?.getAttribute('href'), year: document.querySelector('#archive .year .y')?.textContent,
  };
}, page.url().includes('/en/') ? '/en' + concert : concert);

(async () => {
  const browser = await chromium.launch();
  let failed = 0;
  const queue = [];
  const test = (...args) => queue.push(args);
  const run = async (name, time, route, fn, width = 1440) => {
    const context = await browser.newContext({viewport: {width, height: 900}, locale: route.startsWith('/en') ? 'en-US' : 'uk-UA', timezoneId: 'America/New_York', userAgent: 'WordMusicAcceptanceBot'});
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    try {
      await page.clock.install({time});
      await page.goto(BASE + route, {waitUntil: 'load'});
      await fn(page);
      assert.deepEqual(errors, []);
      console.log('PASS', name);
    } catch (error) { failed++; console.log('FAIL', name, '\n', error.message); }
    await context.close();
  };
  const past = {
    home: s => { assert.equal(s.header, 0); assert.equal(s.card, 0); assert.equal(s.sale, 0); },
    list: (s, slug) => {
      assert.deepEqual([s.header, s.upcoming, s.chip, s.sale, s.rows], [0, 0, 0, 0, 1]);
      assert.equal(s.first, slug); assert.equal(s.year, start.slice(0, 4));
    },
    concert: s => {
      assert.deepEqual([s.header, s.sale, s.status, s.event, s.price], [0, 0, 0, 0, 0]);
      assert.match(s.about, / відбувся | took place /, 'The description turns to the past tense');
    },
  };
  for (const prefix of ['', '/en']) {
    const routes = {[prefix + '/']: past.home, [prefix + '/concerts.html']: past.list, [prefix + concert]: past.concert, [prefix + '/concert.html']: past.concert};
    for (const [route, check] of Object.entries(routes)) for (const width of [390, 1440]) {
      test(`${route} ${width} after the close`, closeAt, route, async page => check(await state(page), prefix + concert), width);
      test(`${route} ${width} open page turns over at the close`, closeAt - 3e3, route, async page => {
        const before = await state(page);
        assert.equal(before.header, 2);
        assert.equal(before.rows, 0);
        assert.doesNotMatch(before.about, / відбувся | took place /);
        if (route !== prefix + '/concerts.html') assert.ok(before.sale > 0);
        await page.clock.runFor(4e3);
        check(await state(page), prefix + concert);
      }, width);
    }
    test(`${prefix}/artists.html hides the header tickets`, closeAt, prefix + '/artists.html', async page => assert.equal((await state(page)).header, 0));
    test(`${prefix}/ stays on sale two months ahead`, closeAt - 60 * 864e5, prefix + '/', async page => {
      await page.clock.runFor(5e3);
      assert.equal((await state(page)).card, 1);
    });
  }
  await Promise.all([1, 2, 3, 4].map(async () => { while (queue.length) await run(...queue.shift()); }));
  await browser.close();
  console.log(failed ? `Concert rollover: ${failed} failed` : 'Concert rollover: all passed');
  process.exit(failed ? 1 : 0);
})();
