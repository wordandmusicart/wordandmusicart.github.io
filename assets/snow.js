/* Winter snow (December and January): dots float down behind the content, crumble
   into grains and pile up in drifts on the top edges of the header, pictures
   and buttons. Scrolling carries the dots along with parallax. The pointer or a
   finger sweeps the drifts away; on phones a panel that gives way to another
   shakes its snow off.
   Rules: docs/design-system.md §8. */
(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  if (reduced.matches || ![11, 0].includes(new Date().getMonth())) return;

  const FRAME = 1000 / 30; // ms between frames of the fall
  const CATCH = .5;        // share of dots an edge stops; the rest pass behind it
  const GRAIN = 1;         // settled snow is made of grains this big, px
  const PEAK = 20;         // deepest natural drift, px
  const STACK = 28;        // most grains in a column, swept heaps included
  const BROOM = {mouse:13, touch:20}; // half-width of the sweep, px
  const DUST = 520;        // most grains in the air at once
  const SHAKE = 350;       // how long a panel sheds its snow, ms
  const FLOATING = '.hdr.wrap,.hdr>.logo,.subnav,.menu-btn';
  const RESTING = ['.next-banner', '.card .pic', '.tile .ph', '.tile .vid', '.poster', '.pt', '.arow .th', '.vmain .pic',
    '.frag-thumb', '.performer-portrait', '.artist-portrait', '.artist-author-photo', '.btn', '.btn-o']
    .map(selector => 'main ' + selector).join();

  const main = document.querySelector('main');
  if (!main) return;
  const surfaces = new Map();
  const near = new Set();
  const restless = new Set();
  const shaken = new Map();
  const bands = [];
  let flakes = [], width = 0, height = 0, ratio = 1, ticks = 0, fall = 0, nap = 0, shown = 0;
  let loose = [], frame = 0, last = 0, position = 0;
  let sky, air, layer, observer, themes, panels;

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
  const prepare = (canvas, w, h) => {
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
    flake.lane = Math.random() * width;      // the line it sways around
    flake.y = y;
    flake.size = Math.random() < .3 ? 1.5 : .75;
    flake.depth = flake.size > 1 ? .5 + Math.random() * .2 : .15 + Math.random() * .2; // share of the scroll it follows
    flake.speed = flake.size > 1 ? 55 + Math.random() * 20 : 30 + Math.random() * 18; // px a second
    flake.sway = 4 + Math.random() * 10;
    flake.turn = .4 + Math.random() * .6;
    flake.phase = Math.random() * 7;
    flake.x = flake.lane + Math.sin(flake.phase) * flake.sway;
    return flake;
  };
  /* Parallax: scrolling carries the snow along, near dots faster than far ones.
     What leaves at one edge comes back at the other, so the snow stays even. */
  const carry = () => {
    const before = position;
    position = scrollY + main.scrollTop; // on phones the home page scrolls inside <main>
    const moved = position - before, span = height + 8;
    for (const flake of flakes) flake.y = ((flake.y + 4 - moved * flake.depth) % span + span) % span - 4;
    for (const grain of loose) grain.y -= moved * .5;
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
        band.context = seen ? prepare(band.canvas, width, height) : null;
        if (!seen) band.canvas.width = band.canvas.height = 0;
      }
      if (!seen) continue;
      band.canvas.style.transform = `translate(${-box.left}px,${-box.top}px)`;
      paint(band.context, 0, 0);
    }
  };

  /* Settled snow: a height field of grains */
  const tone = canvas => {
    const [red, green, blue] = getComputedStyle(canvas).color.match(/[\d.]+/g).map(Number);
    return [red, green, blue, red > 128 ? .95 : .3];
  };
  const redraw = (surface, from = 0, to = surface.count - 1) => {
    const {canvas, rows, heights, base} = surface;
    const [red, green, blue, alpha] = surface.tone = surface.tone || tone(canvas);
    const wide = to - from + 1;
    const image = new ImageData(wide, rows), {data} = image;
    for (let i = from; i <= to; i++) for (let k = 0; k < heights[i]; k++) {
      const at = ((STACK - 1 - k + Math.ceil(base[i])) * wide + i - from) * 4;
      // A loose, bright crest over packed snow, with a fixed grain pattern.
      const grain = ((i * 73856093 ^ (k + 1) * 19349663) >>> 3) % 97 / 97;
      const deep = heights[i] - 1 - k;
      data[at] = red; data[at + 1] = green; data[at + 2] = blue;
      data[at + 3] = 255 * alpha * (deep ? Math.max(.6, 1 - deep * .035) * (.84 + .16 * grain) : .4 + .45 * grain);
    }
    surface.context.putImageData(image, from, 0);
  };
  /* Only the stretch that changed is moved and drawn. */
  const stir = (surface, from, to = from) => {
    surface.from = Math.max(0, Math.min(surface.from ?? from, from));
    surface.to = Math.min(surface.count - 1, Math.max(surface.to ?? to, to));
    restless.add(surface);
  };
  const shape = (surface, box) => {
    const {el, canvas} = surface;
    surface.width = box.width;
    const corner = getComputedStyle(el).borderTopLeftRadius;
    const radius = Math.min(corner.endsWith('%') ? box.width * parseFloat(corner) / 100 : parseFloat(corner) || 0, box.width / 2, box.height / 2);
    // Never reach the picture above; the phone header stays inside the screen.
    let room = el.matches('.hdr>.logo') ? 10 : Math.min(PEAK, 7 + box.width * .05);
    for (const other of near) {
      if (other === surface || other.floating) continue;
      const above = other.el.getBoundingClientRect();
      if (above.bottom <= box.top + 1 && above.right > box.left && above.left < box.right) room = Math.min(room, box.top - above.bottom - GRAIN);
    }
    const count = surface.count = Math.floor(box.width / GRAIN);
    surface.inset = (box.width - count * GRAIN) / 2;
    surface.base = new Float32Array(count);    // how far the edge curves down, in grains
    surface.limit = new Float32Array(count);   // 0 where nothing holds
    surface.heights = new Uint8Array(count);
    const a = Math.random() * 7, b = Math.random() * 7, c = Math.random() * 7;
    let deepest = 0;
    for (let i = 0; i < count; i++) {
      const x = surface.inset + (i + .5) * GRAIN;
      const past = Math.max(0, radius - x, x - (box.width - radius));
      if (past > radius * .6) continue;
      surface.base[i] = (radius - Math.sqrt(radius * radius - past * past)) / GRAIN;
      deepest = Math.max(deepest, surface.base[i]);
      const drift = .58 + .26 * Math.sin(x / 71 + a) + .16 * Math.sin(x / 29 + b) + .08 * Math.sin(x / 11 + c);
      // Thin towards both ends, so nothing keeps slipping off by itself.
      const end = Math.min(x, box.width - x) - radius * .4;
      surface.limit[i] = Math.max(.5, Math.min(room / GRAIN * Math.max(.18, drift), 1 + end * .5));
      // The page opens with a light dusting.
      surface.heights[i] = Math.min(STACK, Math.round(surface.limit[i] * .3 * (drift + Math.random() * .3)));
    }
    surface.rows = STACK + Math.ceil(deepest);
    canvas.width = count;
    canvas.height = surface.rows;
    surface.context = canvas.getContext('2d');
    canvas.style.width = count * GRAIN + 'px';
    canvas.style.height = surface.rows * GRAIN + 'px';
    stir(surface, 0, count - 1);
    for (let i = 0; i < 120 && slide(surface, true); i++);
    surface.from = surface.to = undefined;
    restless.delete(surface);
    redraw(surface);
  };
  /* One pass of sliding: a grain rolls where the slope is steeper than snow holds. */
  const slide = (surface, quiet) => {
    const {count, heights, base, limit} = surface;
    const start = Math.max(0, surface.from - 2), end = Math.min(count - 1, surface.to + 2);
    let moved = false;
    const back = Math.random() < .5;
    for (let n = start; n <= end; n++) {
      const i = back ? end + start - n : n;
      if (!heights[i]) continue;
      const level = heights[i] - base[i];
      const first = Math.random() < .5 ? 1 : -1;
      for (const side of [first, -first]) {
        const one = i + side, far = one + side * 2;
        if (!(limit[one] > 0)) {
          if (heights[i] < 2) continue;
          heights[i]--; moved = true; stir(surface, i);
          if (!quiet && Math.random() < .3) toss(surface, i, side * (20 + Math.random() * 40), 0);
          break;
        }
        const target = limit[far] > 0 && level - heights[far] + base[far] > 2.2 ? far : level - heights[one] + base[one] > 1.4 ? one : -1;
        if (target < 0 || heights[target] >= STACK) continue;
        heights[i]--; heights[target]++; moved = true;
        stir(surface, Math.min(i, target), Math.max(i, target));
        break;
      }
    }
    return moved;
  };
  const column = (surface, x) => Math.floor((x - surface.box.left - surface.inset) / GRAIN);
  const level = (surface, i) => surface.box.top + (surface.base[i] - surface.heights[i]) * GRAIN;
  const heap = (surface, i, grains, spread, natural) => {
    let left = grains;
    for (let n = 0; n < grains; n++) {
      const at = i + Math.round((Math.random() + Math.random() - 1) * spread);
      const most = natural ? Math.min(STACK, surface.limit[at]) : STACK;
      if (!(surface.limit[at] > 0) || surface.heights[at] >= most) continue;
      surface.heights[at]++; left--; stir(surface, at);
    }
    return left;
  };

  /* Snow in the air: swept or slipped off an edge */
  const toss = (surface, i, vx, vy, swept) => {
    if (loose.length >= DUST) return;
    const [red, green, blue, alpha] = surface.tone || tone(surface.canvas);
    loose.push({x:surface.box.left + surface.inset + (i + .5) * GRAIN, y:level(surface, i) - 1, vx, vy, skip:swept && surface,
      ink:`rgba(${red},${green},${blue},${alpha})`});
  };
  const relax = () => {
    for (const surface of restless) {
      const moving = [1, 2, 3, 4].map(() => slide(surface, !frame)).some(Boolean);
      redraw(surface, surface.from, surface.to);
      if (moving) continue;
      surface.from = surface.to = undefined;
      restless.delete(surface);
    }
  };
  /* A panel that leaves sheds its snow from random places, a little every frame. */
  const shed = now => {
    for (const [surface, until] of shaken) {
      const {heights, count, el} = surface;
      surface.box = el.getBoundingClientRect();
      const left = Math.max(1, Math.ceil((until - now) / 16));
      for (let i = 0; i < count; i++) {
        if (!heights[i] || Math.random() > 1.6 / left) continue;
        const grains = left > 1 ? Math.ceil(heights[i] * (.4 + Math.random() * .6)) : heights[i];
        if (Math.random() < .5) toss(surface, i, (Math.random() - .5) * 90, -30 + Math.random() * 60, true);
        heights[i] -= grains;
        stir(surface, i);
      }
      if (left === 1) shaken.delete(surface);
    }
  };
  const shake = el => {
    const surface = surfaces.get(el);
    if (!surface?.ready || !near.has(surface)) return;
    surface.bare = true;
    shaken.set(surface, performance.now() + SHAKE);
    wake();
  };
  const flow = now => {
    const time = Math.min(.034, Math.max(.001, (now - last) / 1000));
    last = now;
    shed(now);
    loose = loose.filter(grain => {
      const from = grain.y;
      grain.vy = Math.min(420, grain.vy + 760 * time);
      grain.vx *= 1 - 1.8 * time;
      grain.x += grain.vx * time;
      grain.y += grain.vy * time;
      if (grain.y > height || grain.x < 0 || grain.x > width) return false;
      if (grain.vy > 0) for (const surface of near) {
        if (!surface.ready || surface === grain.skip) continue;
        const i = column(surface, grain.x);
        if (!(surface.limit[i] > 0) || surface.heights[i] >= STACK) continue;
        const top = level(surface, i);
        if (from <= top && grain.y >= top) { surface.heights[i]++; stir(surface, i); return false; }
      }
      return true;
    });
    relax();
    air.hidden = !loose.length;
    if (loose.length) {
      air.context.clearRect(0, 0, width, height);
      for (const {x, y, ink} of loose) {
        air.context.fillStyle = ink;
        air.context.fillRect(x - 1, y - 1, 2, 2);
      }
    }
    frame = loose.length || restless.size || shaken.size ? requestAnimationFrame(flow) : 0;
  };
  const wake = () => {
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(flow);
  };

  /* Sweeping */
  const brush = (x, y, vx, radius) => {
    for (const surface of near) {
      if (!surface.ready) continue;
      const {box, base, heights, limit, count} = surface;
      if (x < box.left - radius || x > box.right + radius || y < box.top - STACK * GRAIN - radius || y > box.top + box.height / 2) continue;
      const side = Math.sign(vx) || (Math.random() < .5 ? -1 : 1);
      const front = column(surface, x + side * (radius + 4));
      const reach = Math.ceil(radius / GRAIN), middle = column(surface, x);
      let pushed = 0;
      for (let i = Math.max(0, middle - reach); i <= Math.min(count - 1, middle + reach); i++) {
        if (!heights[i]) continue;
        const across = (i - middle) * GRAIN;
        const low = y + Math.sqrt(Math.max(0, radius * radius - across * across));
        const ground = box.top + base[i] * GRAIN;
        if (y > ground + 7 || low < ground - heights[i] * GRAIN) continue;
        const rest = Math.max(0, Math.floor((ground - low) / GRAIN));
        while (heights[i] > rest) {
          if (Math.random() < .45) pushed++;
          else if (Math.random() < .3) toss(surface, i, vx * (.25 + Math.random() * .4) + (Math.random() - .5) * 70, -40 - Math.random() * (60 + Math.abs(vx) * .22), true);
          heights[i]--;
        }
        stir(surface, i);
      }
      if (!pushed) continue;
      const left = limit[front] > 0 ? heap(surface, front, pushed, 12) : pushed;
      const edge = Math.max(0, Math.min(count - 1, front));
      for (let n = 0; n < left; n += 3) toss(surface, edge, vx * .5 + side * Math.random() * 60, -20 - Math.random() * 50, true);
      wake();
    }
    if (restless.size) wake();
  };
  let trail = null;
  const sweep = (x, y, radius, now) => {
    const before = trail && now - trail.now < 120 ? trail : {x, y, now:now - 16};
    const vx = Math.max(-700, Math.min(700, (x - before.x) / Math.max(8, now - before.now) * 1000));
    const steps = Math.max(1, Math.ceil(Math.hypot(x - before.x, y - before.y) / radius));
    for (let n = 1; n <= steps; n++) brush(before.x + (x - before.x) * n / steps, before.y + (y - before.y) * n / steps, vx, radius);
    trail = {x, y, now};
  };
  const point = event => { if (event.pointerType !== 'touch') sweep(event.clientX, event.clientY, BROOM.mouse, event.timeStamp); };
  const touch = event => { const finger = event.touches[0]; if (finger) sweep(finger.clientX, finger.clientY, BROOM.touch, event.timeStamp); };
  const lift = () => { trail = null; };

  const place = (surface, box, origin) => {
    const {canvas, el, perch} = surface;
    if (perch) origin = perch.getBoundingClientRect();
    const inside = surface.floating && !perch;
    const left = (inside ? -el.clientLeft : box.left - origin.left) + surface.inset;
    const top = (inside ? -el.clientTop : box.top - origin.top) - STACK * GRAIN;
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
    surface.tone = null;
    redraw(surface);
  };
  const usable = (surface, box) => {
    if (box.width < 48 || !box.height) return false;
    // A panel that has faded out in place holds no snow.
    if (surface.floating && getComputedStyle(surface.el).visibility === 'hidden') return false;
    // The header is a panel on desktop and its logo is one on phones, each only while its background shows.
    if (surface.el.matches('.hdr>.logo')) {
      const panel = getComputedStyle(surface.el, '::before');
      return panel.content !== 'none' && panel.display !== 'none' && +panel.opacity > 0; // the home page switches the panel off
    }
    return !surface.el.matches('.hdr') || !clear(surface.el);
  };
  const measure = () => {
    const origin = layer.getBoundingClientRect();
    for (const surface of near) {
      const box = surface.box = surface.el.getBoundingClientRect();
      surface.ready = usable(surface, box);
      surface.canvas.hidden = !surface.ready;
      // A shaken panel comes back with a fresh dusting, laid while it is out of sight.
      if (surface.bare && !shaken.has(surface) && (!surface.ready || box.bottom <= 0 || box.top >= height)) surface.bare = surface.width = 0;
      if (!surface.ready) continue;
      if (Math.abs((surface.width || 0) - box.width) > 1) shape(surface, box);
      place(surface, box, origin);
    }
  };
  const settle = (flake, from) => {
    for (const surface of near) {
      if (!surface.ready) continue;
      const i = column(surface, flake.x);
      const most = surface.limit[i];
      if (!(most > 0)) continue;
      const top = level(surface, i);
      // The fuller a drift, the more flakes pass behind it, so it keeps its shape.
      if (from >= top || flake.y < top || Math.random() > CATCH * (1.15 - surface.heights[i] / most)) continue;
      heap(surface, i, flake.size > 1 ? 40 : 16, 14, true);
      return true;
    }
    return false;
  };

  const collect = () => {
    for (const [el, surface] of surfaces) if (!el.isConnected) {
      surface.canvas.remove(); surface.perch?.remove(); shaken.delete(surface); observer.unobserve(el); near.delete(surface); restless.delete(surface); surfaces.delete(el);
    }
    for (const el of document.querySelectorAll(FLOATING + ',' + RESTING)) {
      if (surfaces.has(el)) continue;
      const surface = {el, floating:el.matches(FLOATING), canvas:make('canvas', 'snow-cap')};
      // The phone ticket bar shares one panel with the menu button.
      if (el.matches('.menu-btn') && document.querySelector('.sticky-buy')) continue;
      surface.canvas.hidden = true;
      // On phones the submenu scrolls sideways and would clip its snow: a perch that sticks with it carries the drift.
      if (el.matches('.subnav')) el.before(surface.perch = make('div', 'snow-perch'));
      (surface.perch || (surface.floating ? el : layer)).append(surface.canvas);
      surfaces.set(el, surface);
      observer.observe(el);
    }
  };
  // Sleep between frames, then draw in step with the screen: even on 60 and 120 Hz.
  const next = () => { nap = setTimeout(() => { fall = requestAnimationFrame(step); }, FRAME - 8); };
  const step = now => {
    if (now - shown < FRAME - 4) { fall = requestAnimationFrame(step); return; }
    next();
    const time = Math.min(.1, (now - shown) / 1000);
    shown = now;
    if (ticks % 30 === 0) collect();
    // Scrolling places the drifts by itself; this follows menus and hovers.
    if (ticks++ % 2 === 0) {
      measure();
      // Fresh snow settles calmly; only swept snow needs every frame.
      if (!frame) relax();
    }
    for (const flake of flakes) {
      const from = flake.y;
      flake.y += flake.speed * time;
      flake.phase += flake.turn * time;
      flake.x = flake.lane + Math.sin(flake.phase) * flake.sway;
      if (flake.y > height + 4 || settle(flake, from)) spawn(flake, -4);
    }
    paintSky();
  };
  const recolour = () => {
    sky.context.fillStyle = getComputedStyle(sky).color;
    for (const band of bands) if (band.context) band.context.fillStyle = getComputedStyle(band.canvas).color;
    for (const surface of surfaces.values()) if (surface.heights) { surface.tone = null; redraw(surface); }
    follow();
  };
  const resize = () => {
    width = document.documentElement.clientWidth;
    height = innerHeight;
    ratio = Math.min(devicePixelRatio || 1, 2);
    sky.context = prepare(sky, width, height);
    air.context = prepare(air, width, height);
    for (const band of bands) band.context = null;
    const amount = Math.min(260, Math.round(width * height / 5000));
    flakes = flakes.slice(0, amount);
    while (flakes.length < amount) flakes.push(spawn({}, Math.random() * height));
    carry();
    paintSky();
  };

  const stop = () => {
    clearTimeout(nap);
    cancelAnimationFrame(fall);
    cancelAnimationFrame(frame);
    removeEventListener('pointermove', point);
    removeEventListener('touchmove', touch);
    removeEventListener('touchend', lift);
    observer?.disconnect();
    themes?.disconnect();
    panels?.disconnect();
    removeEventListener('resize', resize);
    removeEventListener('scroll', scroll, true);
    system.removeEventListener('change', recolour);
    document.querySelectorAll('.snow-sky,.snow-air,.snow-cap,.snow-caps,.snow-band,.snow-perch').forEach(el => el.remove());
  };
  const follow = () => { measure(); paintSky(); };
  const scroll = () => { carry(); follow(); };
  const system = matchMedia('(prefers-color-scheme: dark)');
  const phone = matchMedia('(max-width:1100px)');
  const start = () => {
    if (reduced.matches) return;
    sky = make('canvas', 'snow-sky');
    layer = make('div', 'snow-caps');
    air = make('canvas', 'snow-air');
    air.hidden = true;
    document.body.append(sky, air);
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
        if (!surface) continue;
        near[isIntersecting ? 'add' : 'delete'](surface);
        // Off the screen a drift is no longer placed: folding a phone would leave it lying across the text.
        if (!isIntersecting) surface.canvas.hidden = true;
      }
    }, {rootMargin:'120px'});
    themes = new MutationObserver(recolour);
    themes.observe(document.documentElement, {attributes:true, attributeFilter:['data-theme']});
    const header = document.querySelector('.hdr'), logo = header?.querySelector(':scope>.logo'), subnav = document.querySelector('.subnav');
    const panel = () => ({away:header.classList.contains('is-hidden'), pill:header.classList.contains('is-scrolled')});
    if (header) {
      let was = panel();
      panels = new MutationObserver(() => {
        const is = panel(), before = was;
        was = is;
        if (!phone.matches) return;
        if (before.pill && !before.away && (is.away || !is.pill)) shake(logo);
        if (before.away && !is.away) shake(subnav);
      });
      panels.observe(header, {attributes:true, attributeFilter:['class']});
    }
    system.addEventListener('change', recolour);
    addEventListener('resize', resize);
    addEventListener('pointermove', point, {passive:true});
    addEventListener('touchmove', touch, {passive:true});
    addEventListener('touchend', lift, {passive:true});
    addEventListener('scroll', scroll, {capture:true, passive:true});
    reduced.addEventListener('change', () => { if (reduced.matches) stop(); });
    resize();
    next();
  };
  if (document.readyState === 'complete') start(); else addEventListener('load', start, {once:true});
})();
