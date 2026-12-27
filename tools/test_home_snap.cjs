#!/usr/bin/env node
/* Home scrolls one full-screen slide at a time on desktop (document), portrait mobile and compact landscape such as an unfolded iPhone Duo (<main> container); landscape phones and other pages scroll freely.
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
  const test = async (name, viewport, route, fn, colorScheme = 'light') => {
    const context = await browser.newContext({viewport, colorScheme, locale: 'uk-UA', timezoneId: 'Europe/Kyiv'});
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
      await test(`${route} mobile ${vp.width}x${vp.height} snaps cleanly with bare logo and no overlap`, vp, route, async page => {
        assert.equal(await mainSnapType(page), 'y mandatory');
        const info = await page.evaluate(() => {
          const main = document.querySelector('body.home > main');
          const btn = document.querySelector('.menu-btn').getBoundingClientRect();
          const logoEl = document.querySelector('.hdr > .logo');
          const logo = logoEl.getBoundingClientRect();
          const logoStyle = getComputedStyle(logoEl);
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
            logo: {
              top: Math.round(logo.top), bottom: Math.round(logo.bottom),
              left: Math.round(logo.left), right: Math.round(logo.right),
              bg: logoStyle.backgroundColor, border: logoStyle.borderTopWidth, shadow: logoStyle.boxShadow,
            },
            slides,
          };
        });
        assert.ok(info.docW <= vp.width, `docW ${info.docW} <= ${vp.width}`);
        assert.equal(info.slides.length, 7);
        assert.ok(info.btn.bottom <= vp.height && info.btn.top >= vp.height - 80, `menu button ${JSON.stringify(info.btn)} pinned at bottom`);
        assert.ok(info.logo.top >= 8 && info.logo.top <= 20, `top logo must float with space above: ${JSON.stringify(info.logo)}`);
        assert.ok(info.logo.bottom <= 64, `top logo must stay compact (bottom<=64): ${JSON.stringify(info.logo)}`);
        assert.equal(info.logo.bg, 'rgba(0, 0, 0, 0)', 'home top logo has no pill background');
        assert.equal(info.logo.border, '0px', 'home top logo has no pill border');
        assert.equal(info.logo.shadow, 'none', 'home top logo has no pill shadow');
        assert.ok(Math.abs((info.logo.left + info.logo.right) / 2 - vp.width / 2) <= 2, `top logo must be centered: ${JSON.stringify(info.logo)}`);
        for (let i = 0; i < info.slides.length; i++) {
          const slide = info.slides[i];
          assert.equal(slide.align, 'start', `${slide.id} scrollSnapAlign`);
          assert.equal(slide.stop, 'always', `${slide.id} scrollSnapStop`);
          assert.ok(Math.abs(slide.height - vp.height) <= 1, `${slide.id} height ${slide.height} !== ${vp.height}`);
          assert.ok(slide.overflowY <= 1, `${slide.id} overflowY ${slide.overflowY}`);
          await page.evaluate(top => document.querySelector('body.home > main').scrollTo({top, behavior: 'instant'}), slide.top);
          await page.waitForTimeout(350);
          const overlap = await page.evaluate(idx => {
            const main = document.querySelector('body.home > main');
            const s = [...document.querySelectorAll('.hero > .main, .hero > aside, .home-scene:not(.hero)')][idx];
            const btnEl = document.querySelector('.menu-btn');
            const b = btnEl.getBoundingClientRect();
            const l = document.querySelector('.hdr > .logo').getBoundingClientRect();
            const hdr = document.querySelector('.hdr');
            const hits = [];
            const topHits = [];
            for (const el of s.querySelectorAll('a, button, h1, h2, p, .venue-caption, footer > div, footer nav')) {
              const r = el.getBoundingClientRect();
              if (r.width === 0 || r.height === 0) continue;
              if (r.right > b.left && r.left < b.right && r.bottom > b.top - 4 && r.top < b.bottom) {
                hits.push(`${el.tagName}:${(el.innerText || '').trim().slice(0, 24)} bottom=${Math.round(r.bottom)} vs btnTop=${Math.round(b.top)}`);
              }
              if (r.right > l.left && r.left < l.right && r.top < l.bottom + 4 && r.bottom > l.top) {
                topHits.push(`${el.tagName}:${(el.innerText || '').trim().slice(0, 24)} top=${Math.round(r.top)} vs logoBottom=${Math.round(l.bottom)}`);
              }
            }
            return {
              scrollTop: Math.round(main.scrollTop),
              inverted: hdr.classList.contains('is-inverted'),
              btnInverted: btnEl.classList.contains('is-inverted'),
              btnBg: getComputedStyle(btnEl).backgroundColor,
              lightShown: getComputedStyle(hdr.querySelector('.logo-light')).display !== 'none',
              darkShown: getComputedStyle(hdr.querySelector('.logo-dark')).display !== 'none',
              hits, topHits,
            };
          }, i);
          assert.ok(Math.abs(overlap.scrollTop - slide.top) <= 1, `${slide.id} scrollTop ${overlap.scrollTop} vs ${slide.top}`);
          assert.equal(overlap.inverted, slide.id === 'about', `${slide.id} inverted class`);
          assert.equal(overlap.btnInverted, slide.id === 'about', `${slide.id} .menu-btn inverted class`);
          assert.equal(overlap.btnBg, slide.id === 'about' ? 'rgb(245, 245, 245)' : 'rgb(22, 22, 22)', `${slide.id} .menu-btn light-mode bg`);
          assert.equal(overlap.lightShown, slide.id !== 'about', `${slide.id} light-mode logo visibility`);
          assert.equal(overlap.darkShown, slide.id === 'about', `${slide.id} dark-mode logo visibility`);
          assert.deepEqual(overlap.hits, [], `${slide.id} overlaps .menu-btn`);
          assert.deepEqual(overlap.topHits, [], `${slide.id} overlaps top .logo`);
        }
        const allSlideTops = await page.evaluate(() => {
          const targets = [
            ['.hero > .main', '.hero > .main > :first-child'],
            ['.hero > aside', '.hero > aside > :first-child'],
            ['.home .about', '.home .about .lab'],
            ['.home-archive', '.home-archive .h2'],
            ['.home-media', '.home-media .h2'],
            ['.home-locations', '.home-locations .h2'],
            ['.home-contact', '.home-contact .l .meta'],
          ];
          return targets.map(([slideSel, firstSel]) => {
            const slide = document.querySelector(slideSel);
            const first = document.querySelector(firstSel);
            return {
              sel: slideSel,
              firstTop: Math.round(first.getBoundingClientRect().top - slide.getBoundingClientRect().top),
            };
          });
        });
        const mediaTop = allSlideTops.find(s => s.sel === '.home-media').firstTop;
        for (const s of allSlideTops) {
          assert.ok(Math.abs(s.firstTop - mediaTop) <= 3, `${s.sel} firstTop ${s.firstTop}px must match .home-media ${mediaTop}px`);
        }
        const planes = await page.evaluate(() => ['.home-archive', '.home-media', '.home-locations'].map(sel => {
          const sec = document.querySelector(sel);
          const sr = sec.getBoundingClientRect();
          const head = sec.querySelector('.sec-head');
          const h2 = sec.querySelector('.h2, h2');
          const body = head.nextElementSibling;
          return {
            sel,
            h2Top: Math.round(h2.getBoundingClientRect().top - sr.top),
            bodyTop: Math.round(body.getBoundingClientRect().top - sr.top),
          };
        }));
        const ref = planes.find(p => p.sel === '.home-media');
        for (const p of planes) {
          assert.ok(Math.abs(p.h2Top - ref.h2Top) <= 2, `${p.sel} h2Top ${p.h2Top}px must match .home-media ${ref.h2Top}px`);
          assert.ok(Math.abs(p.bodyTop - ref.bodyTop) <= 4, `${p.sel} bodyTop ${p.bodyTop}px must match .home-media ${ref.bodyTop}px`);
        }
        await page.locator('.menu-btn').click();
        await page.waitForTimeout(350);
        await page.locator('#nav a[href$="#contacts"]').click();
        await page.waitForFunction(() => {
          const main = document.querySelector('body.home > main');
          const target = document.getElementById('contacts');
          return Math.abs(target.getBoundingClientRect().top) <= 2 && main.scrollTop > 0;
        }, null, {timeout: 3000});
      });
    }
  }
  await test('/ dark mobile inverts logo and menu pill polarity over #about and restores when drawer opens', {width: 390, height: 844}, '/', async page => {
    const readState = async () => page.evaluate(() => {
      const btn = document.querySelector('.menu-btn');
      return {
        inverted: document.querySelector('.hdr').classList.contains('is-inverted'),
        btnInverted: btn.classList.contains('is-inverted'),
        btnBg: getComputedStyle(btn).backgroundColor,
        lightShown: getComputedStyle(document.querySelector('.hdr .logo-light')).display !== 'none',
        darkShown: getComputedStyle(document.querySelector('.hdr .logo-dark')).display !== 'none',
      };
    });
    const onHero = await readState();
    assert.deepEqual(onHero, {inverted: false, btnInverted: false, btnBg: 'rgb(237, 237, 237)', lightShown: false, darkShown: true});
    await page.evaluate(() => {
      const top = document.getElementById('about').getBoundingClientRect().top + document.querySelector('body.home > main').scrollTop;
      document.querySelector('body.home > main').scrollTo({top, behavior: 'instant'});
    });
    await page.waitForTimeout(350);
    const onAbout = await readState();
    assert.deepEqual(onAbout, {inverted: true, btnInverted: true, btnBg: 'rgb(28, 28, 28)', lightShown: true, darkShown: false});
    await page.locator('.menu-btn').click();
    await page.waitForTimeout(350);
    assert.equal(await page.locator('.menu-btn').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(237, 237, 237)', 'open drawer restores normal --btn contrast');
  }, 'dark');
  // iPhone Duo unfolded in Safari: 951x537 with the toolbar, ~620 without it; 951x700 covers small landscape windows.
  for (const route of ['/', '/en/']) for (const [vp, scheme] of [[{width: 951, height: 537}, 'light'], [{width: 951, height: 620}, 'dark'], [{width: 1024, height: 700}, 'light']]) {
    await test(`${route} compact landscape ${vp.width}x${vp.height} ${scheme} fits every scene`, vp, route, async page => {
      assert.equal(await snapType(page), 'none');
      assert.equal(await mainSnapType(page), 'y mandatory');
      const count = await page.locator('.home-scene').count();
      assert.equal(count, 6);
      for (let i = 0; i < count; i++) {
        const r = await page.evaluate(async index => {
          const main = document.querySelector('body.home > main');
          const scene = document.querySelectorAll('.home-scene')[index];
          main.scrollTo({top: scene.getBoundingClientRect().top + main.scrollTop, behavior: 'instant'});
          await new Promise(done => setTimeout(done, 350));
          const box = scene.getBoundingClientRect(), hits = [];
          const btn = document.querySelector('.menu-btn').getBoundingClientRect();
          const logo = document.querySelector('.hdr > .logo').getBoundingClientRect();
          for (const el of scene.querySelectorAll('a, button, h1, h2, p, img, .meta, .venue-caption, footer > div')) {
            const e = el.getBoundingClientRect();
            if (!e.width || !e.height) continue;
            const name = `${el.tagName}.${el.className} ${(el.textContent || '').trim().slice(0, 20)}`;
            if (!el.closest('.next-banner, .card .pic, .tile') && (e.bottom > innerHeight || e.top < 0)) hits.push(`${name} leaves the screen`);
            for (const [what, b] of [['menu', btn], ['logo', logo]]) if (e.right > b.left && e.left < b.right && e.bottom > b.top - 4 && e.top < b.bottom + 4) hits.push(`${name} under ${what}`);
          }
          const probe = document.createElement('i');
          probe.style.color = `var(--${scene.classList.contains('about') ? 'ink' : 'paper'})`;
          document.body.append(probe);
          const want = getComputedStyle(probe).color;
          probe.remove();
          return {id: scene.id, top: Math.round(box.top), height: Math.round(box.height), over: scene.scrollHeight - scene.clientHeight, hits, want, canvas: getComputedStyle(document.documentElement).backgroundColor, body: getComputedStyle(document.body).backgroundColor, docW: document.documentElement.scrollWidth};
        }, i);
        assert.ok(Math.abs(r.top) <= 1, `${r.id} aligned: ${r.top}`);
        assert.ok(Math.abs(r.height - vp.height) <= 1, `${r.id} height ${r.height}`);
        assert.ok(r.over <= 1, `${r.id} overflows by ${r.over}`);
        assert.ok(r.docW <= vp.width, `${r.id} page width ${r.docW}`);
        assert.deepEqual(r.hits, [], r.id);
        assert.equal(r.body, 'rgba(0, 0, 0, 0)', 'an opaque body would hide the scene colour from Safari');
        assert.equal(r.canvas, r.want, `${r.id}: Safari paints its bars with the scene colour`);
      }
    }, scheme);
  }
  // Foldables in the mobile layout: Pixel Fold and Galaxy Z Fold unfolded, Duo unfolded upright, Duo folded.
  for (const route of ['/', '/en/']) for (const vp of [{width: 841, height: 590}, {width: 829, height: 570}, {width: 749, height: 700}, {width: 701, height: 740}, {width: 669, height: 819}, {width: 386, height: 600}, {width: 382, height: 580}]) {
    await test(`${route} foldable ${vp.width}x${vp.height} fits every slide and the menu`, vp, route, async page => {
      const slides = '.hero > .main, .hero > aside, .home-scene:not(.hero)';
      const count = await page.locator(slides).count();
      assert.equal(count, 7);
      for (let i = 0; i < count; i++) {
        const hits = await page.evaluate(async ([sel, index]) => {
          const main = document.querySelector('body.home > main');
          const slide = document.querySelectorAll(sel)[index];
          main.scrollTo({top: slide.getBoundingClientRect().top + main.scrollTop, behavior: 'instant'});
          await new Promise(done => setTimeout(done, 350));
          const b = document.querySelector('.menu-btn').getBoundingClientRect(), out = [];
          for (const el of slide.querySelectorAll('a, button, h1, h2, p, .card .t, .meta, .venue-caption, footer > div')) {
            const e = el.getBoundingClientRect();
            if (!e.width || !e.height) continue;
            const name = `${slide.id || slide.className} ${el.tagName}.${el.className} ${(el.textContent || '').trim().slice(0, 20)}`;
            if (e.bottom > innerHeight || e.top < 0) out.push(`${name} leaves the screen`);
            if (e.right > b.left && e.left < b.right && e.bottom > b.top - 4 && e.top < b.bottom) out.push(`${name} under menu`);
          }
          return out;
        }, [slides, i]);
        assert.deepEqual(hits, []);
      }
      if (vp.width < 400) {
        const air = await page.evaluate(() => {
          const box = s => document.querySelector('.home-contact ' + s).getBoundingClientRect();
          return [box('.c1').top - box('.follow').bottom, box('.ftr').top - box('.c1').bottom, document.querySelector('.menu-btn').getBoundingClientRect().top - box('.ftr').bottom];
        });
        assert.ok(air.every(gap => gap >= 16), `contacts are not cramped (owner, 27.12.2026): ${air}`);
      }
      await page.locator('.menu-btn').click();
      await page.waitForTimeout(500);
      const menu = await page.evaluate(() => {
        const nav = document.getElementById('nav');
        const last = [...nav.children].filter(e => e.getBoundingClientRect().height).pop();
        return {over: nav.scrollHeight - nav.clientHeight, gap: document.querySelector('.menu-btn').getBoundingClientRect().top - last.getBoundingClientRect().bottom};
      });
      assert.ok(menu.over <= 1, `menu scrolls by ${menu.over}`);
      assert.ok(menu.gap >= 4, `last menu row is ${menu.gap}px above the close button`);
    });
  }
  for (const route of ['/concerts/stabat-mater.html', '/en/concerts/new-year-fantasy-27122026.html']) for (const vp of [{width: 841, height: 590}, {width: 669, height: 819}]) {
    await test(`${route} foldable ${vp.width}x${vp.height} shows title, date and poster together`, vp, route, async page => {
      const r = await page.evaluate(() => {
        const box = sel => document.querySelector(sel).getBoundingClientRect();
        return {h1: box('.c-hero h1'), date: box('.c-hero .facts .big'), poster: box('.c-hero figure img')};
      });
      assert.ok(r.h1.bottom < vp.height && r.date.bottom < vp.height, 'title and date are on the first screen');
      assert.ok(r.poster.left >= r.h1.right - 1 && r.poster.bottom <= vp.height, 'the whole poster stands beside the title');
    });
  }
  await test('/ phone: Safari bars follow the inverted scene', {width: 382, height: 580}, '/', async page => {
    const canvas = () => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
    assert.equal(await canvas(), 'rgb(245, 245, 245)');
    await page.evaluate(() => document.getElementById('about').scrollIntoView({behavior: 'instant'}));
    await page.waitForTimeout(350);
    assert.equal(await canvas(), 'rgb(22, 22, 22)');
  });
  await test('/ folding and unfolding a Duo keeps the scene', {width: 382, height: 580}, '/', async page => {
    const top = id => page.evaluate(name => Math.round(document.getElementById(name).getBoundingClientRect().top), id);
    for (const id of ['about', 'media']) {
      await page.evaluate(name => document.getElementById(name).scrollIntoView({behavior: 'instant'}), id);
      await page.waitForTimeout(500);
      for (const size of [{width: 951, height: 537}, {width: 382, height: 580}]) {
        await page.setViewportSize(size);
        await page.waitForTimeout(900);
        assert.ok(Math.abs(await top(id)) <= 1, `${id} at ${size.width}: ${await top(id)}`);
      }
    }
  });
  await test('/ short landscape phone scrolls freely', {width: 844, height: 390}, '/', async page => {
    assert.equal(await snapType(page), 'none');
    assert.equal(await mainSnapType(page), 'none');
  });
  for (const [label, viewport] of [['desktop', {width: 1440, height: 900}], ['mobile', {width: 390, height: 844}]]) {
    await test(`/artists.html ${label} scrolls freely`, viewport, '/artists.html', async page => {
      assert.equal(await snapType(page), 'none');
      if (label === 'mobile') {
        const pill = await page.locator('.hdr > .logo').evaluate(el => {
          const r = el.getBoundingClientRect();
          return {radius: getComputedStyle(el).borderTopLeftRadius, width: Math.round(r.width), height: Math.round(r.height), left: Math.round(r.left), right: Math.round(r.right)};
        });
        assert.equal(pill.radius, '999px');
        assert.ok(pill.height >= 50 && pill.height <= 56, `inner pill height should be ~52px: ${JSON.stringify(pill)}`);
        assert.ok(pill.width >= 350 && pill.left === 16 && pill.right === 374, `inner pill should span full mobile width with 16px inset: ${JSON.stringify(pill)}`);
      }
    });
  }
  await browser.close();
  console.log(failed ? `Home snap: ${failed} failed` : 'Home snap: all passed');
  process.exit(failed ? 1 : 0);
})();
