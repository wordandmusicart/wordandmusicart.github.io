#!/usr/bin/env node
/* Mobile navigation regression checks. Run against a local server on :4175.
 * node tools/test_mobile_header.cjs
 * Optional SITE_URL and PLAYWRIGHT_MODULE override runtime locations.
 */
const assert = require('node:assert/strict');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || '/Users/rusanivsky/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const BASE = process.env.SITE_URL || 'http://127.0.0.1:4175';

async function settleScroll(page, y) {
  await page.evaluate(async target => {
    window.scrollTo({top: target, behavior: 'instant'});
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }, y);
  assert.equal(await page.evaluate(() => scrollY), y, 'The requested scroll must actually occur');
}
async function settledVisibility(page, visible) {
  await page.waitForFunction(expected => {
    const header = document.querySelector('.hdr');
    const logo = header.querySelector(':scope > .logo');
    const btn = header.querySelector('.menu-btn');
    const rect = logo.getBoundingClientRect();
    const opacity = Number(getComputedStyle(logo).opacity);
    const btnRect = btn.getBoundingClientRect();
    const btnOk = !header.inert && !btn.inert && btnRect.width > 0 && btnRect.bottom <= innerHeight;
    return btnOk && (expected ? !logo.inert && rect.top >= 0 && opacity >= 0.99 : logo.inert && rect.bottom <= 0 && opacity <= 0.01);
  }, visible, {timeout: 2500});
}

