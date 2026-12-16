#!/usr/bin/env node
/* Acceptance suite for the first-visit home splash screen (/ and /en/).
 * SITE_URL=http://127.0.0.1:4175 node tools/test_splash.cjs
 */
const assert = require('node:assert/strict');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || '/Users/rusanivsky/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const BASE = process.env.SITE_URL || 'http://127.0.0.1:4175';

function installSplashMonitor() {
  const monitor = {
    sawSplashOn: false,
    sawClearPhase: false,
    sawFlyClass: false,
    midFlightFrames: 0,
    samples: 0,
    initial: null,
    bestLanding: null,
    overlapViolations: [],
    domReadySnapshot: null,
  };
  window.__splashMonitor = monitor;

  function parseTimeMs(value) {
    const first = String(value || '0s').split(',')[0].trim();
    if (first.endsWith('ms')) return Math.round(parseFloat(first) * 1000) / 1000;
    if (first.endsWith('s')) return Math.round(parseFloat(first) * 1e6) / 1e3;
    return parseFloat(first) || 0;
  }

  function bgAlpha(bg) {
    if (!bg || bg === 'transparent') return 0;
    const rgba = bg.match(/^rgba?\(([^)]+)\)$/i);
    if (rgba) {
      const parts = rgba[1].split(/[,/]/).map(s => s.trim()).filter(Boolean);
      if (parts.length < 4) return 1;
      const a = parts[3];
      return a.endsWith('%') ? parseFloat(a) / 100 : parseFloat(a);
    }
    const colorFn = bg.match(/^color\([^)]*\/\s*([^)]+)\)$/i);
    if (colorFn) {
      const a = colorFn[1].trim();
      return a.endsWith('%') ? parseFloat(a) / 100 : parseFloat(a);
    }
    return 1;
  }

  function getVisibleImg(container) {
    if (!container) return null;
    const imgs = container.querySelectorAll('img');
    for (const img of imgs) {
      if (getComputedStyle(img).display !== 'none') return img;
    }
    return imgs[0] || container;
  }

  function captureSnapshot() {
    const root = document.documentElement;
    const splash = document.querySelector('.splash');
    const splashLogo = document.querySelector('.splash-logo');
    const splashNotes = document.querySelector('.splash-notes');
    const hdrLogo = document.querySelector('.hdr > .logo');

    const splashStyle = splash ? getComputedStyle(splash) : null;
    const splashRect = splash ? splash.getBoundingClientRect() : null;
    const logoRect = splashLogo ? splashLogo.getBoundingClientRect() : null;
    const lightImg = splashLogo ? splashLogo.querySelector('.logo-light') : null;
    const darkImg = splashLogo ? splashLogo.querySelector('.logo-dark') : null;
    const lightDisplay = lightImg ? getComputedStyle(lightImg).display : null;
    const darkDisplay = darkImg ? getComputedStyle(darkImg).display : null;
    const activeSplashImg = getVisibleImg(splashLogo);
    const activeHeaderImg = getVisibleImg(hdrLogo);
    const splashLogoImgRect = activeSplashImg ? activeSplashImg.getBoundingClientRect() : null;
    const headerLogoImgRect = activeHeaderImg ? activeHeaderImg.getBoundingClientRect() : null;

    const notesStyle = splashNotes ? getComputedStyle(splashNotes) : null;
    const notesRect = splashNotes ? splashNotes.getBoundingClientRect() : null;
    const noteEls = splashNotes ? [...splashNotes.querySelectorAll('.splash-note')] : [];
    const notes = noteEls.map(note => {
      const r = note.getBoundingClientRect();
      const cs = getComputedStyle(note);
      const svg = note.querySelector('svg');
      const svgSig = svg ? svg.innerHTML.replace(/\s+/g, ' ').trim() : '';
      return {
        width: r.width,
        height: r.height,
        hasSvg: Boolean(svg && svgSig.length > 0),
        svgSig,
        animationName: cs.animationName,
        animationDurationMs: parseTimeMs(cs.animationDuration),
        animationDelayMs: parseTimeMs(cs.animationDelay),
      };
    });

    const hdrLogoStyle = hdrLogo ? getComputedStyle(hdrLogo) : null;

    return {
      pathname: location.pathname,
      splashOn: root.classList.contains('splash-on'),
      rootClasses: [...root.classList],
      hasSplash: Boolean(splash),
      ariaHidden: splash ? splash.getAttribute('aria-hidden') : null,
      insideMain: splash ? Boolean(splash.closest('main')) : false,
      splashDisplay: splashStyle ? splashStyle.display : null,
      splashPointerEvents: splashStyle ? splashStyle.pointerEvents : null,
      splashBg: splashStyle ? splashStyle.backgroundColor : null,
      splashRect: splashRect ? {left: splashRect.left, top: splashRect.top, width: splashRect.width, height: splashRect.height} : null,
      hasSplashLogo: Boolean(splashLogo),
      logoRect: logoRect ? {left: logoRect.left, top: logoRect.top, bottom: logoRect.bottom, width: logoRect.width, height: logoRect.height} : null,
      hasLightImg: Boolean(lightImg),
      hasDarkImg: Boolean(darkImg),
      lightDisplay,
      darkDisplay,
      splashLogoImgWidth: splashLogoImgRect ? splashLogoImgRect.width : 0,
      headerLogoImgWidth: headerLogoImgRect ? headerLogoImgRect.width : 0,
      headerLogoRect: headerLogoImgRect ? {left: headerLogoImgRect.left, top: headerLogoImgRect.top, width: headerLogoImgRect.width, height: headerLogoImgRect.height} : null,
      hdrLogoVisibility: hdrLogoStyle ? hdrLogoStyle.visibility : null,
      hdrLogoOpacity: hdrLogoStyle ? hdrLogoStyle.opacity : null,
      hasSplashNotes: Boolean(splashNotes),
      notesRect: notesRect ? {left: notesRect.left, top: notesRect.top, width: notesRect.width, height: notesRect.height} : null,
      notesOverflow: notesStyle ? notesStyle.overflow : null,
      notesOverflowY: notesStyle ? notesStyle.overflowY : null,
      notes,
    };
  }
  window.__captureSplashSnapshot = captureSnapshot;

  function sampleNow(tag) {
    const root = document.documentElement;
    if (!root) return;
    const splash = document.querySelector('.splash');
    const splashLogo = document.querySelector('.splash-logo');
    const hdrLogo = document.querySelector('.hdr > .logo');
    const hasSplashOn = root.classList.contains('splash-on');
    if (hasSplashOn) monitor.sawSplashOn = true;
    if (!splash || !splashLogo || !hdrLogo) return;

    const splashStyle = getComputedStyle(splash);
    if (splashStyle.display === 'none') return;

    const clearClass = root.classList.contains('splash-clear') || splash.classList.contains('splash-clear');
    const flyClass = root.classList.contains('splash-fly') || splash.classList.contains('splash-fly') || splashLogo.classList.contains('splash-fly');
    if (clearClass || bgAlpha(splashStyle.backgroundColor) < 0.95) {
      monitor.sawClearPhase = true;
    }
    if (flyClass) {
      monitor.sawFlyClass = true;
    }

    const sImg = getVisibleImg(splashLogo);
    const hImg = getVisibleImg(hdrLogo);
    if (!sImg || !hImg) return;
    const sRect = sImg.getBoundingClientRect();
    const hRect = hImg.getBoundingClientRect();
    if (sRect.width <= 0 || hRect.width <= 0) return;

    monitor.samples++;
    const sCx = sRect.left + sRect.width / 2;
    const sCy = sRect.top + sRect.height / 2;
    const hCx = hRect.left + hRect.width / 2;
    const hCy = hRect.top + hRect.height / 2;

    if (!monitor.initial && hasSplashOn) {
      monitor.initial = {cx: sCx, cy: sCy, width: sRect.width, height: sRect.height};
    }

    const dx = Math.abs(sCx - hCx);
    const dy = Math.abs(sCy - hCy);
    const dw = Math.abs(sRect.width - hRect.width);
    const distToTarget = Math.hypot(dx, dy);
    const score = distToTarget + dw;

    if (!monitor.bestLanding || score < monitor.bestLanding.score) {
      monitor.bestLanding = {
        tag,
        dx: Math.round(dx * 1000) / 1000,
        dy: Math.round(dy * 1000) / 1000,
        dw: Math.round(dw * 1000) / 1000,
        distToTarget: Math.round(distToTarget * 1000) / 1000,
        score,
        sWidth: sRect.width,
        hWidth: hRect.width,
      };
    }

    if (monitor.initial) {
      const distFromStart = Math.hypot(sCx - monitor.initial.cx, sCy - monitor.initial.cy);
      const widthDeltaFromStart = Math.abs(sRect.width - monitor.initial.width);
      const isMovingMidFlight = (distFromStart > 4 || widthDeltaFromStart > 4) && (distToTarget > 3 || dw > 3);
      if (isMovingMidFlight) monitor.midFlightFrames++;

      if ((flyClass || isMovingMidFlight) && (distToTarget > 3 || dw > 3)) {
        const hdrLogoStyle = getComputedStyle(hdrLogo);
        if (hdrLogoStyle.visibility !== 'hidden') {
          monitor.overlapViolations.push({
            tag,
            flyClass,
            distFromStart: Math.round(distFromStart * 100) / 100,
            distToTarget: Math.round(distToTarget * 100) / 100,
            dw: Math.round(dw * 100) / 100,
            hdrVisibility: hdrLogoStyle.visibility,
            hdrOpacity: hdrLogoStyle.opacity,
          });
        }
      }
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    queueMicrotask(() => {
      monitor.domReadySnapshot = captureSnapshot();
      sampleNow('domcontentloaded');
    });
  }, {once: true});

  const origAnimate = Element.prototype.animate;
  Element.prototype.animate = function(...args) {
    const anim = origAnimate.apply(this, args);
    if (this.closest && this.closest('.splash')) {
      sampleNow('waapi-start');
      anim.addEventListener('finish', () => {
        try {
          const prevFill = anim.effect && anim.effect.getTiming ? anim.effect.getTiming().fill : null;
          if (prevFill === 'none' || prevFill === 'backwards') {
            anim.effect.updateTiming({fill: 'forwards'});
            sampleNow('waapi-finish-filled');
            anim.effect.updateTiming({fill: prevFill});
          } else {
            sampleNow('waapi-finish');
          }
        } catch {
          sampleNow('waapi-finish-fallback');
        }
      });
    }
    return anim;
  };

  document.addEventListener('transitionend', e => {
    if (e.target && e.target.closest && e.target.closest('.splash')) {
      sampleNow('transitionend');
    }
  }, true);

  document.addEventListener('animationend', e => {
    if (e.target && e.target.closest && e.target.closest('.splash')) {
      sampleNow('animationend');
    }
  }, true);

  let postFinishFrames = 2;
  function loop() {
    sampleNow('raf');
    const root = document.documentElement;
    if (monitor.sawSplashOn && root && !root.classList.contains('splash-on')) {
      if (--postFinishFrames <= 0) return;
    }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}

