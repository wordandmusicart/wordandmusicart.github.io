/* Winter snow (December and January): dots fall on a grid behind the content
   and pile up on the top edges of the header, pictures and buttons.
   Rules: docs/design-system.md §8. */
(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  if (reduced.matches || ![11, 0].includes(new Date().getMonth())) return;

  const CELL = 8;          // grid step, px
  const TICK = 60;         // ms between steps
  const ROWS = 3;          // deepest drift
  const CATCH = .5;        // share of flakes an edge stops; the rest pass behind it
  const FLOATING = '.hdr.wrap,.hdr>.logo,.subnav,.menu-btn';
  const RESTING = ['.next-banner', '.card .pic', '.tile .ph', '.tile .vid', '.poster', '.pt', '.arow .th', '.vmain .pic',
    '.frag-thumb', '.performer-portrait', '.artist-portrait', '.artist-author-photo', '.btn', '.btn-o']
    .map(selector => 'main ' + selector).join();

  const main = document.querySelector('main');
  if (!main) return;
  const surfaces = new Map();
  const near = new Set();
  const bands = [];
  let flakes = [], width = 0, height = 0, ratio = 1, ticks = 0, timer = 0;
  let sky, layer, observer, themes;

  const make = (tag, name) => {
    const el = document.createElement(tag);
    el.className = name;
    el.setAttribute('aria-hidden', 'true');
    return el;
  };
  const clear = el => /^(transparent|rgba\(.*, 0\))$/.test(getComputedStyle(el).backgroundColor);
  const dot = (context, x, y, size) => {
    context.beginPath();
    context.arc(x, y, size, 0, 7);
    context.fill();
  };
  const brush = (canvas, w, h) => {
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    const context = canvas.getContext('2d');
    context.scale(ratio, ratio);
    context.fillStyle = getComputedStyle(canvas).color;
    return context;
  };

  /* Falling snow */
  const spawn = (flake, y) => {
    flake.x = Math.floor(Math.random() * Math.ceil(width / CELL)) * CELL + CELL / 2;
    flake.y = y;
    flake.size = Math.random() < .3 ? 1.5 : .75;
    flake.pace = flake.size > 1 ? 2 : 3 + Math.floor(Math.random() * 2);
    flake.phase = Math.floor(Math.random() * 12);
    return flake;
  };
  const paint = (context, dx, dy) => {
    context.clearRect(0, 0, width, height);
    for (const {x, y, size} of flakes) dot(context, x - dx, y - dy, size);
  };
  const paintSky = () => {
    paint(sky.context, 0, 0);
    // Sections with their own background would hide the snow behind them.
    for (const band of bands) {
      const box = band.section.getBoundingClientRect();
      const seen = box.bottom > 0 && box.top < height && box.height > 0;
      if (seen !== !!band.context) {
        band.context = seen ? brush(band.canvas, width, height) : null;
        if (!seen) band.canvas.width = band.canvas.height = 0;
      }
      if (!seen) continue;
      band.canvas.style.transform = `translate(${-box.left}px,${-box.top}px)`;
      paint(band.context, 0, 0);
    }
  };

  /* Settled snow */
  const redraw = surface => {
    surface.context = brush(surface.canvas, surface.width, surface.depth);
    for (const settled of surface.dots) dot(surface.context, ...settled);
  };
  const shape = (surface, box) => {
    const {el} = surface;
    surface.width = box.width;
    const corner = getComputedStyle(el).borderTopLeftRadius;
    const radius = Math.min(corner.endsWith('%') ? box.width * parseFloat(corner) / 100 : parseFloat(corner) || 0, box.width / 2, box.height / 2);
    // Never reach the picture above; a floating panel never reaches the screen edge.
    let room = el.matches('.hdr>.logo') ? 1 : ROWS;
    for (const other of near) {
      if (other === surface || other.floating) continue;
      const above = other.el.getBoundingClientRect();
      if (above.bottom <= box.top + 1 && above.right > box.left && above.left < box.right) room = Math.min(room, Math.floor((box.top - above.bottom) / CELL));
    }
    room = Math.min(room, ROWS);
    surface.columns = [];
    surface.dots = [];
    const a = Math.random() * 7, b = Math.random() * 7;
    let start = ((CELL / 2 - box.left) % CELL + CELL) % CELL;
    if (start < 2) start += CELL;
    let deepest = 0;
    for (let x = start; x <= box.width - 2; x += CELL) {
      const past = Math.max(0, radius - x, x - (box.width - radius));
      const steep = past > radius * .62;
      const drop = radius - Math.sqrt(Math.max(0, radius * radius - past * past));
      const edge = Math.min(x, box.width - x) < CELL * 2;
      const drift = 2 + Math.sin(x / 47 + a) * .8 + Math.sin(x / 19 + b) * .6;
      if (!steep) deepest = Math.max(deepest, drop);
      surface.columns.push({x, drop, rows:0, limit:steep ? 0 : Math.min(room, edge ? 1 : Math.max(1, Math.round(drift)))});
    }
    surface.start = start;
    surface.rise = ROWS * CELL;
    surface.depth = Math.ceil(surface.rise + deepest);
    redraw(surface);
  };
  const place = (surface, box, origin) => {
    const {canvas, el} = surface;
    const left = surface.floating ? -el.clientLeft : box.left - origin.left;
    const top = (surface.floating ? -el.clientTop : box.top - origin.top) - surface.rise;
    const at = `translate(${left}px,${top}px)`;
    if (surface.at !== at) canvas.style.transform = surface.at = at;
    if (!surface.floating) return;
    // A floating panel takes the text colour of the section it passes over.
    const under = bands.find(({section}) => {
      const area = section.getBoundingClientRect();
      return area.top < box.top && area.bottom >= box.top;
    });
    const tint = under ? getComputedStyle(under.section).color : '';
    if (surface.tint === tint) return;
    surface.tint = canvas.style.color = tint;
    redraw(surface);
  };
  const usable = (surface, box) => {
    if (box.width < CELL * 6 || !box.height) return false;
    // The header is a panel on desktop and its logo is one on phones, each only while its background shows.
    if (surface.el.matches('.hdr>.logo')) {
      const panel = getComputedStyle(surface.el, '::before');
      return panel.content !== 'none' && +panel.opacity > 0;
    }
    return !surface.el.matches('.hdr') || !clear(surface.el);
  };
  const measure = () => {
    const origin = layer.getBoundingClientRect();
    for (const surface of near) {
      const box = surface.box = surface.el.getBoundingClientRect();
      surface.ready = usable(surface, box);
      surface.canvas.hidden = !surface.ready;
      if (!surface.ready) continue;
      if (Math.abs((surface.width || 0) - box.width) > 1) shape(surface, box);
      place(surface, box, origin);
    }
  };
  const settle = (flake, from) => {
    for (const surface of near) {
      if (!surface.ready) continue;
      const {box, columns, start} = surface;
      let index = Math.round((flake.x - box.left - start) / CELL);
      let column = columns[index];
      if (!column || !column.limit) continue;
      const level = c => box.top + c.drop - c.rows * CELL;
      if (from >= level(column) || flake.y < level(column) || Math.random() > CATCH) continue;
      // Roll down to a lower neighbour so drifts stay soft.
      for (const side of Math.random() < .5 ? [-1, 1] : [1, -1]) {
        const next = columns[index + side];
        if (next && next.rows < Math.min(column.rows, next.limit)) { column = next; break; }
      }
      if (column.rows >= column.limit) continue;
      const settled = [column.x, surface.rise + column.drop - column.rows * CELL - CELL / 2, flake.size];
      column.rows++;
      surface.dots.push(settled);
      dot(surface.context, ...settled);
      return true;
    }
    return false;
  };

  const collect = () => {
    for (const [el, surface] of surfaces) if (!el.isConnected) {
      surface.canvas.remove(); observer.unobserve(el); near.delete(surface); surfaces.delete(el);
    }
    for (const el of document.querySelectorAll(FLOATING + ',' + RESTING)) {
      if (surfaces.has(el)) continue;
      const surface = {el, floating:el.matches(FLOATING), canvas:make('canvas', 'snow-cap')};
      // The phone ticket bar shares one panel with the menu button.
      if (el.matches('.menu-btn') && document.querySelector('.sticky-buy')) continue;
      surface.canvas.hidden = true;
      (surface.floating ? el : layer).append(surface.canvas);
      surfaces.set(el, surface);
      observer.observe(el);
    }
  };
  const step = () => {
    if (document.hidden) return;
    if (ticks++ % 16 === 0) collect();
    measure();
    for (const flake of flakes) {
      if ((ticks + flake.phase) % flake.pace) continue;
      const from = flake.y;
      flake.y += CELL;
      if (flake.y > height + CELL || settle(flake, from)) spawn(flake, -CELL / 2);
      else if (Math.random() < .12) flake.x += Math.random() < .5 ? CELL : -CELL;
    }
    paintSky();
  };
  const recolour = () => {
    sky.context.fillStyle = getComputedStyle(sky).color;
    for (const band of bands) if (band.context) band.context.fillStyle = getComputedStyle(band.canvas).color;
    for (const surface of surfaces.values()) if (surface.context) redraw(surface);
    follow();
  };
  const resize = () => {
    width = document.documentElement.clientWidth;
    height = innerHeight;
    ratio = Math.min(devicePixelRatio || 1, 2);
    sky.context = brush(sky, width, height);
    for (const band of bands) band.context = null;
    const amount = Math.min(260, Math.round(width * height / 5000));
    flakes = flakes.slice(0, amount);
    while (flakes.length < amount) flakes.push(spawn({}, Math.floor(Math.random() * height / CELL) * CELL + CELL / 2));
    paintSky();
  };

  const stop = () => {
    clearInterval(timer);
    observer?.disconnect();
    themes?.disconnect();
    removeEventListener('resize', resize);
    removeEventListener('scroll', follow, true);
    system.removeEventListener('change', recolour);
    document.querySelectorAll('.snow-sky,.snow-cap,.snow-caps,.snow-band').forEach(el => el.remove());
  };
  const follow = () => { measure(); paintSky(); };
  const system = matchMedia('(prefers-color-scheme: dark)');
  const start = () => {
    if (reduced.matches) return;
    sky = make('canvas', 'snow-sky');
    layer = make('div', 'snow-caps');
    document.body.append(sky);
    main.append(layer);
    for (const section of document.querySelectorAll('main section,main .news')) {
      if (clear(section)) continue;
      const holder = make('div', 'snow-band');
      const canvas = make('canvas', 'snow-sky');
      holder.append(canvas);
      section.append(holder);
      bands.push({section, canvas, context:null});
    }
    observer = new IntersectionObserver(entries => {
      for (const {target, isIntersecting} of entries) {
        const surface = surfaces.get(target);
        if (surface) near[isIntersecting ? 'add' : 'delete'](surface);
      }
    }, {rootMargin:'120px'});
    themes = new MutationObserver(recolour);
    themes.observe(document.documentElement, {attributes:true, attributeFilter:['data-theme']});
    system.addEventListener('change', recolour);
    addEventListener('resize', resize);
    addEventListener('scroll', follow, {capture:true, passive:true});
    reduced.addEventListener('change', () => { if (reduced.matches) stop(); });
    resize();
    timer = setInterval(step, TICK);
  };
  if (document.readyState === 'complete') start(); else addEventListener('load', start, {once:true});
})();
