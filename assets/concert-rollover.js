/* word&music — moves the current concert to the archive by itself.
   tools/tickets.py writes data-concert, data-start and data-close (start + 1 hour unless
   concert.html carries <meta name="ticket-sales-end">) into this script tag on every page. */
(() => {
  const {concert, start, close} = document.currentScript.dataset;
  const root = document.documentElement;
  const closeAt = Date.parse(close);
  if (!concert || Number.isNaN(closeAt)) return;
  const en = root.lang === 'en';
  const onConcertPage = [concert, concert.replace(/concerts\/[^/]+$/, 'concert.html')].includes(location.pathname);
  const all = (selector, scope = document) => [...scope.querySelectorAll(selector)];
  const isConcert = node => !!node.querySelector(`a[href^="${concert}"]`);
  let archived = false;

  function closeConcertPage() {
    all('.sticky-buy,.subnav .r,.c-cta a[href*="eventmate.app/"],script[type="application/ld+json"]').forEach(node => node.remove());
    all('.crumbs .status').forEach(node => {
      node.className = 'meta muted';
      node.textContent = en ? 'Past concert' : 'Архівний концерт';
    });
    all('.facts .price-range').forEach(node => node.closest('.fact-summary').remove());
    all('.facts-ticketed').forEach(node => node.classList.remove('facts-ticketed'));
    // The description in the past tense waits in the page until the concert is over.
    const about = document.getElementById('past-about');
    if (about) document.querySelector('#about .body').replaceChildren(about.content.cloneNode(true));
  }

  function moveListingCard() {
    all('[data-sec="up"]').forEach(section => {
      all('.upc', section).filter(isConcert).forEach(card => card.remove());
      if (section.querySelector('.upc')) return;
      section.remove();
      all('.chip[data-f="up"]').forEach(chip => {
        if (chip.getAttribute('aria-pressed') === 'true') document.querySelector('.chip[data-f="all"]').click();
        chip.remove();
      });
    });
    const row = document.getElementById('past-concert-row');
    const list = document.querySelector('#archive .wrap');
    if (!row || !list || isConcert(list)) return;
    const year = start.slice(0, 4);
    let block = all('.year', list).find(node => node.querySelector('.y').textContent.trim() === year);
    if (!block) {
      block = document.createElement('div');
      block.className = 'year';
      block.innerHTML = `<div class="y tem">${year}</div><div></div>`;
      list.querySelector('.sec-head').after(block);
    }
    block.lastElementChild.prepend(row.content.cloneNode(true));
  }

  function archive() {
    if (archived || Date.now() < closeAt) return;
    archived = true;
    root.classList.add('concert-past');
    if (onConcertPage) root.classList.add('concert-page-past');
    // Deferred scripts (home-archive.js reads the home card) have run by DOMContentLoaded.
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', update, {once: true});
    else update();
  }

  function update() {
    all('.hdr .btn-acc').forEach(node => node.remove());
    all('.hero aside').filter(isConcert).forEach(node => node.remove());
    if (onConcertPage) closeConcertPage();
    moveListingCard();
    dispatchEvent(new Event('resize'));
  }

  function wait() {
    archive();
    // setTimeout overflows after 24.8 days, so long waits go in steps.
    if (!archived) setTimeout(wait, Math.min(closeAt - Date.now(), 864e5));
  }
  wait();
  // Timers sleep with the device: look again when the page comes back.
  document.addEventListener('visibilitychange', archive);
  addEventListener('pageshow', archive);
})();