async function readDomReadyOrLiveSnapshot(page) {
  return page.evaluate(() => {
    const mon = window.__splashMonitor;
    if (mon && mon.domReadySnapshot && mon.domReadySnapshot.splashLogoImgWidth > 0 && mon.domReadySnapshot.headerLogoImgWidth > 0) {
      return mon.domReadySnapshot;
    }
    if (typeof window.__captureSplashSnapshot === 'function') {
      const live = window.__captureSplashSnapshot();
      if (mon && mon.domReadySnapshot) {
        return {
          ...live,
          splashOn: mon.domReadySnapshot.splashOn,
          splashDisplay: mon.domReadySnapshot.splashDisplay,
          splashBg: mon.domReadySnapshot.splashBg,
        };
      }
      return live;
    }
    const root = document.documentElement;
    const splash = document.querySelector('.splash');
    const hdrLogo = document.querySelector('.hdr > .logo');
    const splashStyle = splash ? getComputedStyle(splash) : null;
    const hdrLogoStyle = hdrLogo ? getComputedStyle(hdrLogo) : null;
    return {
      pathname: location.pathname,
      splashOn: root.classList.contains('splash-on'),
      rootClasses: [...root.classList],
      hasSplash: Boolean(splash),
      splashDisplay: splashStyle ? splashStyle.display : null,
      hdrLogoVisibility: hdrLogoStyle ? hdrLogoStyle.visibility : null,
      hdrLogoOpacity: hdrLogoStyle ? hdrLogoStyle.opacity : null,
    };
  });
}

