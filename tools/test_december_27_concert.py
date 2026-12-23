"""Independent acceptance for the owner-announced 27 December concert.

«Новорічна Фантазія» / "New Year Fantasy", 27.12.2026, 16:00 (start only, no
end time), Tauvers Gallery International, Kyiv, 6 Olhynska St, price 300 ₴
(owner, 15.12.2026). Poster (4:5 night + light) and 16:9 (night + light) banner
artwork are supplied. Eventmate sale opened 16.12.2026. The organisers supplied the
14-item programme on 22.12.2026 and the owner asked to publish it (23.12.2026).
All six performers in one featured group (owner, 15.12.2026): the five
musicians, then Геннадій Таранюк (spoken word). While no sale is open, the
header «Квитки»/«Tickets» opens the word&music Eventmate profile (owner, 14.12.2026).

Run: python3 -m tools.test_december_27_concert
"""
import re
import unittest
from urllib.parse import urlsplit

if __package__:
    from .test_event_end_date import events
    from .test_landing_artists import Document, ROOT, ORIGIN, links, TICKETS_PROFILE
    from .test_october_rollover import facts, section, normalized
else:
    import sys
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from test_event_end_date import events
    from test_landing_artists import Document, ROOT, ORIGIN, links, TICKETS_PROFILE
    from test_october_rollover import facts, section, normalized

SLUG = 'concerts/new-year-fantasy-27122026.html'
ARCHIVED = 'concerts/towards-the-stars-29112026.html'
START = '2026-12-27T16:00:00+02:00'
LANGS = (('', 'uk'), ('en/', 'en'))

