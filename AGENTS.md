# word&music site — working rules

Canonical rules for every agent (Codex, Claude, anyone) working on
wordandmusic.art. `CLAUDE.md` only imports this file — edit rules here.

## Read first

1. `AGENTS.md` — this file: process and content rules.
2. `docs/design-system.md` — tokens, type, hovers, components, portrait
   standard. A new page or block is built only from what is described there.
3. `docs/lessons-learned.md` — what the owner has had to repeat, and why.
   A correction requested twice → add a row there and a rule here.
4. `README.md` — images, structured data, fonts, concert photos.

## Process

- Do only what was asked. Anything not requested (removing metadata,
  renaming, re-encoding, dropping content, re-composing, extra processing)
  needs the owner's OK first. «Заміна» means replace the files with the same
  names — nothing is rearranged or redrawn.
- When a request is ambiguous, ask before expensive work (downloads,
  conversions). Ask only about facts that are missing; do not ask what the
  site, these docs or the conversation already answer; no rhetorical
  questions.
- Any visual change: screenshots before/after at 390 px and 1440 px, light
  and dark theme, before publishing. Coordinates and HTTP 200 are not proof.
- Publish right away: after a change is verified, push, open a PR,
  squash-merge into `main` (GitHub Pages deploys from `main`), wait for the
  deploy and check the live page.
- Production only: wordandmusic.art. There is no staging site.
- Pages come in pairs: every change to a UA page (`/*.html`) goes into its
  EN twin (`/en/*.html`) too (`check_style.py` fails on a missing twin).
- Nothing is invented (same rule as rusanivsky.com): titles, names, roles,
  dates, venues, durations and descriptions come from a real source
  (YouTube, posters, the organisers). Unknown → leave it out, or a neutral
  grey placeholder for a missing photo.

## Gates (all run in CI, `.github/workflows/deploy-pages.yml`)

```
python3 tools/images.py --check          # after any photo change run without --check first
python3 tools/fonts.py --check           # new glyphs → python3 tools/fonts.py
python3 tools/check_seo.py && python3 tools/sitemap.py --check
python3 tools/structured_data.py --check
python3 tools/sync_programme_portraits.py --check
python3 tools/build_team.py --check      # team pages; after editing team.json/artists.json run without --check
python3 tools/tickets.py --check         # after adding/archiving a concert run without --check
python3 tools/check_style.py             # tokens, inline styles, asset versions, UA/EN pairs
python3 -m http.server 4175 &            # then each tools/test_*.cjs with
SITE_URL=http://127.0.0.1:4175 node tools/test_<name>.cjs
```

Python unit tests: `python3 tools/test_<name>.py` (announced concert:
`python3 -m tools.test_announced_concert`). Never weaken a test to make a
change pass; if a test encodes an old owner decision, ask.

## Code and styles

- Only design-system tokens: no new hex colours, shadows or durations in
  components; hovers use `--hover`/`--zoom`/`--ease`.
- No new hand-written `style="…"` (ratchet in `check_style.py`); add a class
  instead. Generated crops (`tools/build_artists.py`) are exempt.
- After editing `assets/site.css` (or `header.js`, `lang.js`), bump its
  `?v=N` on every page — all pages must carry the same version.
- All URLs are English: page names, anchors, asset folders and file names
  (no transliterated Ukrainian in paths).

## Header, tickets, language

- Header «Квитки»/«Tickets» and all Eventmate links are not edited by hand:
  `python3 tools/tickets.py` points the header «Квитки»/«Tickets» to the
  canonical current concert page in each language. While that page has no
  Eventmate sale link yet, the button opens the word&music Eventmate profile
  (`eventmate.app/users/share/wordmusic`, owner decision 14.12.2026). Concert purchase actions
  retain their event-specific URLs.
  UA pages link Eventmate with `?locale=uk`, EN pages with `?locale=en`.
