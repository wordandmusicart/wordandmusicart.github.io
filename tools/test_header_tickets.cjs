#!/usr/bin/env node
/* Owner decision 14.12.2026: while the current concert has no Eventmate sale, the header
 * «Квитки»/«Tickets» buttons are visible on every page and open the word&music Eventmate profile. */
const assert = require('node:assert/strict');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || '/Users/rusanivsky/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const BASE = process.env.SITE_URL || 'http://127.0.0.1:4175';
const PROFILE = 'https://eventmate.app/users/share/wordmusic';

(async () => {
  const browser = await chromium.launch();
  try {
    for (const prefix of ['', '/en']) {
      for (const width of [390, 1440]) {
        for (const javaScriptEnabled of [true, false]) {
          const context = await browser.newContext({
            viewport: {width, height: 900}, javaScriptEnabled,
            locale: prefix ? 'en-US' : 'uk-UA', timezoneId: 'Europe/Kyiv',
          });
          try {
            const page = await context.newPage();
            const destination = PROFILE + '?locale=' + (prefix ? 'en' : 'uk');
            for (const route of ['/', '/artists.html', '/concert.html', '/concerts/new-year-fantasy-27122026.html',
              '/concerts/vivre-aimer-rever-22112026.html']) {
              await page.goto(BASE + prefix + route, {waitUntil: 'domcontentloaded'});
              const buttons = page.locator('.hdr a.btn-acc');
              assert.deepEqual(await buttons.evaluateAll(links => links.map(link => [
                link.getAttribute('href'), link.getAttribute('target'), link.getAttribute('rel')])),
                [[destination, '_blank', 'noopener'], [destination, '_blank', 'noopener']], route);
              if (width === 1440) {
                assert.ok(await page.locator('.hdr .right a.btn-acc').isVisible(), `${route}: desktop ticket button visible`);
              } else if (javaScriptEnabled) {
                // On mobile the ticket button lives in the menu: it shows once the menu opens.
                await page.locator('.menu-btn').click();
                await page.locator('.hdr nav a.mobile-ticket').waitFor({state: 'visible', timeout: 3000});
              }
            }
          } finally {
            await context.close();
          }
        }
      }
    }
    console.log('Header ticket buttons visible and open the Eventmate profile in both languages');
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