function assertInitialSplashAndNotes(snap, viewport, colorScheme, label) {
  // Criterion 1: splash-on, .splash geometry, aria-hidden, pointer-events, --paper background, centered optical logo
  assert.equal(snap.splashOn, true, `${label}: html must have .splash-on at domcontentloaded`);
  assert.equal(snap.hasSplash, true, `${label}: .splash element must exist`);
  assert.equal(snap.ariaHidden, 'true', `${label}: .splash must have aria-hidden="true"`);
  assert.equal(snap.insideMain, false, `${label}: .splash must be outside <main>`);
  assert.notEqual(snap.splashDisplay, 'none', `${label}: .splash must be visible initially`);
  assert.equal(snap.splashPointerEvents, 'none', `${label}: .splash must have pointer-events: none`);
  assert.equal(snap.splashRect.width, viewport.width, `${label}: .splash width must match viewport.width`);
  assert.equal(snap.splashRect.height, viewport.height, `${label}: .splash height must match viewport.height`);

  const expectedBg = colorScheme === 'light' ? 'rgb(245, 245, 245)' : 'rgb(28, 28, 28)';
  assert.equal(snap.splashBg, expectedBg, `${label}: .splash must use --paper background (${expectedBg})`);

  assert.equal(snap.hasSplashLogo, true, `${label}: .splash-logo must exist`);
  const logoCenterX = snap.logoRect.left + snap.logoRect.width / 2;
  assert.ok(
    Math.abs(logoCenterX - viewport.width / 2) <= 2,
    `${label}: .splash-logo centerX (${logoCenterX}) must be within 2px of viewport center (${viewport.width / 2})`
  );

  assert.equal(snap.hasLightImg, true, `${label}: .splash-logo must contain .logo-light`);
  assert.equal(snap.hasDarkImg, true, `${label}: .splash-logo must contain .logo-dark`);
  if (colorScheme === 'light') {
    assert.notEqual(snap.lightDisplay, 'none', `${label}: .logo-light must be shown in light mode`);
    assert.equal(snap.darkDisplay, 'none', `${label}: .logo-dark must be hidden in light mode`);
  } else {
    assert.notEqual(snap.darkDisplay, 'none', `${label}: .logo-dark must be shown in dark mode`);
    assert.equal(snap.lightDisplay, 'none', `${label}: .logo-light must be hidden in dark mode`);
  }

  assert.ok(snap.headerLogoImgWidth > 0, `${label}: .hdr > .logo img must have positive layout width`);
  assert.ok(
    snap.splashLogoImgWidth > snap.headerLogoImgWidth * 1.18,
    `${label}: .splash-logo img (${snap.splashLogoImgWidth}px) must be > 1.18x .hdr > .logo img (${snap.headerLogoImgWidth}px)`
  );

  // Criterion 2: 3 distinct small horizon notes under the logo
  assert.equal(snap.hasSplashNotes, true, `${label}: .splash-notes must exist`);
  assert.ok(
    snap.notesRect.top >= snap.logoRect.bottom + 6,
    `${label}: .splash-notes top (${snap.notesRect.top}) must be >= .splash-logo bottom + 6 (${snap.logoRect.bottom + 6})`
  );
  const notesCenterX = snap.notesRect.left + snap.notesRect.width / 2;
  assert.ok(
    Math.abs(notesCenterX - viewport.width / 2) <= 3,
    `${label}: .splash-notes centerX (${notesCenterX}) must be within 3px of viewport center (${viewport.width / 2})`
  );
  const clipsHorizon = ['hidden', 'clip'].includes(snap.notesOverflow) || ['hidden', 'clip'].includes(snap.notesOverflowY);
  assert.equal(
    clipsHorizon,
    true,
    `${label}: .splash-notes must clip horizon via overflow/overflowY hidden|clip (got overflow=${snap.notesOverflow}, overflowY=${snap.notesOverflowY})`
  );

  assert.equal(snap.notes.length, 3, `${label}: .splash-notes must contain exactly 3 .splash-note elements`);
  const svgSignatures = [];
  for (let i = 0; i < snap.notes.length; i++) {
    const n = snap.notes[i];
    assert.ok(n.width > 0 && n.width <= 22, `${label}: note[${i}] width (${n.width}px) must be in (0, 22]`);
    assert.ok(n.height > 0 && n.height <= 22, `${label}: note[${i}] height (${n.height}px) must be in (0, 22]`);
    assert.equal(n.hasSvg, true, `${label}: note[${i}] must contain non-empty SVG markup`);
    assert.notEqual(n.animationName, 'none', `${label}: note[${i}] must have an active CSS emergence animation`);
    assert.ok(n.animationDurationMs > 0, `${label}: note[${i}] animationDuration must be > 0ms`);
    svgSignatures.push(n.svgSig);
  }
  assert.equal(new Set(svgSignatures).size, 3, `${label}: all 3 .splash-note SVGs must have distinct inner SVG structure/path data`);

  const delays = snap.notes.map(n => n.animationDelayMs);
  assert.ok(
    delays[0] < delays[1] && delays[1] < delays[2],
    `${label}: note animation delays must stagger strictly one by one (got ${delays.join(', ')}ms)`
  );
  assert.ok(
    delays[1] - delays[0] >= 100 && delays[2] - delays[1] >= 100,
    `${label}: consecutive note animation delays must be >= 100ms apart (got ${delays.join(', ')}ms)`
  );
}

