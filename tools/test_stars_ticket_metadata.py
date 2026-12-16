#!/usr/bin/env python3
"""Acceptance checks for November ticket sales and both winter MusicEvents."""
import unittest

if __package__:
    from .test_event_end_date import events
    from .test_landing_artists import Document, ROOT, ORIGIN, links
else:
    from test_event_end_date import events
    from test_landing_artists import Document, ROOT, ORIGIN, links

TICKET = 'https://eventmate.app/events/share/koncert-zirkam-nazustric'
DATES = {'29112026': '2026-11-29'}


class StarsTicketMetadataAcceptance(unittest.TestCase):
    def test_detail_metadata_and_archive_state(self):
        for prefix, lang in (('', 'uk'), ('en/', 'en')):
            for suffix, date in DATES.items():
                with self.subTest(language=lang, date=date):
                    relative = f'{prefix}concerts/towards-the-stars-{suffix}.html'
                    path = ROOT / relative
                    doc = Document(path).root
                    found = events(path.read_text())
                    self.assertEqual(found, [], 'Archived concert must not carry a MusicEvent')
                    purchase_links = [href for href in links(doc) if 'eventmate.app/events/' in href]
                    self.assertFalse(purchase_links, 'Archived concert must not link to ticket sales')
                    self.assertFalse(list(doc.find(cls='sticky-buy')))
                    self.assertFalse(list(doc.find(cls='status')))

    def test_home_feature_no_longer_shows_november_29_and_listing_archives_it(self):
        for prefix, lang in (('', 'uk'), ('en/', 'en')):
            with self.subTest(language=lang):
                home = Document(ROOT / prefix / 'index.html').root
                for aside in home.find('aside'):
                    self.assertFalse([href for href in links(aside) if 'towards-the-stars-29112026' in href],
                                     'The home feature now announces the next concert')
                concerts = Document(ROOT / prefix / 'concerts.html').root
                detail = f'/{prefix}concerts/towards-the-stars-29112026.html'
                archive = next(s for s in concerts.find('section') if s.attrs.get('id') == 'archive')
                self.assertIn(detail, links(archive))
                self.assertFalse([href for href in links(concerts) if href.split('?')[0] == TICKET],
                                 'Archived November 29 ticket link must not appear on listing')


if __name__ == '__main__':
    unittest.main()