TITLE = {'uk': 'Новорічна Фантазія', 'en': 'New Year Fantasy'}
SUBTITLE = {'uk': 'Чарівна мозаїка музичних історій', 'en': 'A magical mosaic of musical stories'}
STATUS = {'uk': 'Продаж триває', 'en': 'On sale'}
TICKET = 'https://eventmate.app/events/share/koncert-klasicnoi-muziki-novoricna-fantazia'
BUY_LABEL = {'uk': 'Купити квиток', 'en': 'Buy ticket'}
HOME_BUY_LABEL = {'uk': 'Купити квиток', 'en': 'Buy a ticket'}
VENUE = 'Tauvers Gallery International'
STREET = {'uk': 'Ольгинська, 6', 'en': '6 Olhynska St'}
PERFORMERS = {
    'uk': [('Лідія Глінська', 'Сопрано'), ('Марія Попович', 'Мецо-сопрано'), ('Юй Хаонань', 'Тенор'),
           ('Каріна Мікаелян', 'Фортепіано'), ('Олена Молчанова', 'Флейта')],
    'en': [('Lidiia Hlinska', 'Soprano'), ('Mariia Popovych', 'Mezzo-soprano'), ('Yu Haonan', 'Tenor'),
           ('Karina Mikaelian', 'Piano'), ('Olena Molchanova', 'Flute')],
}
PERFORMERS['uk'].append(('Геннадій Таранюк', 'Художнє слово'))
PERFORMERS['en'].append(('Hennadii Taraniuk', 'Spoken word'))
WITHOUT_PHOTO = set()
PRICE = '300 ₴'  # owner, 15.12.2026; no ticket link yet, so no structured offer
HOME_LINE = {
    'uk': 'Неділя, 16:00 · Tauvers Gallery International, вул. Ольгинська, 6 · 300 ₴',
    'en': 'Sunday, 16:00 · Tauvers Gallery International, 6 Olhynska St · 300 ₴',
}
PROGRAMME_LABEL = {'uk': 'Програма', 'en': 'Programme'}
K, L, M, H, O = 0, 1, 2, 3, 4
NAMES = {
    'uk': ('Каріна Мікаелян', 'Лідія Глінська', 'Марія Попович', 'Юй Хаонань', 'Олена Молчанова'),
    'en': ('Karina Mikaelian', 'Lidiia Hlinska', 'Mariia Popovych', 'Yu Haonan', 'Olena Molchanova'),
}
# composer, a fragment of the work, performers — in the supplied order
PROGRAMME = {
    'uk': [
        ('Йоганн Себастьян Бах', '«Фантазія» до мінор', (K,)),
        ('Джузеппе Верді', 'Caro nome che il mio cor', (L, K)),
        ('Йоганн Себастьян Бах', '«Сициліана»', (K, O)),
        ('Джоаккіно Россіні', 'Cruda sorte! Amor tiranno!', (M, K)),
        ('Джузеппе Верді', 'De’ miei bollenti spiriti', (H, K)),
        ('Шарль Гуно', 'Je veux vivre', (L, K)),
        ('Костянтин Данькевич', '«Назар Стодоля»', (H, K)),
        ('Каміль Сен-Санс', 'Mon cœur s’ouvre à ta voix', (M, K)),
        ('Антоніо Вівальді', '«Largo», «Allegro», «Andante», «Allegro»', (K, O)),
        ('Гаетано Доніцетті', 'O luce di quest’anima', (L, K)),
        ('Пабло Соросабаль', 'із сарсуели «Господиня портової таверни»', (H, K)),
        ('Жорж Бізе', 'L’amour est un oiseau rebelle', (M, K)),
        ('Карл Філіпп Емануель Бах', '«Рондо»', (K, O)),
        ('Джоаккіно Россіні', 'Duetto buffo di due gatti', (L, M, K)),
    ],
    'en': [
        ('Johann Sebastian Bach', 'Fantasia in C minor', (K,)),
        ('Giuseppe Verdi', 'Caro nome che il mio cor', (L, K)),
        ('Johann Sebastian Bach', 'Siciliana', (K, O)),
        ('Gioachino Rossini', 'Cruda sorte! Amor tiranno!', (M, K)),
        ('Giuseppe Verdi', 'De’ miei bollenti spiriti', (H, K)),
        ('Charles Gounod', 'Je veux vivre', (L, K)),
        ('Kostiantyn Dankevych', '“Nazar Stodolia”', (H, K)),
        ('Camille Saint-Saëns', 'Mon cœur s’ouvre à ta voix', (M, K)),
        ('Antonio Vivaldi', '“Largo”, “Allegro”, “Andante”, “Allegro”', (K, O)),
        ('Gaetano Donizetti', 'O luce di quest’anima', (L, K)),
        ('Pablo Sorozábal', 'from the zarzuela “La tabernera del puerto”', (H, K)),
        ('Georges Bizet', 'L’amour est un oiseau rebelle', (M, K)),
        ('Carl Philipp Emanuel Bach', 'Rondo', (K, O)),
        ('Gioachino Rossini', 'Duetto buffo di due gatti', (L, M, K)),
    ],
}
PERFORMERS_LABEL = {'uk': 'Виконавці', 'en': 'Performers'}
LISTING_TIME = {'uk': 'Нд · 16:00 · 300 ₴', 'en': 'Sun · 16:00 · 300 ₴'}
POSTER_NIGHT = '/assets/img/new-year-fantasy-27122026-poster-night.jpg'
POSTER_LIGHT = '/assets/img/new-year-fantasy-27122026-poster-light.jpg'
BANNER_NIGHT = '/assets/img/new-year-fantasy-27122026-banner-night.jpg'
BANNER_LIGHT = '/assets/img/new-year-fantasy-27122026-banner-light.jpg'
POSTER_OG_RE = re.compile(
    r'^https://wordandmusic\.art/assets/img/new-year-fantasy-27122026-poster-night\.jpg(?:\?v=[\w.-]+)?$'
)


def classes(node):
    return node.attrs.get('class', '').split()


def eventmate(node):
    return [href for href in links(node) if urlsplit(href).hostname == 'eventmate.app']