async function assertFlightAndCleanFinish(page, viewport, label) {
  const t0 = Date.now();
  await page.waitForFunction(
    () => !document.documentElement.classList.contains('splash-on'),
    null,
    {timeout: 4000}
  );
  const elapsed = Date.now() - t0;
  assert.ok(elapsed <= 4000, `${label}: splash must finish within <= 4000ms (took ${elapsed}ms)`);

  // Give 1 animation frame for any post-class micro-cleanup to settle and verify final DOM/CSS state
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));

  const result = await page.evaluate(() => {
    const root = document.documentElement;
    const splash = document.querySelector('.splash');
    const hdrLogo = document.querySelector('.hdr > .logo');
    const splashStyle = splash ? getComputedStyle(splash) : null;
    const hdrLogoStyle = hdrLogo ? getComputedStyle(hdrLogo) : null;
    const hdrImgs = hdrLogo ? [...hdrLogo.querySelectorAll('img')] : [];
    const activeHdrImg = hdrImgs.find(img => getComputedStyle(img).display !== 'none') || hdrLogo;
    const hdrRect = activeHdrImg ? activeHdrImg.getBoundingClientRect() : null;
    return {
      monitor: window.__splashMonitor,
      rootClasses: [...root.classList],
      splashDisplay: splashStyle ? splashStyle.display : null,
      hdrVisibility: hdrLogoStyle ? hdrLogoStyle.visibility : null,
      hdrOpacity: hdrLogoStyle ? hdrLogoStyle.opacity : null,
      hdrCenterX: hdrRect ? hdrRect.left + hdrRect.width / 2 : null,
      hdrTop: hdrRect ? hdrRect.top : null,
    };
  });

  const mon = result.monitor;
  assert.ok(mon, `${label}: splash frame monitor must exist`);
  assert.equal(mon.sawClearPhase, true, `${label}: .splash must enter .splash-clear or transparent background phase during transition`);
  assert.ok(mon.sawFlyClass || mon.midFlightFrames > 0, `${label}: .splash-logo must travel in flight toward .hdr > .logo`);
  assert.deepEqual(
    mon.overlapViolations,
    [],
    `${label}: during .splash-fly / flight before landing, .hdr > .logo must have visibility === "hidden"`
  );

  // Confirm header target position matches desktop top-left pill vs mobile top-center bare logo
  if (viewport.width >= 1200) {
    assert.ok(result.hdrCenterX < viewport.width * 0.35, `${label}: desktop .hdr > .logo target should be in top-left header pill`);
  } else {
    assert.ok(Math.abs(result.hdrCenterX - viewport.width / 2) <= 24, `${label}: mobile .hdr > .logo target should be top-center`);
  }

  assert.ok(mon.bestLanding, `${label}: flight landing sample must be recorded`);
  assert.ok(
    mon.bestLanding.dx <= 2,
    `${label}: landing dx (${mon.bestLanding.dx}px via ${mon.bestLanding.tag}) must be <= 2px`
  );
  assert.ok(
    mon.bestLanding.dy <= 2,
    `${label}: landing dy (${mon.bestLanding.dy}px via ${mon.bestLanding.tag}) must be <= 2px`
  );
  assert.ok(
    mon.bestLanding.dw <= 2,
    `${label}: landing width delta (${mon.bestLanding.dw}px via ${mon.bestLanding.tag}) must be <= 2px`
  );

  for (const cls of ['splash-on', 'splash-off', 'splash-clear', 'splash-fly']) {
    assert.equal(
      result.rootClasses.includes(cls),
      false,
      `${label}: documentElement must not retain .${cls} after completion (classes: ${result.rootClasses.join(' ')})`
    );
  }
  assert.equal(result.splashDisplay, 'none', `${label}: .splash must be display: none after completion`);
  assert.equal(result.hdrVisibility, 'visible', `${label}: .hdr > .logo must have visibility: visible after completion`);
  assert.equal(result.hdrOpacity, '1', `${label}: .hdr > .logo must have opacity: 1 after completion`);
}

