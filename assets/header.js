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

  function updateSubnav() {
    if (!sections.length) return;
    const marker = subnav.getBoundingClientRect().bottom + 24;
    let current = sections[0].link;
    for (const item of sections) {
      if (item.section.getBoundingClientRect().top <= marker) current = item.link;
    }
    if (current === currentSectionLink) return;
    for (const item of sections) {
      if (item.link === current) item.link.setAttribute('aria-current', 'location');
      else item.link.removeAttribute('aria-current');
    }
    currentSectionLink = current;
    const linkRect = current.getBoundingClientRect();
    const navRect = subnav.getBoundingClientRect();
    let scrollDelta = 0;
    if (linkRect.left < navRect.left + 12) scrollDelta = linkRect.left - navRect.left - 12;
    else if (linkRect.right > navRect.right - 12) scrollDelta = linkRect.right - navRect.right + 12;
    if (scrollDelta) subnav.scrollBy({ left: scrollDelta, behavior: reducedMotion.matches ? 'auto' : 'smooth' });
  }

  function subnavPinnedAtTop() {
    if (!subnav || !mobile.matches) return false;
    const rect = subnav.getBoundingClientRect();
    return rect.bottom > 0 && rect.top <= 80;
  }

  function updateHeaderScrolled(y) {
    header.classList.toggle('is-scrolled', y > 12);
  }

  function updateStickyBuy() {
    if (!stickyBuy) return;
    const show = !heroCta || heroCta.getBoundingClientRect().bottom < 0;
    stickyBuy.classList.toggle('is-visible', show);
    stickyBuy.inert = !show;
  }

  function updateLogoContrast() {
    if (!invertedBands.length) return;
    if (!mobile.matches) {
      header.classList.remove('is-inverted');
      button?.classList.remove('is-inverted');
      return;
    }
    const isOverInverted = el => {
      if (!el) return false;
      const rect = el.getBoundingClientRect();
      const midY = (rect.top + rect.bottom) / 2;
      return invertedBands.some(band => {
        const r = band.getBoundingClientRect();
        return r.top <= midY && r.bottom >= midY;
      });
    };
    header.classList.toggle('is-inverted', isOverInverted(logo));
    button?.classList.toggle('is-inverted', isOverInverted(button));
  }
  function showHeader(show) {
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
    const y = Math.min(Math.max(0, window.scrollY), Math.max(0, document.documentElement.scrollHeight - innerHeight));
    const delta = y - lastY;
    const hideThreshold = mobile.matches ? 420 : 220;
    updateHeaderScrolled(y);
    if (subnav && mobile.matches) {
      // On concert pages, hide and restore the logo at the exact same point where .subnav docks/undocks at the top.
      const subnavPinned = subnavPinnedAtTop();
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
    updateSubnav();
    updateStickyBuy();
    updateLogoContrast();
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
  window.addEventListener('pageshow', () => { lastY = Math.max(0, scrollY); updateHeaderScrolled(lastY); wasSubnavPinned = subnavPinnedAtTop(); showHeader(!wasSubnavPinned); updateSubnav(); updateStickyBuy(); updateLogoContrast(); });
  window.addEventListener('resize', () => { updateHeaderScrolled(Math.max(0, scrollY)); wasSubnavPinned = subnavPinnedAtTop(); if (wasSubnavPinned && !menuOpen) showHeader(false); else if (pinned()) showHeader(true); updateSubnav(); updateStickyBuy(); updateLogoContrast(); });
  mobile.addEventListener('change', () => { setMenu(false); updateNavInert(); updateHeaderScrolled(Math.max(0, scrollY)); wasSubnavPinned = subnavPinnedAtTop(); if (wasSubnavPinned) showHeader(false); else if (pinned()) showHeader(true); updateLogoContrast(); });
  updateHeaderScrolled(lastY);
  wasSubnavPinned = subnavPinnedAtTop();
  showHeader(!wasSubnavPinned);
  updateSubnav();
  updateStickyBuy();
  updateNavInert();
  updateLogoContrast();
})();