- The current concert goes to the archive by itself one hour after its start
  (owner, 27.12.2026): `assets/concert-rollover.js` hides every ticket button
  and the next-concert card, and moves the concert into the archive list.
  `tools/tickets.py` takes the start from `concert.html` (`startDate`); for
  another moment put `<meta name="ticket-sales-end" content="…+02:00">` in
  `concert.html`, then run the tool. Remove that line for the next concert
  (the tool fails if it is left).
  The past-tense description is written in advance: `<template id="past-about">`
  before `</body>` on the concert page and `concert.html`, UA and EN; it replaces
  `#about` at that moment. Photos and video come with the static archiving.
  Browser tests run with `node -r ./tools/freeze_clock.cjs` (concert still on
  sale), except `test_concert_rollover.cjs`.
- Mobile sticky ticket bar (`.sticky-buy`) & desktop `.subnav .r`: every
  upcoming concert page with active ticket sales (`eventmate.app/events/...`
  offer) MUST include both `.subnav .r` (desktop sticky subnav CTA) and
  `.sticky-buy` (mobile fixed bottom bar, shown once scrolled past
  `.c-hero .c-cta`) linking to that specific concert's Eventmate URL
  (`?locale=uk` / `?locale=en`). Archived concerts and announced concerts
  without a ticket link yet must NOT have `.sticky-buy` or `.subnav .r`.
- Header on desktop home stays pinned; elsewhere and on mobile it hides on
  scroll down and returns on scroll up. Home on desktop scrolls by screens.
- Language on arrival (`assets/lang.js`, in the head of every page): at a
  UA (default) address, visitors in Ukraine (time zone) get UA; abroad, UA
  if the device language is Ukrainian, otherwise EN. An /en/ address stays
  EN unless UA was chosen before. A UA/EN choice is remembered. Crawlers
  get the requested language.

## Concerts

- Time is a range wherever it is known: `18:00–19:30` (home, concert list,
  programme, subnav). Price as a range: `250–400 ₴`.
- Facts block: first row Дата · Час · Ціна (three columns, date the same
  size as time), then Локація · Адреса. The venue label is «Локація» /
  «Location».
- Past concerts have their own page `/concerts/<english-slug>.html` (+ EN)
  on the `concert.html` layout. Show only blocks that have content; an
  empty block (e.g. programme) is not shown.
- Concert-page subtitle `<p class="sub tem">...</p>` sits directly under `<h1>`
  inside `.c-hero .main` whenever the concert has a short theme/tagline (never
  moved down into `#about`).
- Archived concert pages that have `#about` put the archival sentence
  «Концерт … відбувся <дата> в <місце>» as the **first paragraph of `#about`**
  (never squeezed between `<dl class="facts">` and `.c-cta` inside `.c-hero`),
  and every paragraph of `#about` and the concert copy is written in **past tense**
  (no future/present promo phrasing like «представляє», «подарують», «не зволікайте!»,
  «на вас чекають», «зустрінеться», «перестане»). Older 2023–2024 pages without
  `#about` keep their past-tense summary in `.c-hero`. Nothing beside the video.
  The Відео page keeps the full description.
- Programme lists (`.prog`): every work title is bold (`<b>…</b>` first in
  `.what` / `.work`); performers, lyricists and arrangers stay regular, on
  every concert page, UA and EN. For contrast titles are `--ink`,
  performers and credits `--ink2` like the concert description (`.text`), at
  every width (owner, 23.12.2026; design-system §5).
- Performers: see design-system §5 (main performers 4:5 tiles, students
  circles, host after students). Under a name only the role from
  `assets/artists.json`, identical on every page (artists, programmes,
  video performer lists), formatted like the 15 October page:
  «Мецо-сопрано · Солістка Національної опери України, народна артистка
  України», «Концертмейстер». Every caption starts with a capital, in UA and EN. Never «партія …», «лауреат…», «співавторка».
  `tools/test_artist_roles.py` fails on any drift.
- Composer names in full on the site (Вольфганг Амадей Моцарт).

## Posters and images

- Posters only from the concert's latest export folder (`03_Експорт`) on
  Google Drive; after each new export replace them on the site under the
  same names. Never from screenshots, caches or older folders.
- Posters are never cropped: hero shows the full poster at 69 % of the
  column width, top-right (`assets/img/<slug>-poster.jpg`, ≤2400 px). The
  upcoming concert (`concert.html`) shows it at full column width, 80 % on
  screens ≥1800 px. Without a poster the hero uses the video preview. No
  captions under posters.