(async () => {
  const browser = await chromium.launch({headless: true});
  let failures = 0;
  async function test(name, body) {
    const context = await browser.newContext({viewport: {width: 390, height: 844}, userAgent: 'WordMusicAcceptanceBot'});
    context.setDefaultTimeout(4000);
    try {
      const page = await context.newPage();
      await body(page);
      console.log('PASS ' + name);
    } catch (error) {
      failures++;
      console.error('FAIL ' + name + '\n' + error.stack);
    } finally { await context.close(); }
  }
  try {
    for (const [language, route, scrollRoute] of [['UA', '/', '/concerts.html'], ['EN', '/en/', '/en/concerts.html']]) {
      await test(`${language}: mobile language labels align and link has 44px tap target`, async page => {
        await page.goto(BASE + route);
        await page.locator('.menu-btn').click();
        assert.equal(await page.locator('.menu-btn').getAttribute('aria-expanded'), 'true');
        const result = await page.locator('.hdr .mobile-lang').evaluate(group => {
          const state = node => {
            const style = getComputedStyle(node), rect = node.getBoundingClientRect();
            // Range rectangles measure the text, independently of target padding.
            const range = document.createRange(); range.selectNodeContents(node);
            const text = range.getBoundingClientRect();
            return {fontSize: style.fontSize, lineHeight: style.lineHeight,
              center: text.y + text.height / 2, width: rect.width, height: rect.height,
              visible: rect.width > 0 && rect.height > 0};
          };
          return {current: state(group.querySelector('span')), alternate: state(group.querySelector('a'))};
        });
        assert.ok(result.current.visible && result.alternate.visible);
        assert.equal(result.current.fontSize, result.alternate.fontSize, 'UA/EN labels must have equal type size');
        assert.equal(result.current.lineHeight, result.alternate.lineHeight, 'UA/EN labels must have equal line height');
        assert.ok(Math.abs(result.current.center - result.alternate.center) <= 1, 'UA/EN text centres must align within 1px');
        assert.ok(result.alternate.width >= 44 && result.alternate.height >= 44,
          `Language tap area ${result.alternate.width.toFixed(1)} × ${result.alternate.height.toFixed(1)} must be at least 44 × 44px`);
        for (const vp of [{width: 390, height: 844}, {width: 390, height: 667}]) {
          await page.setViewportSize(vp);
          await page.waitForTimeout(350);
          const clearance = await page.evaluate(() => {
            const nav = document.getElementById('nav');
            const ticket = nav.querySelector('.mobile-ticket').getBoundingClientRect();
            const btn = document.querySelector('.menu-btn').getBoundingClientRect();
            return {
              ticketBottom: Math.round(ticket.bottom),
              btnTop: Math.round(btn.top),
              overflowY: Math.round(nav.scrollHeight - nav.clientHeight),
            };
          });
          assert.ok(clearance.ticketBottom <= clearance.btnTop - 20,
            `${language} ${vp.width}x${vp.height}: ticket button (${clearance.ticketBottom}) must clear close pill (${clearance.btnTop}) by >=20px`);
          assert.ok(clearance.overflowY <= 1,
            `${language} ${vp.width}x${vp.height}: open drawer must not require scrolling (overflowY=${clearance.overflowY})`);
        }
        await page.setViewportSize({width: 390, height: 844});
      });
      await test(`${language}: the current menu row differs from the others by the accent colour only`, async page => {
        for (const leaf of ['concerts', 'artists', 'photo', 'video', 'team']) {
          await page.goto(BASE + route + leaf + '.html');
          await page.locator('.menu-btn').click();
          await page.waitForTimeout(400);
          const menu = await page.evaluate(() => {
            const probe = document.createElement('i'); document.body.append(probe);
            const token = (property, value) => { probe.style[property] = value; return getComputedStyle(probe)[property]; };
            const row = node => { const s = getComputedStyle(node);
              return {current: node.hasAttribute('aria-current'), color: s.color, height: node.getBoundingClientRect().height,
                line: s.textDecorationLine, border: s.borderBottomColor, box: s.boxShadow}; };
            return {accent: token('color', 'var(--accent)'), shadow: token('boxShadow', 'var(--floating-shadow)'),
              panel: getComputedStyle(document.getElementById('nav')).boxShadow,
              rows: [...document.querySelectorAll('#nav > a:not(.btn)')].map(row)};
          });
          const current = menu.rows.filter(row => row.current), other = menu.rows.find(row => !row.current);
          assert.equal(current.length, 1, `${leaf}: one current row`);
          assert.equal(current[0].color, menu.accent, `${leaf}: the current row uses --accent`);
          assert.notEqual(other.color, menu.accent);
          for (const key of ['height', 'line', 'border', 'box'])
            assert.equal(current[0][key], other[key], `${leaf}: ${key} must match the other rows`);
          assert.equal(menu.panel, menu.shadow, `${leaf}: the menu panel uses --floating-shadow`);
        }
      });
      await test(`${language}: header ignores ±8px noise and returns after sustained 32px upward scroll`, async page => {
        await page.goto(BASE + scrollRoute);
        await settleScroll(page, 600);
        await settledVisibility(page, false);
        for (const y of [592, 600, 608, 600]) {
          await settleScroll(page, y);
          assert.equal(await page.locator('.hdr > .logo').evaluate(logo => logo.inert), true,
            `Hidden top bar must not toggle for direction noise at y=${y}`);
          assert.equal(await page.locator('.menu-btn').evaluate(btn => btn.inert), false,
            `Bottom menu button stays interactive at y=${y}`);
        }
        await settleScroll(page, 568);
        await settledVisibility(page, true);
        for (const y of [576, 568, 560, 568]) {
          await settleScroll(page, y);
          assert.equal(await page.locator('.hdr > .logo').evaluate(logo => logo.inert), false,
            `Visible top bar must not toggle for direction noise at y=${y}`);
        }
      });
    }
    await test('Header logo size and position match homepage across inner pages, and pill fades in on scroll', async page => {
      for (const vp of [{width: 390, height: 844}, {width: 1440, height: 900}]) {
        await page.setViewportSize(vp);
        await page.goto(BASE + '/');
        const homeLogo = await page.locator('.hdr .logo .logo-light, .hdr .logo .logo-dark').evaluateAll(imgs => {
          const visible = imgs.find(img => getComputedStyle(img).display !== 'none');
          if (!visible) return null;
          const r = visible.getBoundingClientRect();
          return {height: r.height, top: r.top, cx: r.left + r.width / 2};
        });
        assert.ok(homeLogo && homeLogo.height > 0, `Home logo must be visible at ${vp.width}px`);
        for (const inner of ['/concerts.html', '/concerts/new-year-fantasy-27122026.html', '/artists.html', '/en/concerts.html']) {
          await page.goto(BASE + inner);
          const innerLogo = await page.locator('.hdr .logo .logo-light, .hdr .logo .logo-dark').evaluateAll(imgs => {
            const visible = imgs.find(img => getComputedStyle(img).display !== 'none');
            if (!visible) return null;
            const r = visible.getBoundingClientRect();
            return {height: r.height, top: r.top, cx: r.left + r.width / 2};
          });
          assert.ok(Math.abs(innerLogo.height - homeLogo.height) <= 0.5,
            `${inner} at ${vp.width}px: header logo height ${innerLogo.height}px must match home ${homeLogo.height}px`);
          if (vp.width <= 1100) {
            assert.ok(Math.abs(innerLogo.top - homeLogo.top) <= 0.5,
              `${inner} at ${vp.width}px: header logo top ${innerLogo.top}px must match home ${homeLogo.top}px`);
            assert.ok(Math.abs(innerLogo.cx - homeLogo.cx) <= 1,
              `${inner} at ${vp.width}px: header logo centerX ${innerLogo.cx}px must match home ${homeLogo.cx}px`);
          }
        }
      }
      await page.setViewportSize({width: 390, height: 844});
      await page.goto(BASE + '/concerts.html');
      const atTop = await page.evaluate(() => ({
        scrolled: document.querySelector('.hdr').classList.contains('is-scrolled'),
        pillOpacity: Number(getComputedStyle(document.querySelector('.hdr > .logo'), '::before').opacity),
      }));
      assert.equal(atTop.scrolled, false, 'Inner page starts without is-scrolled pill at scrollY=0');
      assert.equal(atTop.pillOpacity, 0, 'Inner page top logo pill starts invisible at scrollY=0');
      await settleScroll(page, 120);
      await page.waitForTimeout(350);
      const afterScroll = await page.evaluate(() => ({
        scrolled: document.querySelector('.hdr').classList.contains('is-scrolled'),
        hidden: document.querySelector('.hdr').classList.contains('is-hidden'),
        pillOpacity: Number(getComputedStyle(document.querySelector('.hdr > .logo'), '::before').opacity),
      }));
      assert.equal(afterScroll.scrolled, true, 'Scrolling adds is-scrolled pill on inner page');
      assert.equal(afterScroll.hidden, false, 'Logo stays visible at scrollY=120 before hide threshold');
      assert.ok(afterScroll.pillOpacity >= 0.99, 'Scrolled inner page logo smoothly fades in glass pill');
    });
    await test('The logo pill fades gently with its snow, never in a jump (owner, 26.12.2026)', async page => {
      await page.clock.install({time: new Date('2026-12-26T12:00:00Z')});
      await page.goto(BASE + '/concerts.html', {waitUntil: 'load'});
      await page.clock.runFor(3000);
      // Freeze the running fades at a chosen moment and read what is on screen then.
      const at = (y, moment) => page.evaluate(async ([y, moment]) => {
        const logo = document.querySelector('.hdr > .logo'), cap = logo.querySelector('.snow-cap');
        const scrolled = new Promise(resolve => new MutationObserver(resolve).observe(document.querySelector('.hdr'), {attributes: true}));
        window.scrollTo({top: y, behavior: 'instant'});
        await scrolled;
        const fades = logo.getAnimations({subtree: true}).filter(a => a.transitionProperty === 'opacity');
        fades.forEach(a => { a.pause(); a.currentTime = moment; });
        const state = {pill: Number(getComputedStyle(logo, '::before').opacity), snow: Number(getComputedStyle(cap).opacity)};
        fades.forEach(a => a.finish());
        return state;
      }, [y, moment]);
      const away = await (async () => { const run = at(120, 60); await page.clock.runFor(100); return run; })();
      assert.ok(away.pill <= .4, `60ms after leaving the top the pill is still faint: ${away.pill}`);
      assert.ok(Math.abs(away.pill - away.snow) <= .05, `snow appears with the pill: ${JSON.stringify(away)}`);
      const back = await (async () => { const run = at(0, 100); await page.clock.runFor(100); return run; })();
      assert.ok(back.pill >= .8, `100ms after returning to the top the pill is still there: ${back.pill}`);
      assert.ok(Math.abs(back.pill - back.snow) <= .05, `snow leaves with the pill: ${JSON.stringify(back)}`);
    });
    await test('Reduced motion removes header hide/show transitions', async page => {
      await page.emulateMedia({reducedMotion: 'reduce'});
      await page.goto(BASE + '/concerts.html');
      for (const y of [600, 560]) {
        await settleScroll(page, y);
        const durations = await page.locator('.hdr > .logo').evaluate(logo => getComputedStyle(logo).transitionDuration.split(',').map(value => parseFloat(value)));
        assert.ok(durations.every(duration => duration === 0), `Reduced-motion transition durations: ${durations}`);
        await settledVisibility(page, y === 560);
      }
    });
  } finally { await browser.close(); }
  console.log(`Mobile header acceptance: ${failures ? failures + ' failed' : 'all passed'}`);
  process.exitCode = failures ? 1 : 0;
})().catch(error => { console.error(error); process.exitCode = 1; });
