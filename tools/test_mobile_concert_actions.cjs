#!/usr/bin/env node
/* Observable concert-action and fact typography acceptance.
 * Serve the site; optionally set SITE_URL, SITE_ROOT and PLAYWRIGHT_MODULE.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || '/Users/rusanivsky/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const ROOT = process.env.SITE_ROOT || path.resolve(__dirname, '..');
const BASE = process.env.SITE_URL || 'http://127.0.0.1:4201';
const WINGS = 'concerts/on-the-wings-of-love.html';
const redirects = {
  '/concerts/on-the-wings-of-love-25102026.html': '/concerts/on-the-wings-of-love-24102026.html',
  '/en/concerts/on-the-wings-of-love-25102026.html': '/en/concerts/on-the-wings-of-love-24102026.html',
};
const VIVRE = 'concerts/vivre-aimer-rever.html';
const TICKET = 'https://eventmate.app/events/share/na-krilah-kohanna-koncert-vokalnoi-muziki';
const WINGS24 = 'concerts/on-the-wings-of-love-24102026.html';
const TICKET24 = TICKET + '-v-budinku-vcenih';
// Announced 14.12.2026; concert.html is its alias. Eventmate ticket sale opened 16.12.2026.
const CURRENT = 'concerts/new-year-fantasy-27122026.html';
const CURRENT_TICKET = 'https://eventmate.app/events/share/koncert-klasicnoi-muziki-novoricna-fantazia';
const programmeRoutes = ['/concert.html', '/en/concert.html', ...['concerts', 'en/concerts'].flatMap(directory =>
  fs.readdirSync(path.join(ROOT, directory)).filter(file => file.endsWith('.html')).map(file => '/' + directory + '/' + file))];

async function open(page, route) {
  await page.goto(BASE + route, {waitUntil: 'domcontentloaded'});
  if (redirects[route]) {
    const destination = BASE + redirects[route];
    if (page.url() !== destination) await page.waitForURL(destination, {waitUntil: 'domcontentloaded'});
    assert.equal(page.url(), destination, `${route}: preserve language on date redirect`);
  }
  await page.evaluate(() => document.fonts.ready);
}
async function scroll(page, fraction) {
  await page.evaluate(async progress => {
    const maximum = document.documentElement.scrollHeight - innerHeight;
    window.scrollTo({top: maximum * progress, behavior: 'instant'});
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }, fraction);
}
(async () => {
  const browser = await chromium.launch({headless: true});
  let failures = 0;
  async function test(name, width, body) {
    const ctx = await browser.newContext({viewport: {width, height: 844},
      userAgent: 'WordMusicAcceptanceBot', reducedMotion: 'reduce'});
    ctx.setDefaultTimeout(5000);
    await ctx.route(url => !url.href.startsWith(BASE), route => route.abort());
    try { await body(await ctx.newPage()); console.log(`PASS ${name}`); }
    catch (error) { failures++; console.error(`FAIL ${name}\n${error.stack}`); }
    finally { await ctx.close(); }
  }
  try {
    for (const prefix of ['', 'en/']) for (const route of [WINGS24, 'concerts/vivre-aimer-rever-22112026.html']) {
      for (const width of [320, 390, 900, 1440]) {
        await test(`${prefix + route} archived concert retains usable navigation without sale actions at ${width}px`, width, async page => {
          await open(page, '/' + prefix + route);
          assert.equal(await page.locator('.sticky-buy').count(), 0);
          assert.equal(await page.locator('main a[href*="eventmate.app"]').count(), 0);
          assert.equal(await page.locator('.status').count(), 0);
          for (const identity of ['program', 'artists', 'venue']) {
            const link = page.locator(`.subnav .links a[href="#${identity}"]`);
            assert.equal(await link.count(), 1);
            await link.click();
            assert.equal(new URL(page.url()).hash, '#' + identity);
            assert.ok(await page.locator('#' + identity).isVisible());
          }
          for (const fraction of [0, 0.5, 1]) {
            await scroll(page, fraction);
            assert.equal(await page.locator('.sticky-buy').count(), 0);
          }
        });
      }
    }
    for (const prefix of ['', 'en/']) for (const route of ['concert.html', CURRENT]) {
      for (const width of [320, 390, 900, 1440]) {
        await test(`${prefix + route} December 27 concert has confirmed ticket offer and supplied 4:5 poster at ${width}px`, width, async page => {
          await open(page, '/' + prefix + route);
          const expectedTicket = CURRENT_TICKET + '?locale=' + (prefix ? 'en' : 'uk');
          const buy = page.locator('.c-hero .c-cta a[href*="eventmate.app"]');
          assert.equal(await buy.count(), 1);
          assert.equal(await buy.getAttribute('href'), expectedTicket);
          assert.ok(await buy.isVisible());
          const sticky = page.locator('.sticky-buy');
          assert.equal(await sticky.count(), 1);
          assert.equal(await sticky.locator('a').getAttribute('href'), expectedTicket);
          if (width <= 900) {
            assert.equal(await sticky.evaluate(n => getComputedStyle(n).opacity), '0', 'Mobile sticky bar starts hidden while hero CTA is visible');
            await scroll(page, 0.5);
            assert.ok(await sticky.isVisible(), 'Mobile sticky ticket bar must be visible after scrolling past hero CTA');
            // header.js shows the bar in the frame after the scroll event, which a busy CI machine can delay.
            await page.waitForFunction(() => document.querySelector('.sticky-buy').classList.contains('is-visible'));
            assert.equal(await sticky.evaluate(n => getComputedStyle(n).opacity), '1');
            const barState = await page.evaluate(() => {
              const probe = document.createElement('i'); document.body.append(probe);
              probe.style.backgroundColor = 'var(--hot)';
              const hot = getComputedStyle(probe).backgroundColor;
              probe.remove();
              const bar = document.querySelector('.sticky-buy');
              const btn = document.querySelector('.menu-btn');
              const barRect = bar.getBoundingClientRect();
              const btnRect = btn.getBoundingClientRect();
              const logo = document.querySelector('.hdr > .logo');
              return {
                hot,
                barBg: getComputedStyle(bar).backgroundColor,
                barLeft: Math.round(barRect.left),
                btnLeft: Math.round(btnRect.left),
                barHeight: Math.round(barRect.height),
                btnHeight: Math.round(btnRect.height),
                barBottom: Math.round(barRect.bottom),
                btnBottom: Math.round(btnRect.bottom),
                logoHidden: document.querySelector('.hdr').classList.contains('is-hidden') && logo.inert,
              };
            });
            assert.equal(barState.barBg, barState.hot, 'Unified sticky ticket bar must use --hot background without dark backing');
            assert.ok(Math.abs(barState.barLeft - barState.btnLeft) <= 1, 'Menu pill aligns with left edge of unified ticket pill');
            assert.equal(barState.barHeight, 52, 'Bottom ticket pill matches upper pill height (52px)');
            assert.ok(Math.abs(barState.barHeight - barState.btnHeight) <= 1, 'Menu pill and ticket pill share the same height');
            assert.ok(Math.abs(barState.barBottom - barState.btnBottom) <= 1, 'Menu pill and ticket pill share the same bottom edge');
            assert.ok(barState.logoHidden, 'Header logo stays hidden while concert subnav is pinned at top');
            // Scrolling up slightly while subnav is still pinned keeps logo hidden
            await page.evaluate(async () => {
              window.scrollBy({top: -48, behavior: 'instant'});
              await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
            });
            assert.ok(await page.evaluate(() => document.querySelector('.hdr').classList.contains('is-hidden')),
              'Header logo must remain hidden on upward scroll while concert subnav is pinned at top');
            await scroll(page, 0);
            assert.ok(await page.evaluate(() => !document.querySelector('.hdr').classList.contains('is-hidden')),
              'Header logo returns when concert subnav leaves the top');
          } else {
            assert.ok(!(await sticky.isVisible()), 'Desktop hides mobile sticky ticket bar');
            assert.equal(await page.locator('.subnav .r a').getAttribute('href'), expectedTicket);
            assert.ok(await page.locator('.subnav .r a').isVisible(), 'Desktop subnav CTA must be visible');
          }
          assert.equal(await page.locator('.status').count(), 1);
          assert.equal(await page.locator('.status-pending').count(), 0);
          assert.equal(await page.locator('.c-hero .poster.poster-placeholder').count(), 0);
          assert.equal(await page.locator('.c-hero .poster img').count(), 1);
          const poster = await page.locator('.c-hero .poster img').boundingBox();
          assert.ok(poster && poster.width > 0 && poster.height > 0, 'Supplied December poster must be visible');
          assert.ok(Math.abs(poster.width / poster.height - 4 / 5) < 0.01, 'Full poster retains 4:5 geometry');
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'No horizontal scrolling');
          assert.equal(await page.locator('#program .prog li').count(), 14, 'Supplied December programme is shown in full');
          for (const identity of ['about', 'program', 'artists', 'venue']) {
            const link = page.locator(`.subnav .links a[href="#${identity}"]`);
            assert.equal(await link.count(), 1);
            await link.click();
            assert.equal(new URL(page.url()).hash, '#' + identity);
            assert.ok(await page.locator('#' + identity).isVisible());
          }
        });
      }
    }
    for (const prefix of ['', 'en/']) for (const route of ['concerts/towards-the-stars-29112026.html']) {
      for (const width of [320, 390, 900, 1440]) {
        await test(`${prefix + route} archived November 29 concert retains usable navigation without sale actions at ${width}px`, width, async page => {
          await open(page, '/' + prefix + route);
          assert.equal(await page.locator('.sticky-buy').count(), 0);
          assert.equal(await page.locator('main a[href*="eventmate.app"]').count(), 0);
          assert.equal(await page.locator('.status').count(), 0);
          assert.equal(await page.locator('.c-hero .poster img').count(), 1);
          const poster = await page.locator('.c-hero .poster img').boundingBox();
          assert.ok(poster.width > 0 && poster.height > 0, 'Supplied November poster must be visible');
          assert.ok(Math.abs(poster.width / poster.height - 4 / 5) < 0.01, 'Full poster retains 4:5 geometry');
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'No horizontal scrolling');
          for (const identity of ['program', 'artists', 'venue']) {
            const link = page.locator(`.subnav .links a[href="#${identity}"]`);
            assert.equal(await link.count(), 1);
            await link.click();
            assert.equal(new URL(page.url()).hash, '#' + identity);
            assert.ok(await page.locator('#' + identity).isVisible());
          }
          for (const fraction of [0, 0.5, 1]) {
            await scroll(page, fraction);
            assert.equal(await page.locator('.sticky-buy').count(), 0);
          }
        });
      }
    }
    for (const prefix of ['', 'en/']) {
      await test(`${prefix + VIVRE} archive has no ticket bar and no empty mobile programme CTA`, 390, async page => {
        await open(page, '/' + prefix + VIVRE);
        assert.equal(await page.locator('.sticky-buy').count(), 0);
        assert.equal(await page.locator('main a[href*="eventmate.app/events/"]').count(), 0);
        const cta = page.locator('.c-hero .c-cta');
        assert.equal(await cta.count(), 1);
        const state = await cta.evaluate(node => ({display: getComputedStyle(node).display, height: node.getBoundingClientRect().height}));
        assert.equal(state.display, 'none', 'Hiding only the child leaves an empty hero CTA margin');
        assert.equal(state.height, 0);
        await page.setViewportSize({width: 1440, height: 844});
        assert.ok(await cta.locator('.btn-o[href="#program"]').isVisible(), 'Desktop archive programme action remains available');
      });
    }
    for (const width of [390, 1440]) {
      await test(`all concert facts use equal Date/Time/Price font sizes at ${width}px`, width, async page => {
        for (const route of programmeRoutes) {
          await open(page, route);
          const sizes = await page.locator('.c-hero .facts').evaluate(block => {
            const result = {};
            for (const dt of block.querySelectorAll('dt')) {
              const label = dt.textContent.trim();
              if (!['Дата', 'Час', 'Ціна', 'Date', 'Time', 'Price'].includes(label)) continue;
              const dd = dt.nextElementSibling;
              const renderedText = dd.querySelector('.time-range,.price-range') || dd;
              result[label] = parseFloat(getComputedStyle(renderedText).fontSize);
            }
            return result;
          });
          const date = sizes['Дата'] ?? sizes.Date;
          assert.ok(Number.isFinite(date), `${route}: date fact must be present`);
          for (const [label, size] of Object.entries(sizes))
            assert.ok(Math.abs(size - date) <= 0.2, `${route}: ${label} ${size}px must match Date ${date}px`);
        }
      });
    }
  } finally { await browser.close(); }
  console.log(`Mobile concert actions: ${failures ? `${failures} failed` : 'all passed'}`);
  process.exitCode = failures ? 1 : 0;
})().catch(error => { console.error(error); process.exitCode = 1; });
