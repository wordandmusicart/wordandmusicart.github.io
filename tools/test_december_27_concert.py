"""Independent acceptance for the owner-announced 27 December concert.

«Новорічна Фантазія» / "New Year Fantasy", 27.12.2026, 15:00 (start only, no
end time), Tauvers Gallery International, Kyiv, 6 Olhynska St. No price, no
poster, no programme and no Eventmate sale yet: status «Скоро у продажу» /
"Tickets coming soon", grey placeholders for the poster and for performers
without a photo. Five main performers, then the spoken-word host (Геннадій
Таранюк) in a separate group. While no sale is open, the header «Квитки»/«Tickets» opens
the word&music Eventmate profile (owner, 14.12.2026).

Run: python3 -m tools.test_december_27_concert
"""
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
START = '2026-12-27T15:00:00+02:00'
LANGS = (('', 'uk'), ('en/', 'en'))

TITLE = {'uk': 'Новорічна Фантазія', 'en': 'New Year Fantasy'}
STATUS = {'uk': 'Скоро у продажу', 'en': 'Tickets coming soon'}
VENUE = 'Tauvers Gallery International'
STREET = {'uk': 'Ольгинська, 6', 'en': '6 Olhynska St'}
PERFORMERS = {
    'uk': [('Лідія Глінська', 'Сопрано'), ('Марія Попович', 'Мецо-сопрано'), ('Юй Хаонань', 'Тенор'),
           ('Каріна Мікаелян', 'Фортепіано'), ('Олена Молчанова', 'Флейта')],
    'en': [('Lidiia Hlinska', 'Soprano'), ('Mariia Popovych', 'Mezzo-soprano'), ('Yu Haonan', 'Tenor'),
           ('Karina Mikaelian', 'Piano'), ('Olena Molchanova', 'Flute')],
}
WITHOUT_PHOTO = 2  # the last two main performers have no supplied portrait
# Owner addition: the spoken-word host, with photo, in his own group after the main five.
HOST = {'uk': ('Геннадій Таранюк', 'Художнє слово'), 'en': ('Hennadii Taraniuk', 'Spoken word')}
HOME_LINE = {
    'uk': 'Неділя, 15:00 · Tauvers Gallery International, вул. Ольгинська, 6',
    'en': 'Sunday, 15:00 · Tauvers Gallery International, 6 Olhynska St',
}
PERFORMERS_LABEL = {'uk': 'Виконавці', 'en': 'Performers'}
LISTING_TIME = {'uk': 'Нд · 15:00', 'en': 'Sun · 15:00'}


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
                    pairs = facts(doc)
                    labels = ('Дата', 'Час') if lang == 'uk' else ('Date', 'Time')
                    self.assertEqual(pairs[:2], [(labels[0], '27.12.2026'), (labels[1], '15:00')])
                    found = [label for label, _ in pairs]
                    for forbidden in ('Ціна', 'Price', 'Початок', 'Завершення', 'Start', 'End'):
                        self.assertNotIn(forbidden, found, 'No price or separate endpoints were supplied')
                    hero = next(doc.find('section', 'c-hero'))
                    hero_text = normalized(hero)
                    self.assertIn(VENUE, hero_text)
                    self.assertIn(STREET[lang], hero_text)
                    self.assertNotRegex(hero_text, r'15:00\s*[–—-]\s*\d{2}:\d{2}', 'No invented end time')
                    self.assertNotIn('₴', hero_text)
                    self.assertNotIn('UAH', hero_text)

    def test_status_poster_placeholder_and_no_sale_actions(self):
        for prefix, lang in LANGS:
            for name, doc in self.pages(prefix).items():
                with self.subTest(page=prefix + name):
                    crumbs = next(doc.find(cls='crumbs'))
                    statuses = list(crumbs.find(cls='status'))
                    self.assertEqual(len(statuses), 1)
                    self.assertIn('status-pending', classes(statuses[0]))
                    self.assertEqual(normalized(statuses[0]), STATUS[lang])
                    self.assertEqual(len(list(doc.find(cls='status'))), 1)
                    hero = next(doc.find('section', 'c-hero'))
                    posters = list(hero.find(cls='poster'))
                    self.assertEqual(len(posters), 1)
                    self.assertIn('poster-placeholder', classes(posters[0]))
                    self.assertEqual(list(hero.find('img')) + list(hero.find('picture')), [],
                                     'No poster was supplied: a neutral grey placeholder only')
                    self.assertEqual(list(doc.find(cls='sticky-buy')), [])
                    for subnav in doc.find(cls='subnav'):
                        self.assertEqual(list(subnav.find(cls='r')), [])
                    self.assertEqual(eventmate(next(doc.find('main'))), [], 'No ticket link was supplied yet')
                    self.assertFalse([h for h in links(doc) if 'eventmate.app/events/' in h])
                    cta = [(a.attrs.get('href'), normalized(a)) for a in hero.find('a') if 'btn' in classes(a) or 'btn-o' in classes(a)]
                    self.assertEqual(cta, [('#artists', PERFORMERS_LABEL[lang])])

    def test_no_programme_section(self):
        for prefix, _ in LANGS:
            for name, doc in self.pages(prefix).items():
                with self.subTest(page=prefix + name):
                    self.assertFalse([n for n in doc.find() if n.attrs.get('id') in {'program', 'programme'}])
                    self.assertFalse([h for h in links(doc) if h in {'#program', '#programme'}])

    def test_performers_in_supplied_order_with_roles_and_placeholders(self):
        for prefix, lang in LANGS:
            for name, doc in self.pages(prefix).items():
                with self.subTest(page=prefix + name):
                    artists = section(doc, 'artists')
                    groups = list(artists.find(cls='people'))
                    self.assertEqual([[c for c in classes(g) if c != 'people'] for g in groups],
                                     [['people-featured'], ['people-host']],
                                     'Five main performers, then the host group; no students')
                    tiles = [child for child in groups[0].children if hasattr(child, 'tag')]
                    found = [(normalized(next(t.find('h3'))), normalized(next(t.find('p')))) for t in tiles]
                    self.assertEqual(found, PERFORMERS[lang])
                    host_tiles = [child for child in groups[1].children if hasattr(child, 'tag')]
                    self.assertEqual([(normalized(next(t.find('h3'))), normalized(next(t.find('p')))) for t in host_tiles],
                                     [HOST[lang]])
                    host_images = list(host_tiles[0].find('img'))
                    self.assertEqual(len(host_images), 1, 'The host has a supplied portrait')
                    self.assertEqual(host_images[0].attrs.get('alt'), HOST[lang][0])
                    self.assertTrue((ROOT / urlsplit(host_images[0].attrs['src']).path.lstrip('/')).is_file())
                    self.assertEqual(list(host_tiles[0].find(cls='performer-placeholder')), [])
                    for tile, (person, _) in zip(tiles[:-WITHOUT_PHOTO], PERFORMERS[lang]):
                        images = list(tile.find('img'))
                        self.assertEqual(len(images), 1, f'{person}: portrait')
                        self.assertEqual(images[0].attrs.get('alt'), person)
                        self.assertTrue((ROOT / urlsplit(images[0].attrs['src']).path.lstrip('/')).is_file())
                    for tile, (person, _) in zip(tiles[-WITHOUT_PHOTO:], PERFORMERS[lang][-WITHOUT_PHOTO:]):
                        self.assertEqual(list(tile.find('img')), [], f'{person}: no photo was supplied')
                        self.assertEqual(len(list(tile.find(cls='performer-placeholder'))), 1)

    def test_music_event_start_only_without_offer(self):
        for prefix, lang in LANGS:
            for name in (SLUG, 'concert.html'):
                with self.subTest(page=prefix + name):
                    found = events((ROOT / prefix / name).read_text(encoding='utf-8'))
                    self.assertEqual(len(found), 1)
                    event = found[0]
                    self.assertEqual(event.get('name'), TITLE[lang])
                    self.assertEqual(event.get('startDate'), START)
                    self.assertNotIn('endDate', event)
                    self.assertNotIn('offers', event)
                    self.assertEqual(event.get('url'), ORIGIN + '/' + prefix + SLUG)
                    self.assertEqual(event['location'].get('name'), VENUE)
                    self.assertEqual([p.get('name') for p in event.get('performer', [])],
                                     [person for person, _ in PERFORMERS[lang]] + [HOST[lang][0]])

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
                    self.assertTrue(meta.get('description'))
                    self.assertEqual(meta.get('og:description'), meta['description'])
                    self.assertNotRegex(meta['description'], r'15:00\s*[–—-]')
                    twin_prefix = '' if prefix else 'en/'
                    twin = '/' + twin_prefix + (name if name == 'concert.html' else SLUG)
                    self.assertIn(twin, links(next(doc.find(cls='lang'))))

    def test_header_tickets_open_eventmate_profile_while_no_sale(self):
        for prefix, lang in LANGS:
            for page in ('index.html', 'concerts.html', 'artists.html', SLUG, 'concert.html', ARCHIVED):
                with self.subTest(page=prefix + page):
                    doc = Document(ROOT / prefix / page).root
                    header = next(n for n in doc.find('header') if any(nav.attrs.get('id') == 'nav' for nav in n.find('nav')))
                    tickets = list(header.find('a', cls='btn-acc'))
                    self.assertEqual(len(tickets), 2, 'Desktop and mobile header ticket buttons')
                    for ticket in tickets:
                        self.assertEqual(ticket.attrs.get('href'), f'{TICKETS_PROFILE}?locale={lang}')
                        self.assertEqual(ticket.attrs.get('target'), '_blank')
                        self.assertEqual(ticket.attrs.get('rel'), 'noopener')
                        self.assertEqual(normalized(ticket), 'Квитки' if lang == 'uk' else 'Tickets')

    def test_home_announces_next_concert_without_buy_button(self):
        for prefix, lang in LANGS:
            with self.subTest(language=lang):
                home = Document(ROOT / prefix / 'index.html').root
                asides = list(home.find('aside'))
                self.assertEqual(len(asides), 1)
                aside = asides[0]
                self.assertIn('Найближчий концерт' if lang == 'uk' else 'Next concert', normalized(aside))
                banners = list(aside.find('a', cls='next-banner'))
                self.assertEqual(len(banners), 1)
                self.assertIn('poster-placeholder', classes(banners[0]))
                self.assertEqual(banners[0].attrs.get('href'), '/' + prefix + SLUG)
                self.assertEqual(list(aside.find('img')) + list(aside.find('picture')), [])
                self.assertEqual([normalized(n) for n in aside.find(cls='d')], ['27.12'])
                titles = list(aside.find('a', cls='t'))
                self.assertEqual([(a.attrs.get('href'), normalized(a)) for a in titles], [('/' + prefix + SLUG, TITLE[lang])])
                self.assertIn(HOME_LINE[lang], [normalized(p) for p in aside.find('p')])
                self.assertEqual([normalized(n) for n in aside.find(cls='concert-announcement')], [STATUS[lang]])
                self.assertEqual([a for a in aside.find('a') if 'btn' in classes(a)], [], 'No buy button before sales open')
                self.assertEqual([(a.attrs.get('href'), normalized(a)) for a in aside.find('a', cls='btn-o')],
                                 [('/' + prefix + SLUG + '#artists', PERFORMERS_LABEL[lang])])
                self.assertEqual(eventmate(aside), [])

    def test_listing_has_one_upcoming_card_and_keeps_november_29_archived(self):
        for prefix, lang in LANGS:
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
                self.assertNotRegex(card_text, r'15:00\s*[–—-]')
                pictures = list(card.find(cls='pic'))
                self.assertEqual(len(pictures), 1)
                self.assertIn('poster-placeholder', classes(pictures[0]))
                self.assertEqual(list(card.find('img')), [])
                statuses = list(card.find(cls='status'))
                self.assertEqual(len(statuses), 1)
                self.assertIn('status-pending', classes(statuses[0]))
                self.assertEqual(normalized(statuses[0]), STATUS[lang])
                self.assertEqual([a for a in card.find('a') if 'btn' in classes(a)], [], 'No buy button before sales open')
                self.assertEqual([(a.attrs.get('href'), normalized(a)) for a in card.find('a', cls='btn-o')],
                                 [('/' + prefix + SLUG + '#artists', PERFORMERS_LABEL[lang])])
                self.assertIn('/' + prefix + SLUG, links(card))
                self.assertEqual(eventmate(card), [])
                archive = section(listing, 'archive')
                self.assertIn('/' + prefix + ARCHIVED, links(archive))
                self.assertNotIn('/' + prefix + SLUG, links(archive))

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