class December27Acceptance(unittest.TestCase):
    def pages(self, prefix):
        return {name: Document(ROOT / prefix / name).root for name in (SLUG, 'concert.html')}

    def test_detail_and_alias_show_confirmed_facts_and_start_only_time(self):
        for prefix, lang in LANGS:
            for name, doc in self.pages(prefix).items():
                with self.subTest(page=prefix + name):
                    self.assertEqual(next(doc.find('html')).attrs.get('lang'), lang)
                    self.assertEqual([normalized(n) for n in doc.find('h1')], [TITLE[lang]])
                    hero = next(doc.find('section', 'c-hero'))
                    subs = [normalized(p) for p in hero.find('p', 'sub')]
                    self.assertEqual(subs, [SUBTITLE[lang]])
                    about_ps = [normalized(p) for p in section(doc, 'about').find('p')]
                    self.assertFalse(about_ps[0].startswith(SUBTITLE[lang]), 'Subtitle stays in hero under h1')
                    lead = {
                        'uk': 'Новорічний концерт класичної музики в межах міжнародного проєкту word&music.',
                        'en': 'A New Year classical music concert as part of the international word&music project.',
                    }
                    self.assertEqual(about_ps[0], lead[lang])
                    pairs = facts(doc)
                    labels = ('Дата', 'Час', 'Ціна') if lang == 'uk' else ('Date', 'Time', 'Price')
                    self.assertEqual(pairs[:3], [(labels[0], '27.12.2026'), (labels[1], '16:00'), (labels[2], PRICE)])
                    found = [label for label, _ in pairs]
                    for forbidden in ('Початок', 'Завершення', 'Start', 'End'):
                        self.assertNotIn(forbidden, found, 'No separate endpoints were supplied')
                    block = next(hero.find('dl', 'facts'))
                    self.assertIn('facts-ticketed', classes(block), 'Date · Time · Price summary row')
                    self.assertEqual([normalized(n) for n in block.find(cls='price-range')], [PRICE])
                    hero_text = normalized(hero)
                    self.assertIn(VENUE, hero_text)
                    self.assertIn(STREET[lang], hero_text)
                    self.assertNotRegex(hero_text, r'16:00\s*[–—-]\s*\d{2}:\d{2}', 'No invented end time')

    def test_status_poster_artwork_and_sale_actions(self):
        for prefix, lang in LANGS:
            expected_ticket = f'{TICKET}?locale={lang}'
            for name, doc in self.pages(prefix).items():
                with self.subTest(page=prefix + name):
                    crumbs = next(doc.find(cls='crumbs'))
                    statuses = list(crumbs.find(cls='status'))
                    self.assertEqual(len(statuses), 1)
                    self.assertNotIn('status-pending', classes(statuses[0]))
                    self.assertEqual(normalized(statuses[0]), STATUS[lang])
                    self.assertEqual(len(list(doc.find(cls='status'))), 1)
                    hero = next(doc.find('section', 'c-hero'))
                    self.assertEqual(list(hero.find(cls='poster-placeholder')), [])
                    figures = list(hero.find('figure', 'pfig'))
                    self.assertEqual(len(figures), 1)
                    posters = list(figures[0].find('div', 'poster'))
                    self.assertEqual(len(posters), 1)
                    self.assertNotIn('poster-placeholder', classes(posters[0]))
                    pictures = list(posters[0].find('picture'))
                    self.assertEqual(len(pictures), 1)
                    sources = list(pictures[0].find('source'))
                    self.assertEqual(len(sources), 1)
                    self.assertEqual(sources[0].attrs.get('media'), '(prefers-color-scheme: dark)')
                    self.assertIn('new-year-fantasy-27122026-poster-light', sources[0].attrs.get('srcset', ''))
                    imgs = list(pictures[0].find('img'))
                    self.assertEqual(len(imgs), 1)
                    img = imgs[0]
                    self.assertEqual(urlsplit(img.attrs.get('src', '')).path, POSTER_NIGHT)
                    self.assertIn('new-year-fantasy-27122026-poster-night', img.attrs.get('srcset', ''))
                    self.assertEqual((img.attrs.get('width'), img.attrs.get('height')), ('1080', '1350'))
                    self.assertTrue(img.attrs.get('alt', '').strip())
                    self.assertTrue((ROOT / POSTER_NIGHT.lstrip('/')).is_file())
                    self.assertTrue((ROOT / POSTER_LIGHT.lstrip('/')).is_file())
                    sticky = list(doc.find(cls='sticky-buy'))
                    self.assertEqual(len(sticky), 1)
                    self.assertEqual(links(sticky[0]), [expected_ticket])
                    subnav_ctas = [href for subnav in doc.find(cls='subnav') for r in subnav.find(cls='r') for href in links(r)]
                    self.assertEqual(subnav_ctas, [expected_ticket])
                    self.assertEqual(set(eventmate(next(doc.find('main')))), {expected_ticket})
                    cta = [(a.attrs.get('href'), normalized(a)) for a in hero.find('a') if 'btn' in classes(a) or 'btn-o' in classes(a)]
                    self.assertEqual(cta, [(expected_ticket, BUY_LABEL[lang]), ('#program', PROGRAMME_LABEL[lang]),
                                           ('#artists', PERFORMERS_LABEL[lang])])

    def test_supplied_programme_in_order_with_performers(self):
        for prefix, lang in LANGS:
            for name, doc in self.pages(prefix).items():
                with self.subTest(page=prefix + name):
                    order = [n.attrs.get('id') for n in doc.find('section') if n.attrs.get('id') in
                             {'about', 'program', 'artists', 'venue'}]
                    self.assertEqual(order, ['about', 'program', 'artists', 'venue'])
                    subnav = next(doc.find(cls='subnav'))
                    self.assertEqual(links(next(subnav.find(cls='links'))), ['#about', '#program', '#artists', '#venue'])
                    items = list(section(doc, 'program').find('li'))
                    self.assertEqual(len(items), 14)
                    for item, (composer, work, people) in zip(items, PROGRAMME[lang]):
                        self.assertEqual(normalized(next(item.find(cls='who'))), composer)
                        what = normalized(next(item.find(cls='what')))
                        self.assertIn(work, what)
                        names = [NAMES[lang][p] for p in people]
                        joined = names[0] if len(names) == 1 else (
                            ', '.join(names[:-1]) + (' та ' if lang == 'uk' else ' and ') + names[-1])
                        self.assertTrue(what.endswith(joined), f'{composer}: {what}')

    def test_performers_in_supplied_order_with_roles_and_placeholders(self):
        for prefix, lang in LANGS:
            for name, doc in self.pages(prefix).items():
                with self.subTest(page=prefix + name):
                    artists = section(doc, 'artists')
                    groups = list(artists.find(cls='people'))
                    self.assertEqual([[c for c in classes(g) if c != 'people'] for g in groups],
                                     [['people-featured']], 'All six performers in one featured group')
                    tiles = [child for child in groups[0].children if hasattr(child, 'tag')]
                    found = [(normalized(next(t.find('h3'))), normalized(next(t.find('p')))) for t in tiles]
                    self.assertEqual(found, PERFORMERS[lang])
                    for tile, (person, _) in zip(tiles, PERFORMERS[lang]):
                        images = list(tile.find('img'))
                        if person in WITHOUT_PHOTO:
                            self.assertEqual(images, [], f'{person}: no photo was supplied')
                            self.assertEqual(len(list(tile.find(cls='performer-placeholder'))), 1)
                        else:
                            self.assertEqual(len(images), 1, f'{person}: portrait')
                            self.assertEqual(images[0].attrs.get('alt'), person)
                            self.assertTrue((ROOT / urlsplit(images[0].attrs['src']).path.lstrip('/')).is_file())
                            self.assertEqual(list(tile.find(cls='performer-placeholder')), [])

    def test_music_event_start_only_with_offer(self):
        for prefix, lang in LANGS:
            expected_ticket = f'{TICKET}?locale={lang}'
            for name in (SLUG, 'concert.html'):
                with self.subTest(page=prefix + name):
                    found = events((ROOT / prefix / name).read_text(encoding='utf-8'))
                    self.assertEqual(len(found), 1)
                    event = found[0]
                    self.assertEqual(event.get('name'), TITLE[lang])
                    self.assertEqual(event.get('startDate'), START)
                    self.assertNotIn('endDate', event)
                    self.assertEqual(event.get('offers'), {
                        '@type': 'Offer',
                        'url': expected_ticket,
                        'price': '300',
                        'priceCurrency': 'UAH',
                        'availability': 'https://schema.org/InStock',
                    })
                    self.assertEqual(event.get('url'), ORIGIN + '/' + prefix + SLUG)
                    raw_image = event.get('image')
                    image_urls = [raw_image] if isinstance(raw_image, str) else list(raw_image or [])
                    self.assertEqual(len(image_urls), 1)
                    self.assertNotIn('og-image.jpg', image_urls[0])
                    self.assertRegex(image_urls[0], POSTER_OG_RE)
                    self.assertEqual(event['location'].get('name'), VENUE)
                    self.assertEqual([p.get('name') for p in event.get('performer', [])],
                                     [person for person, _ in PERFORMERS[lang]])

    def test_metadata_alias_and_language_twins(self):
        for prefix, lang in LANGS:
            for name, doc in self.pages(prefix).items():
                with self.subTest(page=prefix + name):
                    head = list(doc.find('link'))
                    canonical = [n.attrs.get('href') for n in head if n.attrs.get('rel') == 'canonical']
                    self.assertEqual(canonical, [ORIGIN + '/' + prefix + SLUG])
                    alternates = {n.attrs.get('hreflang'): n.attrs.get('href') for n in head if n.attrs.get('rel') == 'alternate'}
                    self.assertEqual(alternates.get('uk'), ORIGIN + '/' + SLUG)
                    self.assertEqual(alternates.get('en'), ORIGIN + '/en/' + SLUG)
                    meta = {n.attrs.get('name', n.attrs.get('property')): n.attrs.get('content', '') for n in doc.find('meta')}
                    self.assertEqual(meta.get('og:url'), canonical[0])
                    self.assertNotIn('og-image.jpg', meta.get('og:image', ''))
                    self.assertRegex(meta.get('og:image', ''), POSTER_OG_RE)
                    self.assertTrue(meta.get('description'))
                    self.assertEqual(meta.get('og:description'), meta['description'])
                    self.assertNotRegex(meta['description'], r'16:00\s*[–—-]')
                    twin_prefix = '' if prefix else 'en/'
                    twin = '/' + twin_prefix + (name if name == 'concert.html' else SLUG)
                    self.assertIn(twin, links(next(doc.find(cls='lang'))))

    def test_header_tickets_open_current_concert_page(self):
        for prefix, lang in LANGS:
            for page in ('index.html', 'concerts.html', 'artists.html', SLUG, 'concert.html', ARCHIVED):
                with self.subTest(page=prefix + page):
                    doc = Document(ROOT / prefix / page).root
                    header = next(n for n in doc.find('header') if any(nav.attrs.get('id') == 'nav' for nav in n.find('nav')))
                    tickets = list(header.find('a', cls='btn-acc'))
                    self.assertEqual(len(tickets), 2, 'Desktop and mobile header ticket buttons')
                    for ticket in tickets:
                        self.assertEqual(ticket.attrs.get('href'), '/' + prefix + SLUG)
                        self.assertIsNone(ticket.attrs.get('target'))
                        self.assertIsNone(ticket.attrs.get('rel'))
                        self.assertEqual(normalized(ticket), 'Квитки' if lang == 'uk' else 'Tickets')

    def test_home_announces_next_concert_with_buy_button(self):
        for prefix, lang in LANGS:
            expected_ticket = f'{TICKET}?locale={lang}'
            with self.subTest(language=lang):
                home = Document(ROOT / prefix / 'index.html').root
                asides = list(home.find('aside'))
                self.assertEqual(len(asides), 1)
                aside = asides[0]
                self.assertIn('Найближчий концерт' if lang == 'uk' else 'Next concert', normalized(aside))
                banners = list(aside.find('a', cls='next-banner'))
                self.assertEqual(len(banners), 1)
                self.assertNotIn('poster-placeholder', classes(banners[0]))
                self.assertEqual(list(aside.find(cls='poster-placeholder')), [])
                self.assertEqual(banners[0].attrs.get('href'), '/' + prefix + SLUG)
                banner_pics = list(banners[0].find('picture'))
                self.assertEqual(len(banner_pics), 1)
                sources = list(banner_pics[0].find('source'))
                self.assertEqual(len(sources), 1)
                self.assertEqual(sources[0].attrs.get('media'), '(prefers-color-scheme: dark)')
                self.assertIn('new-year-fantasy-27122026-banner-light', sources[0].attrs.get('srcset', ''))
                banner_imgs = list(banner_pics[0].find('img'))
                self.assertEqual(len(banner_imgs), 1)
                banner_img = banner_imgs[0]
                self.assertEqual(urlsplit(banner_img.attrs.get('src', '')).path, BANNER_NIGHT)
                if 'srcset' in banner_img.attrs:
                    self.assertIn('new-year-fantasy-27122026-banner-night', banner_img.attrs['srcset'])
                self.assertEqual((banner_img.attrs.get('width'), banner_img.attrs.get('height')), ('1920', '1080'))
                self.assertTrue(banner_img.attrs.get('alt', '').strip())
                self.assertTrue((ROOT / BANNER_NIGHT.lstrip('/')).is_file())
                self.assertTrue((ROOT / BANNER_LIGHT.lstrip('/')).is_file())
                self.assertEqual([normalized(n) for n in aside.find(cls='d')], ['27.12'])
                titles = list(aside.find('a', cls='t'))
                self.assertEqual([(a.attrs.get('href'), normalized(a)) for a in titles], [('/' + prefix + SLUG, TITLE[lang])])
                self.assertIn(HOME_LINE[lang], [normalized(p) for p in aside.find('p')])
                self.assertEqual(list(aside.find(cls='concert-announcement')), [])
                self.assertEqual([(a.attrs.get('href'), normalized(a)) for a in aside.find('a') if 'btn' in classes(a)],
                                 [(expected_ticket, HOME_BUY_LABEL[lang])])
                self.assertEqual([(a.attrs.get('href'), normalized(a)) for a in aside.find('a', cls='btn-o')],
                                 [('/' + prefix + SLUG + '#artists', PERFORMERS_LABEL[lang])])
                self.assertEqual(eventmate(aside), [expected_ticket])

    def test_listing_has_one_upcoming_card_and_keeps_november_29_archived(self):
        for prefix, lang in LANGS:
            expected_ticket = f'{TICKET}?locale={lang}'
            with self.subTest(language=lang):
                listing = Document(ROOT / prefix / 'concerts.html').root
                upcoming_sections = [n for n in listing.find('section') if n.attrs.get('data-sec') == 'up']
                self.assertEqual(len(upcoming_sections), 1)
                cards = list(upcoming_sections[0].find('article', 'upc'))
                self.assertEqual(len(cards), 1)
                card = cards[0]
                card_text = normalized(card)
                self.assertIn(TITLE[lang], card_text)
                self.assertIn('27.12', card_text)
                self.assertIn(LISTING_TIME[lang], card_text)
                self.assertNotRegex(card_text, r'16:00\s*[–—-]')
                pictures = list(card.find(cls='pic'))
                self.assertEqual(len(pictures), 1)
                self.assertIn('poster', classes(pictures[0]))
                self.assertNotIn('poster-placeholder', classes(pictures[0]))
                self.assertEqual(list(card.find(cls='poster-placeholder')), [])
                pic_tags = list(pictures[0].find('picture'))
                self.assertEqual(len(pic_tags), 1)
                sources = list(pic_tags[0].find('source'))
                self.assertEqual(len(sources), 1)
                self.assertEqual(sources[0].attrs.get('media'), '(prefers-color-scheme: dark)')
                self.assertIn('new-year-fantasy-27122026-poster-light', sources[0].attrs.get('srcset', ''))
                card_imgs = list(pic_tags[0].find('img'))
                self.assertEqual(len(card_imgs), 1)
                card_img = card_imgs[0]
                self.assertEqual(urlsplit(card_img.attrs.get('src', '')).path, POSTER_NIGHT)
                if 'srcset' in card_img.attrs:
                    self.assertIn('new-year-fantasy-27122026-poster-night', card_img.attrs['srcset'])
                self.assertEqual((card_img.attrs.get('width'), card_img.attrs.get('height')), ('1080', '1350'))
                self.assertTrue(card_img.attrs.get('alt', '').strip())
                self.assertEqual(list(card.find(cls='status')), [])
                self.assertEqual([(a.attrs.get('href'), normalized(a)) for a in card.find('a') if 'btn' in classes(a)],
                                 [(expected_ticket, BUY_LABEL[lang])])
                self.assertEqual([(a.attrs.get('href'), normalized(a)) for a in card.find('a', cls='btn-o')],
                                 [('/' + prefix + SLUG + '#artists', PERFORMERS_LABEL[lang])])
                self.assertIn('/' + prefix + SLUG, links(card))
                self.assertEqual(eventmate(card), [expected_ticket])
                archive = section(listing, 'archive')
                self.assertIn('/' + prefix + ARCHIVED, links(archive))
                self.assertNotIn('/' + prefix + SLUG, links(archive))

    def test_every_programme_item_is_numbered(self):
        """Owner, 23.12.2026: 01, 02… on every concert page, no empty column."""
        pages = [p for p in ROOT.rglob('*.html') if 'class="prog"' in p.read_text(encoding='utf-8')]
        self.assertGreaterEqual(len(pages), 10)
        for path in pages:
            with self.subTest(page=str(path.relative_to(ROOT))):
                html = path.read_text(encoding='utf-8')
                for body in re.findall(r'<ol class="prog">(.*?)</ol>', html, re.S):
                    numbers = re.findall(r'<li><span class="n">(\d+)</span>', body)
                    self.assertEqual(numbers, ['%02d' % (i + 1) for i in range(body.count('<li>'))])

    def test_every_programme_title_is_bold(self):
        """Owner, 23.12.2026: work titles bold; performers and credits regular."""
        pages = [p for p in ROOT.rglob('*.html') if 'class="prog"' in p.read_text(encoding='utf-8')]
        self.assertGreaterEqual(len(pages), 10)
        for path in pages:
            html = path.read_text(encoding='utf-8')
            for body in re.findall(r'<ol class="prog">(.*?)</ol>', html, re.S):
                works = re.findall(r'<span class="(?:what|work)">(?!<span class="work">)(.*?)</span>', body, re.S)
                self.assertTrue(works)
                for work in works:
                    with self.subTest(page=str(path.relative_to(ROOT)), work=work):
                        self.assertRegex(work, r'^<b>[^<]+</b>(?:, [^<]+)?(?:<br>[^<]+)?$')
                        title = re.match(r'<b>([^<]+)</b>', work).group(1)
                        self.assertNotRegex(title, r', (?:слова|обробка|words by|arranged by) ')

    def test_programme_performers_use_description_colour(self):
        """Owner, 23.12.2026: titles --ink; performers --ink2 like the description."""
        css = (ROOT / 'assets/site.css').read_text(encoding='utf-8')
        colours = re.findall(r'(\.prog \.(?:what|work)[^{},]*)\{[^{}]*?(?<![-\w])color:([^;}]+)', css)
        self.assertEqual(sorted(colours), [('.prog .what', 'var(--ink2)'), ('.prog .what b', 'var(--ink)')])
        self.assertRegex(css, r'(?:^|[},\n])\s*\.text(?:,[^{}]*)?\{[^{}]*color:var\(--ink2\)')

    def test_crumbs_and_archive_heading_stay_minimal(self):
        """Owner, 23.12.2026: section link only; no YouTube link by «Минулі концерти»."""
        for path in ROOT.rglob('*.html'):
            html = path.read_text(encoding='utf-8')
            for crumb in re.findall(r'<div class="crumbs[^"]*"><span class="muted">(.*?)</span>', html):
                with self.subTest(page=str(path.relative_to(ROOT))):
                    self.assertRegex(crumb, r'^<a href="[^"]+">[^<]+</a>$')
        for prefix, _ in LANGS:
            archive = section(Document(ROOT / prefix / 'concerts.html').root, 'archive')
            self.assertNotIn('youtube', normalized(next(archive.find(cls='sec-head'))).lower())

    def test_november_29_page_stays_archived(self):
        for prefix, _ in LANGS:
            with self.subTest(page=prefix + ARCHIVED):
                path = ROOT / prefix / ARCHIVED
                doc = Document(path).root
                self.assertFalse(events(path.read_text(encoding='utf-8')))
                self.assertEqual(list(doc.find(cls='status')), [])
                self.assertEqual(list(doc.find(cls='sticky-buy')), [])
                self.assertFalse([h for h in links(doc) if 'eventmate.app/events/' in h])


if __name__ == '__main__':
    unittest.main()
