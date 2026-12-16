Word&music motion brief, 2026-09-30
Scope: restrained transitions between pages and soft, fast photo loading on desktop/mobile, UA/EN. Preserve layout, crops, assets and text.
Contract: use standard browser navigation with native cross-document opacity transitions (max 240ms), stable header; arrival fallback where unsupported. One shared reveal controller, visible decoded images only, ordered batches with <=80ms stagger; only near-viewport images promoted from lazy. No movement/scaling of photos. No scroll hijacking or click delay.
Acceptance: delayed images stay reserved/hidden until ready then fade; broken images fail open; JS blocked/disabled and reduced motion leave content readable; preference changes cancel animations; restored pages and hash/language links work. Desktop/mobile representative routes, console errors, screenshot inspection and deployment verification required.
Decision: image decode and viewport intersection must both be ready; image placeholders keep existing dimensions. Never await an entire gallery. Existing artwork remains byte-identical.
Review: independent critic required explicit exclusion of logos/lightbox, error/timeout fail-open, ready-batch ordering instead of waiting for previous photos, and native/fallback ownership. Applied those boundaries.
Implementation: early head opt-in with a 3s script watchdog; each near-viewport photograph has a 5s readiness deadline. CSS never hides images without that opt-in. Decode failure/error exits pending immediately. Timers stop when decoded. Reduced-motion preference changes and BFCache restoration cancel pending animations. Photos animate opacity only, max 280ms + 80ms delay. Section lifts affect below-fold text only, excluding image ancestors. Native page fade lasts 180/240ms; unsupported browsers have a short arrival fade.
Validation: acceptance tests initially failed on undecoded-photo visibility before implementation (RED). Browser test runs cover 390px and 1440px and are part of deployment CI.
Final review: actual pagereveal.viewTransition determines ownership, rather than CSS feature detection. Chromium and WebKit passed 390px/1440px photo, error, decode rejection, history, native/fallback, reduced-motion, no-JS and script-failure tests. WebKit keeps finished browser transition objects; tests count active animations. Visual inspection confirmed stable header and unchanged desktop/mobile geometry. SEO (45 pages), structured data, images, fonts, landing/concert dates, existing theme/mobile-navigation checks passed.
Follow-up: capture pagereveal in the head to handle events arriving before deferred initialization; guard fallback arrival against duplicates. CI first release failed its direct-entry event wait; acceptance now covers delayed controller activation and releases the image gate before awaiting arrival.
Floating panels: header, concert subnav and ticket bar share the ticket bar's 90% background, 20px backdrop blur, border and shadow. Header glass lives directly on the panel instead of a nested pseudo-element. Ticket text inset is24px (20px at <=360px). Independent review and Chromium/WebKit in both themes at320/390/740/1440px verified matching styles, no overflow, no text/button overlap; screenshots inspected.

Desktop home scenes — 3 October 2026: the owner asked for slide-by-slide
scrolling on the desktop home page. This supersedes "no scroll hijacking"
for the home page only, using native CSS scroll snap (no wheel or key
interception): `scroll-snap-type: y mandatory` on the root and
`scroll-snap-stop: always` on each `.home-scene`, for viewports ≥901px wide
and ≥600px tall with a fine pointer. Mobile, touch and all other pages keep
free scrolling. The taller archive scene can still be scrolled through
before the next snap. `tools/test_home_snap.cjs` (CI) checks UA/EN desktop
PageDown/anchor landing and free scrolling on mobile and the artists page.

Desktop home header — 3 October 2026: on the UA/EN home page at desktop
widths (>1100px) the header no longer steps aside while scrolling (owner
request). Other pages and the mobile/tablet header keep the direction-aware
behaviour. `tools/test_desktop_header.cjs` (CI) covers both.