async function assertSplashSkipped(page, label, {requireSplashElement = true} = {}) {
  const state = await readDomReadyOrLiveSnapshot(page);
  assert.equal(state.splashOn, false, `${label}: html must NOT have .splash-on`);
  if (requireSplashElement) {
    assert.equal(state.hasSplash, true, `${label}: .splash markup must exist on home page`);
    assert.equal(state.splashDisplay, 'none', `${label}: .splash must be display: none immediately`);
  } else if (state.hasSplash) {
    assert.equal(state.splashDisplay, 'none', `${label}: .splash (if present) must be display: none`);
  }
  assert.equal(state.hdrLogoVisibility, 'visible', `${label}: .hdr > .logo must be visible`);
  assert.equal(state.hdrLogoOpacity, '1', `${label}: .hdr > .logo must have opacity 1`);
}

(async () => {
  const browser = await chromium.launch();
  const failures = [];

  async function runCase(name, contextOptions, fn) {
    const context = await browser.newContext(contextOptions);
    if (contextOptions.javaScriptEnabled !== false) {
      await context.addInitScript(installSplashMonitor);
    }
    try {
      const page = await context.newPage();
      const pageErrors = [];
      page.on('pageerror', err => pageErrors.push(err.message));
      await fn(page, context);
      assert.deepEqual(pageErrors, [], `${name}: no uncaught page errors`);
      console.log(`PASS ${name}`);
    } catch (err) {
      failures.push(`${name}: ${err.message}`);
      console.error(`FAIL ${name}\n  ${err.message}`);
    } finally {
      await context.close();
    }
  }

  try {
    // 1, 2, 3: First-visit splash on / and /en/ at 1440x900 and 390x844 in light and dark mode
    const routes = ['/', '/en/'];
    const viewports = [
      {width: 1440, height: 900},
      {width: 390, height: 844},
    ];
    const schemes = ['light', 'dark'];

    for (const route of routes) {
      for (const viewport of viewports) {
        for (const colorScheme of schemes) {
          const label = `first-visit ${route} ${viewport.width}x${viewport.height} ${colorScheme}`;
          await runCase(
            label,
            {
              viewport,
              colorScheme,
              locale: route === '/' ? 'uk-UA' : 'en-US',
              timezoneId: 'Europe/Kyiv',
            },
            async page => {
              await page.goto(BASE + route, {waitUntil: 'domcontentloaded'});
              const snap = await readDomReadyOrLiveSnapshot(page);
              assertInitialSplashAndNotes(snap, viewport, colorScheme, label);
              await assertFlightAndCleanFinish(page, viewport, label);
            }
          );
        }
      }
    }

    // 4a: Once per session — reloading / or navigating to /en/ in same context skips splash
    await runCase(
      'session: once per session across reload and / -> /en/',
      {
        viewport: {width: 1440, height: 900},
        colorScheme: 'light',
        locale: 'uk-UA',
        timezoneId: 'Europe/Kyiv',
      },
      async page => {
        await page.goto(BASE + '/', {waitUntil: 'domcontentloaded'});
        const firstSnap = await readDomReadyOrLiveSnapshot(page);
        assert.equal(firstSnap.splashOn, true, 'initial visit to / activates splash-on');
        await assertFlightAndCleanFinish(page, {width: 1440, height: 900}, 'initial visit before reload');

        await page.reload({waitUntil: 'domcontentloaded'});
        await assertSplashSkipped(page, 'reload / in same session');

        await page.goto(BASE + '/en/', {waitUntil: 'domcontentloaded'});
        await assertSplashSkipped(page, 'navigate to /en/ in same session');
      }
    );

    // 4b: Inner-page entry (/concerts.html) shows no splash and marks session so / skips splash
    await runCase(
      'session: inner-page entry /concerts.html marks session before /',
      {
        viewport: {width: 1440, height: 900},
        colorScheme: 'light',
        locale: 'uk-UA',
        timezoneId: 'Europe/Kyiv',
      },
      async page => {
        await page.goto(BASE + '/concerts.html', {waitUntil: 'domcontentloaded'});
        await assertSplashSkipped(page, 'first entry on /concerts.html', {requireSplashElement: false});

        await page.goto(BASE + '/', {waitUntil: 'domcontentloaded'});
        await assertSplashSkipped(page, 'subsequent visit to / after /concerts.html');
      }
    );

    // 4c: Foreign visitor language redirect (/ -> /en/) still plays splash on /en/
    await runCase(
      'redirect: foreign visitor / -> /en/ plays splash on /en/',
      {
        viewport: {width: 1440, height: 900},
        colorScheme: 'light',
        locale: 'en-US',
        timezoneId: 'America/New_York',
      },
      async page => {
        const waitEn = page.waitForURL(
          url => url.pathname === '/en/' || url.pathname === '/en/index.html',
          {waitUntil: 'domcontentloaded', timeout: 5000}
        );
        await page.goto(BASE + '/', {waitUntil: 'commit'}).catch(err => {
          if (!/interrupted|ERR_ABORTED/i.test(String(err))) throw err;
        });
        await waitEn;

        const snap = await readDomReadyOrLiveSnapshot(page);
        assert.ok(
          snap.pathname === '/en/' || snap.pathname === '/en/index.html',
          `foreign visitor must land on /en/ (got ${snap.pathname})`
        );
        assertInitialSplashAndNotes(snap, {width: 1440, height: 900}, 'light', 'redirected /en/');
        await assertFlightAndCleanFinish(page, {width: 1440, height: 900}, 'redirected /en/');
      }
    );

    // 4d-1: prefers-reduced-motion: reduce skips splash completely on fresh context
    await runCase(
      'reduced-motion: initial prefers-reduced-motion: reduce skips splash',
      {
        viewport: {width: 1440, height: 900},
        colorScheme: 'light',
        locale: 'uk-UA',
        timezoneId: 'Europe/Kyiv',
        reducedMotion: 'reduce',
      },
      async page => {
        await page.goto(BASE + '/', {waitUntil: 'domcontentloaded'});
        await assertSplashSkipped(page, 'reducedMotion: reduce on /');
      }
    );

    // 4d-2: toggling prefers-reduced-motion: reduce mid-splash immediately hides .splash and reveals .hdr > .logo
    await runCase(
      'reduced-motion: toggling prefers-reduced-motion: reduce mid-splash immediately dismisses',
      {
        viewport: {width: 1440, height: 900},
        colorScheme: 'light',
        locale: 'uk-UA',
        timezoneId: 'Europe/Kyiv',
      },
      async page => {
        await page.goto(BASE + '/', {waitUntil: 'domcontentloaded'});
        const initial = await readDomReadyOrLiveSnapshot(page);
        assert.equal(initial.splashOn, true, 'mid-splash test must start with active splash-on');

        const tToggle = Date.now();
        await page.emulateMedia({reducedMotion: 'reduce'});
        await page.waitForFunction(
          () => {
            const root = document.documentElement;
            const splash = document.querySelector('.splash');
            const hdrLogo = document.querySelector('.hdr > .logo');
            if (!splash || !hdrLogo) return false;
            const hdrStyle = getComputedStyle(hdrLogo);
            return (
              !root.classList.contains('splash-on') &&
              getComputedStyle(splash).display === 'none' &&
              hdrStyle.visibility === 'visible' &&
              hdrStyle.opacity === '1'
            );
          },
          null,
          {timeout: 250}
        );
        const toggleElapsed = Date.now() - tToggle;
        assert.ok(toggleElapsed <= 250, `mid-splash reduced-motion toggle must dismiss immediately (took ${toggleElapsed}ms)`);
      }
    );

    // 4e-1: Crawler UA skips splash completely
    for (const route of ['/', '/en/']) {
      await runCase(
        `crawler UA Googlebot/2.1 skips splash on ${route}`,
        {
          viewport: {width: 1440, height: 900},
          colorScheme: 'light',
          locale: 'uk-UA',
          timezoneId: 'Europe/Kyiv',
          userAgent: 'Googlebot/2.1',
        },
        async page => {
          await page.goto(BASE + route, {waitUntil: 'domcontentloaded'});
          await assertSplashSkipped(page, `Googlebot/2.1 on ${route}`);
        }
      );
    }

    // 4e-2: JavaScript disabled skips splash completely
    for (const route of ['/', '/en/']) {
      await runCase(
        `javaScriptEnabled: false skips splash on ${route}`,
        {
          viewport: {width: 1440, height: 900},
          colorScheme: 'light',
          locale: 'uk-UA',
          timezoneId: 'Europe/Kyiv',
          javaScriptEnabled: false,
        },
        async page => {
          await page.goto(BASE + route, {waitUntil: 'domcontentloaded'});
          await assertSplashSkipped(page, `no-JS on ${route}`);
        }
      );
    }

    // 4f: Fallback when header.js fails — head boot script dismisses splash within <= 2500ms
    await runCase(
      'fallback: aborted header.js still cleanly dismisses splash within <= 2500ms',
      {
        viewport: {width: 1440, height: 900},
        colorScheme: 'light',
        locale: 'uk-UA',
        timezoneId: 'Europe/Kyiv',
      },
      async page => {
        await page.route('**/assets/header.js*', route => route.abort());
        const tNav = Date.now();
        await page.goto(BASE + '/', {waitUntil: 'domcontentloaded'});
        const initial = await readDomReadyOrLiveSnapshot(page);
        assert.equal(initial.splashOn, true, 'head boot script activates splash-on before deferred header.js');

        await page.waitForFunction(
          () => {
            const root = document.documentElement;
            const splash = document.querySelector('.splash');
            return !root.classList.contains('splash-on') && splash && getComputedStyle(splash).display === 'none';
          },
          null,
          {timeout: 2500}
        );
        const fallbackElapsed = Date.now() - tNav;
        assert.ok(fallbackElapsed <= 2500, `fallback must dismiss splash within <= 2500ms (took ${fallbackElapsed}ms)`);

        const after = await page.evaluate(() => {
          const root = document.documentElement;
          const splash = document.querySelector('.splash');
          const hdrLogo = document.querySelector('.hdr > .logo');
          const hdrStyle = hdrLogo ? getComputedStyle(hdrLogo) : null;
          return {
            rootClasses: [...root.classList],
            splashDisplay: splash ? getComputedStyle(splash).display : null,
            hdrVisibility: hdrStyle ? hdrStyle.visibility : null,
            hdrOpacity: hdrStyle ? hdrStyle.opacity : null,
          };
        });
        for (const cls of ['splash-on', 'splash-off', 'splash-clear', 'splash-fly']) {
          assert.equal(after.rootClasses.includes(cls), false, `fallback must clean up .${cls}`);
        }
        assert.equal(after.splashDisplay, 'none', 'fallback leaves .splash hidden');
        assert.equal(after.hdrVisibility, 'visible', 'fallback leaves .hdr > .logo visible');
        assert.equal(after.hdrOpacity, '1', 'fallback leaves .hdr > .logo at opacity 1');
      }
    );
  } finally {
    await browser.close();
  }

  if (failures.length) {
    console.error(`Splash acceptance: ${failures.length} failed`);
    process.exit(1);
  }
  console.log('Splash acceptance: all passed');
})().catch(err => {
  console.error(err);
  process.exit(1);
});