- Images: follow "Images" in README.md. Originals come from Google Drive,
  byte-for-byte; keep all metadata except GPS; keep original Drive file
  names; skip byte-identical duplicates. Run `python3 tools/images.py`, then
  `--check`.
- Portraits: data in `assets/artists.json` (`circle` finished circle,
  `tile` finished 4:5 tile). Follow design-system §6: 2–7 % air above the
  head, eyes at 35–38 % of the circle, one scale across the row, the one
  light grey-blue background in both themes. Performer tiles use the same
  background with eyes at 30 % of the height (`tile`); posters and full
  photographs keep their own background. Make the circle from a cut-out with
  `python3 tools/circle_portrait.py <id> <cutout.png>` and the tile with
  `python3 tools/tile_portrait.py <id> <cutout.png>` (never by eye), judge it on the
  contact sheet next to all others
  (`SITE_URL=… node tools/portrait_sheet.cjs sheet.png --highlight <id>`);
  `tools/test_portrait_crops.py` (CI) fails on a crop outside the photo or a
  face that is off-centre, too small or too large. Fix the crop, never the
  bands. A detector PASS is only a safety gate: inspect the visible circle
  for excess background and optical head placement, especially with a tilt or profile.
  A rejected crop must be compared before/after at the same size; do not
  report it fixed solely from measurements. When the owner rejects framing,
  review the entire circle sheet for the same defect before closing the task.
  Reviewers must judge the same-size visual comparison against §6; a crop
  inside the detector bands can still fail visually. When Ponomarenko is the
  reference, compare the entire head and visible shoulders/clothing, not only
  detector face width; do not assume that every rejected crop needs enlarging.
- Logos (word&music, venues, Eventmate) only in original colours or in the
  system monochrome (`.venue-logo--mono`), never recoloured, no plates.
- Photo previews (5 frames on Фото and concert pages): bright colour shots
  of performances and the hall, no black-and-white; heads never cut — shift
  `object-position`.
- «Усі фото · N» opens `/photo/<slug>.html` (+ EN) with every photo; a
  click opens the lightbox. Exception: Різдвяний Калейдоскоп has no gallery
  page; its «Усі фото · 4» is plain text.

## Text and metadata

- Descriptive text: `--copy-size` 18px / 1.5, `--ink2` (`.text`,
  `.people-note`); annotations beside recordings `.small` 14px.
- Video descriptions on the Відео page use one template, filled only with
  facts from that video's YouTube description: «Запис концерту «Назва»,
  дата, місце (Київ).» + optional paragraph about the programme or
  dedication; then, skipping what does not apply: Виконавці (Імʼя — роль),
  Концертмейстер, Художнє слово / Ведучі, Автори проєкту,
  Відеовиробництво, Подяки. No links, handles, hashtags, © lines or
  timecodes. EN pages keep the Ukrainian text (`lang="uk"`).
- Every «Повний запис» / «Відео» link to a full recording carries its
  duration (e.g. «Відео 54:36»).
- Page titles: past concert «<Назва> — концерт word&music у Києві, <рік>»
  (EN «<Name> — word&music concert in Kyiv, <year>»), gallery «<Назва> —
  фото з концерту word&music, <рік>». og:title equals the title. Concert
  photo alt: «<Назва> — фото N · ДД.ММ.РРРР, <локація>, Київ».
- Photos by Kyrylo Rusanivsky (EXIF Artist) carry the rusanivsky.com
  credit: Description «Photo by Kyrylo Rusanivsky», Copyright «(c) Kyrylo
  Rusanivsky - rusanivsky.com», XMP Rights «© Kyrylo Rusanivsky ·
  rusanivsky.com», Credit, CreatorWorkURL/WebStatement
  https://rusanivsky.com. Write with `exiftool -P` (no re-encode). Posters,
  banners and the concert og image: «Poster design by Kyrylo Rusanivsky»;
  og-image.jpg «Design by Kyrylo Rusanivsky»; video stills (yt-*, *-16x9)
  «Video by Kyrylo Rusanivsky»; other fields as above.