Mobile home scenes & bottom floating menu — 15 December 2026: on portrait mobile
home viewports (`<=900px` wide and `>=500px` tall), `body.home > main` is a
dedicated `100dvh` native vertical scroll-snap container (`scroll-snap-type: y mandatory`,
`scroll-snap-stop: always`) splitting `.hero > .main` and `.hero > aside` cleanly into
two `100dvh` slides (7 slides total) so Chrome/Safari URL-bar resizing never breaks slide
snap or causes peeking, with viewport-adaptive typography/spacing and full-bleed
borderless content flowing behind the floating chrome. On mobile/tablet (`<=1100px`), `.hdr > .logo` sits centered near the top (`12px` top space):
on `body.home` it floats bare without a pill and automatically flips between
`logo-black.svg` and `logo-white.svg` (`.hdr.is-inverted`) over `.home .about` in both
light and dark themes, while inner pages show a wide, larger `52px` floating glass pill (`16px` side inset on phones, `32px` on tablets);
`.menu-btn` is a fixed bottom-centered contrast pill (`Меню`/`Закрити`, EN `Menu`/`Close`,
`--btn` fill / `--btn-ink` text, inverting over `.about` when closed)
with adaptive bottom-sheet drawer `#nav`. Slide top padding and `--menu-room` guarantee zero
overlap between either top/bottom control and page content or footer. `tools/test_home_snap.cjs`,
`tools/test_desktop_header.cjs`, and `tools/test_mobile_header.cjs` verify all three breakpoints
(`375×667`, `390×844`, `412×915`) and desktop.

## Stable loading — 7 October 2026

Owner correction: remove duplicate animations and jitter, especially during load.
This supersedes the arrival fallback, photo fade/stagger and section lift above.

Acceptance contract:
- Native cross-document opacity transition is the sole page entrance effect;
  direct entry and unsupported browsers show content immediately.
- No JS opacity/translate animation on main, photos or section headings.
- Complete cached images stay visible through delayed controller activation;
  only genuinely pending photos are hidden until decode. Releasing readiness
  changes visibility, never opacity, so hover CSS cannot add a second fade.
- Keep reserved geometry, lazy loading outside the near viewport, immediate
  error/decode-rejection fail-open and a five-second near-viewport deadline.
- Reduced motion, BFCache restoration, initialization failure and blocked JS
  leave content visible. Ready images open immediately, including offscreen.
- Preserve header/menu behaviour, home scroll snap, hover effects, UA/EN
  content, photograph pixels/crops and design geometry.

Decision: remove the global head hiding class/watchdog and animation ownership
from the readiness controller; use a per-image pending visibility attribute.
No framework, API/data contract or Docker integration is applicable. Independent
contract review approved this with cached/error, cleanup and offscreen-release
requirements; independent acceptance tests must fail before implementation.

Verification: independently authored regressions reproduced hidden decoded
first paint and duplicate MAIN/IMG animations before implementation (RED).
After implementation Chromium and WebKit passed 390/1440px checks for pending
network and held decode, cached first paint/controller delay, no WAAPI or CSS
opacity readiness reveal, stable heading/photo geometry, native navigation,
history/BFCache and error/decode/timeout/reduced-motion/no-JS/script failure.
A before/after audit of home, artists, photos and current concert in both themes
at both widths recorded zero JS content reveal animations after the change.
Independent final code/visual review confirmed all 49 HTML changes are limited
to bootstrap removal and shared asset versions; settled geometry is unchanged.

## First-visit home splash — 16 December 2026

Owner request: add a title-card splash screen on the home page (`/`, `/en/`) matching `rusanivsky.com` — once per browsing session (`sessionStorage: wm-seen`), skipped on `prefers-reduced-motion: reduce`, crawlers, internal navigation, or after entering via an inner page (while preserving first-visit playback across `lang.js` `/` → `/en/` arrival redirects) — with 3 small distinct engraved SVG musical notes smoothly emerging one by one from beneath a masked horizon under the centered `word&music` logo, followed by a seamless FLIP flight (`920ms cubic-bezier(.16,1,.3,1)`) landing the logo directly onto `.hdr > .logo` (top-left pill on desktop, top-center bare logo on mobile/tablet) as the `--paper` curtain dissolves. Verified by `tools/test_splash.cjs` in CI across 390px and 1440px in light and dark themes.
