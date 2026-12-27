/* Shared navigation: floating header, direction-aware visibility, accessible menu. */
(() => {
  const header = document.querySelector('.hdr');
  if (!header) return;
  const nav = header.querySelector('#nav');
  const button = header.querySelector('.menu-btn');
  const logo = header.querySelector(':scope > .logo');
  const mobile = matchMedia('(max-width:1100px)');
  const homeMain = document.body.classList.contains('home') ? document.querySelector('body.home > main') : null;
  const invertedBands = [...document.querySelectorAll('.about')];
  // The home page keeps its top bar pinned on desktop and portrait mobile slides (owner requests, 3 Oct & 15 Dec 2026).
  const pinned = () => document.body.classList.contains('home') && (!mobile.matches || innerHeight >= 500);
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const subnav = document.querySelector('.subnav');
  // The section after <main>: where it reaches the docked submenu, the submenu fades out in place.
  const afterMain = subnav?.closest('main')?.nextElementSibling;
  const stickyBuy = document.querySelector('.sticky-buy');
  const heroCta = document.querySelector('.c-hero .c-cta');
  const sections = subnav ? [...subnav.querySelectorAll('.links a[href^="#"]')]
    .map(link => ({ link, section: document.getElementById(link.hash.slice(1)) }))
    .filter(item => item.section) : [];
  let lastY = Math.max(0, window.scrollY);
  let direction = 0;
  let travel = 0;
  let frame = 0;
  let menuOpen = false;
  let currentSectionLink = null;
  let backdrop = null;
  let wasSubnavPinned = false;
  let lastHeaderVisible = null;
  let lastSubnavAway = false;
  let lastHeaderScrolled = null;
  let lastStickyVisible = null;
  let lastLogoInverted = null;
  let lastBtnInverted = null;

  if (button) {
    const isEn = document.documentElement.lang.toLowerCase().startsWith('en');
    const lblMenu = document.createElement('span');
    lblMenu.className = 'lbl lbl-menu';
    lblMenu.textContent = isEn ? 'Menu' : 'Меню';
    const lblClose = document.createElement('span');
    lblClose.className = 'lbl lbl-close';
    lblClose.textContent = isEn ? 'Close' : 'Закрити';
    button.append(lblMenu, lblClose);
    button.classList.add('has-labels');
  }
  if (nav) {
    backdrop = document.createElement('div');
    backdrop.className = 'nav-backdrop';
    backdrop.setAttribute('aria-hidden', 'true');
    nav.parentNode.insertBefore(backdrop, nav);
    backdrop.addEventListener('click', () => setMenu(false));
  }

  function readSubnavState() {
    if (!sections.length) return null;
    const navRect = subnav.getBoundingClientRect();
    const marker = navRect.bottom + 24;
    let current = sections[0].link;
    for (const item of sections) {
      if (item.section.getBoundingClientRect().top <= marker) current = item.link;
    }
    if (current === currentSectionLink) return null;
    const linkRect = current.getBoundingClientRect();
    let scrollDelta = 0;
    if (linkRect.left < navRect.left + 12) scrollDelta = linkRect.left - navRect.left - 12;
    else if (linkRect.right > navRect.right - 12) scrollDelta = linkRect.right - navRect.right + 12;
    return { current, scrollDelta };
  }
  function applySubnavState(state) {
    if (!state) return;
    for (const item of sections) {
      if (item.link === state.current) item.link.setAttribute('aria-current', 'location');
      else item.link.removeAttribute('aria-current');
    }
    currentSectionLink = state.current;
    if (state.scrollDelta) subnav.scrollBy({ left: state.scrollDelta, behavior: reducedMotion.matches ? 'auto' : 'smooth' });
  }
  function updateSubnav() { applySubnavAway(readSubnavAway()); applySubnavState(readSubnavState()); }

  function subnavPinnedAtTop(rect) {
    if (!subnav || !mobile.matches || readSubnavAway()) return false;
    const r = rect || subnav.getBoundingClientRect();
    return r.bottom > 0 && r.top <= 80;
  }

  function readSubnavAway() {
    if (!afterMain || !mobile.matches) return false;
    // On a tall screen the page can end before that section reaches the submenu, so the end of the page counts too.
    return afterMain.getBoundingClientRect().top <= 84 || document.documentElement.scrollHeight - innerHeight - window.scrollY <= 40;
  }
  function applySubnavAway(away) {
    if (!subnav || away === lastSubnavAway) return;
    lastSubnavAway = away;
    subnav.classList.toggle('is-away', away);
    subnav.inert = away;
  }

  function updateHeaderScrolled(y) {
    const scrolled = y > 12;
    if (scrolled === lastHeaderScrolled) return;
    lastHeaderScrolled = scrolled;
    header.classList.toggle('is-scrolled', scrolled);
  }

  function readStickyBuyVisible() {
    if (!stickyBuy) return false;
    return !heroCta || heroCta.getBoundingClientRect().bottom < 0;
  }
  function applyStickyBuyVisible(show) {
    if (!stickyBuy || show === lastStickyVisible) return;
    lastStickyVisible = show;
    stickyBuy.classList.toggle('is-visible', show);
    stickyBuy.inert = !show;
  }
  function updateStickyBuy() { applyStickyBuyVisible(readStickyBuyVisible()); }

  function readContrastState() {
    if (!invertedBands.length) return null;
    if (!mobile.matches) return { logoInv: false, btnInv: false };
    const bands = invertedBands.map(band => band.getBoundingClientRect());
    const isOver = el => {
      if (!el) return false;
      const rect = el.getBoundingClientRect();
      const midY = (rect.top + rect.bottom) / 2;
      return bands.some(r => r.top <= midY && r.bottom >= midY);
    };
    return { logoInv: isOver(logo), btnInv: isOver(button) };
  }
  function applyContrastState(state) {
    if (!state) return;
    if (state.logoInv !== lastLogoInverted) {
      lastLogoInverted = state.logoInv;
      header.classList.toggle('is-inverted', state.logoInv);
      // Safari paints its bars with the page canvas: it takes the colour of the scene on screen.
      document.documentElement.classList.toggle('scene-inverted', state.logoInv);
    }
    if (button && state.btnInv !== lastBtnInverted) {
      lastBtnInverted = state.btnInv;
      button.classList.toggle('is-inverted', state.btnInv);
    }
  }
  function updateLogoContrast() { applyContrastState(readContrastState()); }
  function showHeader(show) {
    if (show === lastHeaderVisible) return;
    lastHeaderVisible = show;
    header.classList.toggle('is-hidden', !show);
    if (mobile.matches) {
      // Only the top logo bar hides on scroll; the bottom floating menu button stays interactive.
      header.inert = false;
      if (logo) logo.inert = !show;
    } else {
      // A translated desktop header must not leave invisible links in the tab sequence.
      header.inert = !show;
      if (logo) logo.inert = false;
    }
  }
  function updateNavInert() {
    if (nav) nav.inert = mobile.matches ? !menuOpen : false;
  }
  function setMenu(open, returnFocus = false) {
    menuOpen = open && mobile.matches;
    nav?.classList.toggle('open', menuOpen);
    backdrop?.classList.toggle('open', menuOpen);
    updateNavInert();
    button?.setAttribute('aria-expanded', String(menuOpen));
    document.documentElement.classList.toggle('menu-open', menuOpen);
    if (menuOpen) showHeader(true);
    if (returnFocus) button?.focus({ preventScroll: true });
  }
  function update() {
    frame = 0;
    // Batch all DOM reads before any DOM writes to avoid layout thrashing during scroll.
    const y = Math.min(Math.max(0, window.scrollY), Math.max(0, document.documentElement.scrollHeight - innerHeight));
    const subnavRect = subnav && mobile.matches ? subnav.getBoundingClientRect() : null;
    const subnavAway = readSubnavAway();
    const subnavState = readSubnavState();
    const stickyVisible = readStickyBuyVisible();
    const contrastState = readContrastState();

    const delta = y - lastY;
    const hideThreshold = mobile.matches ? 420 : 220;
    updateHeaderScrolled(y);
    applySubnavAway(subnavAway);
    if (subnav && mobile.matches) {
      // On concert pages, hide and restore the logo at the exact same point where .subnav docks/undocks at the top.
      const subnavPinned = subnavPinnedAtTop(subnavRect);
      showHeader(menuOpen || header.contains(document.activeElement) || !subnavPinned);
      direction = 0;
      travel = 0;
      wasSubnavPinned = subnavPinned;
    } else if (pinned() || y <= hideThreshold || menuOpen || header.contains(document.activeElement)) {
      showHeader(true);
      if (y <= hideThreshold || menuOpen) { direction = 0; travel = 0; }
    } else if (delta) {
      const nextDirection = Math.sign(delta);
      if (nextDirection !== direction) { direction = nextDirection; travel = 0; }
      travel += Math.abs(delta);
      // Ignore small touch corrections and scroll bounce before reversing visibility.
      if (travel >= 24) showHeader(direction < 0);
    }
    lastY = y;
    applySubnavState(subnavState);
    applyStickyBuyVisible(stickyVisible);
    applyContrastState(contrastState);
  }
  button?.addEventListener('click', () => setMenu(!menuOpen));
  nav?.addEventListener('click', e => {
    const anchor = e.target.closest('a');
    if (!anchor) return;
    setMenu(false);
    const url = new URL(anchor.href, location.href);
    const norm = p => p.replace(/\/index\.html$/, '/');
    if (document.body.classList.contains('home') && mobile.matches && norm(url.pathname) === norm(location.pathname) && url.hash) {
      const target = document.getElementById(url.hash.slice(1));
      if (target) {
        e.preventDefault();
        target.scrollIntoView({ behavior: reducedMotion.matches ? 'auto' : 'smooth', block: 'start' });
        history.replaceState(null, '', url.hash);
      }
    }
  });
  subnav?.addEventListener('click', e => {
    const link = e.target.closest('.links a[href^="#"]');
    if (!link) return;
    const target = document.getElementById(link.hash.slice(1));
    if (target) showHeader(pinned() || (!mobile.matches && target.getBoundingClientRect().top <= subnav.getBoundingClientRect().bottom));
  });
  document.addEventListener('click', e => {
    if (menuOpen && !header.contains(e.target)) setMenu(false);
  });
  document.addEventListener('contextmenu', e => {
    if (e.target.closest('.artist-portrait, .artist-author-photo, .people .ph')) {
      e.preventDefault();
    }
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && menuOpen) { setMenu(false, true); return; }
    if (e.key !== 'Tab') return;
    showHeader(true);
    if (!menuOpen) return;
    const items = [...header.querySelectorAll('a,button')].filter(el => el.getClientRects().length);
    const first = items[0], last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
  });
  header.addEventListener('focusin', () => showHeader(true));
  window.addEventListener('scroll', () => { if (!frame) frame = requestAnimationFrame(update); }, { passive: true });
  homeMain?.addEventListener('scroll', () => { if (!frame) frame = requestAnimationFrame(update); }, { passive: true });
  if (homeMain) {
    // Folding or unfolding a phone changes the number of slides: stay on the scene that was on screen.
    const scenes = [...homeMain.querySelectorAll('.home-scene')];
    let scene = null;
    let settled = innerWidth;
    let folding = 0;
    // Safari re-snaps before it reports the new size: a scroll at an unsettled width is not the reader's.
    const remember = () => {
      if (folding || innerWidth !== settled) return;
      scene = scenes.find(item => { const r = item.getBoundingClientRect(); return r.top <= innerHeight / 2 && r.bottom > innerHeight / 2; }) || scene;
    };
    const restore = () => scene?.scrollIntoView({ behavior: 'instant' });
    homeMain.addEventListener('scrollend', remember, { passive: true });
    window.addEventListener('scrollend', remember, { passive: true });
    window.addEventListener('load', remember, { once: true });
    window.addEventListener('resize', () => {
      if (!mobile.matches || (innerWidth === settled && !folding)) { settled = innerWidth; return; }
      clearTimeout(folding);
      restore();
      folding = setTimeout(() => { restore(); settled = innerWidth; requestAnimationFrame(() => { folding = 0; }); }, 400);
    });
  }
  window.addEventListener('pageshow', () => { lastY = Math.max(0, scrollY); updateHeaderScrolled(lastY); wasSubnavPinned = subnavPinnedAtTop(); showHeader(!wasSubnavPinned); updateSubnav(); updateStickyBuy(); updateLogoContrast(); });
  window.addEventListener('resize', () => { updateHeaderScrolled(Math.max(0, scrollY)); wasSubnavPinned = subnavPinnedAtTop(); if (wasSubnavPinned && !menuOpen) showHeader(false); else if (pinned()) showHeader(true); updateSubnav(); updateStickyBuy(); updateLogoContrast(); });
  mobile.addEventListener('change', () => { lastHeaderVisible = null; lastLogoInverted = null; lastBtnInverted = null; setMenu(false); updateNavInert(); updateHeaderScrolled(Math.max(0, scrollY)); wasSubnavPinned = subnavPinnedAtTop(); if (wasSubnavPinned) showHeader(false); else if (pinned()) showHeader(true); updateSubnav(); updateLogoContrast(); });
  updateHeaderScrolled(lastY);
  wasSubnavPinned = subnavPinnedAtTop();
  showHeader(!wasSubnavPinned);
  updateSubnav();
  updateStickyBuy();
  updateNavInert();
  updateLogoContrast();

  // First-visit home splash handover: notes tuck below the horizon while the logo lands on .hdr > .logo.
  const root = document.documentElement;
  const splash = document.querySelector('.splash');
  const splashLogo = splash?.querySelector('.splash-logo');
  try { if (!window.__wmRedirect) sessionStorage.setItem('wm-seen', '1'); } catch {}

  function visibleImg(box) {
    if (!box) return null;
    for (const img of box.querySelectorAll('img')) {
      if (getComputedStyle(img).display !== 'none') return img;
    }
    return box.querySelector('img');
  }

  let splashTimers = [];
  function clearSplash() {
    window.wmSplashExit = null;
    splashTimers.forEach(clearTimeout);
    splashTimers = [];
    if (splashLogo?.getAnimations) splashLogo.getAnimations().forEach(a => a.cancel());
    splash?.querySelectorAll('.splash-note').forEach(n => n.getAnimations?.().forEach(a => a.cancel()));
    root.classList.remove('splash-on', 'splash-off', 'splash-clear', 'splash-fly', 'splash-landed');
    splash?.classList.remove('splash-clear');
  }
  window.wmSplashCancel = clearSplash;

  if (root.classList.contains('splash-on') && splash && splashLogo) {
    window.wmSplashExit = () => {
      window.wmSplashExit = null;
      if (reducedMotion.matches || !root.classList.contains('splash-on')) {
        clearSplash();
        return;
      }
      root.classList.add('splash-fly');
      const fromImg = visibleImg(splashLogo);
      const toImg = visibleImg(logo);
      const a = fromImg?.getBoundingClientRect();
      const b = toImg?.getBoundingClientRect();
      if (!a || !b || !a.width || !b.width || !splashLogo.animate) {
        root.classList.add('splash-landed');
        root.classList.remove('splash-fly');
        root.classList.add('splash-off');
        splashTimers.push(setTimeout(clearSplash, 300));
        return;
      }
      const dx = (b.left + b.width / 2) - (a.left + a.width / 2);
      const dy = (b.top + b.height / 2) - (a.top + a.height / 2);
      const sx = b.width / a.width;
      const sy = b.height / a.height;

      splash.querySelectorAll('.splash-note').forEach((note, i) => {
        note.animate(
          [{ opacity: 1, transform: 'translate3d(0,0,0) scale(1)' },
           { opacity: 0, transform: 'translate3d(0,22px,0) scale(.92)' }],
          { duration: 280, delay: i * 40, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'forwards' }
        );
      });

      root.classList.add('splash-clear');
      splash.classList.add('splash-clear');

      const fly = splashLogo.animate(
        [{ transform: 'translate3d(0,0,0) scale(1,1)' },
         { transform: `translate3d(${dx.toFixed(3)}px,${dy.toFixed(3)}px,0) scale(${sx.toFixed(5)},${sy.toFixed(5)})` }],
        { duration: 920, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' }
      );

      let landed = false;
      const onLand = () => {
        if (landed) return;
        landed = true;
        if (!root.classList.contains('splash-on') || reducedMotion.matches) {
          clearSplash();
          return;
        }
        root.classList.add('splash-landed');
        root.classList.remove('splash-fly');
        const fade = splashLogo.animate(
          [{ opacity: 1 }, { opacity: 0 }],
          { duration: 140, easing: 'linear', fill: 'forwards' }
        );
        fade.onfinish = clearSplash;
        splashTimers.push(setTimeout(clearSplash, 200));
      };
      fly.onfinish = onLand;
      splashTimers.push(setTimeout(onLand, 980));
    };
  }

  reducedMotion.addEventListener('change', () => { if (reducedMotion.matches) clearSplash(); });
  window.addEventListener('pageshow', e => { if (e.persisted) clearSplash(); });
})();

/* The next page of the site is fetched while the pointer rests on its link,
   so it opens at once. Documents only: photos and tickets are left alone. */
(() => {
  if (!HTMLScriptElement.supports || !HTMLScriptElement.supports('speculationrules')) return;
  const rules = document.createElement('script');
  rules.type = 'speculationrules';
  rules.textContent = JSON.stringify({ prefetch: [{
    where: { and: [
      { href_matches: '/*' },
      { not: { href_matches: '/assets/*' } },
      { not: { selector_matches: '[download], [target="_blank"], [data-lb]' } }
    ] },
    eagerness: 'moderate'
  }] });
  document.head.append(rules);
})();
