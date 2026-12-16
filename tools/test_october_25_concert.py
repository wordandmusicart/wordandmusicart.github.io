#!/usr/bin/env python3
"""Owner acceptance contract for On the Wings of Love, 24 October 2026.

Facts: docs/on-the-wings-of-love-24102026-source.md. Visual theme/responsive acceptance is a
separate browser gate; this suite checks public content and navigation.
"""
import unittest
import tempfile
from pathlib import Path
from unittest.mock import patch
from PIL import Image
import xml.etree.ElementTree as ET
from urllib.parse import parse_qs, urlsplit, urljoin
import re

if __package__:
    from . import images
    from .test_event_end_date import events
    from .test_landing_artists import Document, ROOT, ORIGIN, links, TICKETS_PROFILE, CURRENT_CONCERT
else:
    import images
    from test_event_end_date import events
    from test_landing_artists import Document, ROOT, ORIGIN, links, TICKETS_PROFILE, CURRENT_CONCERT

SLUG = "concerts/on-the-wings-of-love-24102026.html"
REFERENCE = "concerts/on-the-wings-of-love.html"
POSTER_BASE = "/assets/img/on-the-wings-of-love-24102026-poster"
TICKET = "https://eventmate.app/events/share/na-krilah-kohanna-koncert-vokalnoi-muziki"
NEW_TICKET = TICKET + "-v-budinku-vcenih"
LANGUAGES = (("", "uk", "На крилах кохання", "Будинок вчених · Біла вітальня", "Продаж триває"),
             ("en/", "en", "On the Wings of Love", "House of Scientists · White Salon", "On sale"))


def section(doc, identity):
    return next(n for n in doc.find("section") if n.attrs.get("id") == identity)


def text(node):
    return " ".join(node.text().split())


def tree(node):
    """Semantic/crop equality includes all approved performer markup."""
    if isinstance(node, str):
        return " ".join(node.split())
    return (node.tag, tuple(sorted(node.attrs.items())),
            tuple(tree(child) for child in node.children if not isinstance(child, str) or child.strip()))


def ticket_links(node):
    return [href for href in links(node) if urlsplit(href).hostname == "eventmate.app"]



class October24ConcertAcceptance(unittest.TestCase):
    def test_responsive_generator_preserves_poster_cache_version(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            name = "cache-poster"
            master = root / (name + ".jpg")
            Image.new("RGB", (640, 800)).save(master)
            (root / (name + "-320.webp")).touch()
            candidates = f"/assets/img/{name}-320.webp?v=abc123 320w, /assets/img/{name}.jpg?v=abc123 640w"
            markup = f'<picture><source srcset="{candidates}" sizes="100vw"><img src="/assets/img/{name}.jpg?v=abc123" srcset="{candidates}" sizes="100vw"></picture>'
            page = root / "index.html"
            page.write_text(markup)
            with patch.object(images, "ROOT", str(root)), patch.object(images, "IMG", str(root)), \
                    patch.object(images, "masters", return_value=[(name, str(master))]), \
                    patch.object(images, "pages", return_value=[str(page)]), patch.object(images, "WIDTHS", (320,)), \
                    patch.object(images, "photos", return_value=[]), \
                    patch.object(images, "has_meta", return_value=True):
                self.assertEqual(images.rewrite(check=True), [], "A current versioned picture must pass without losing srcset")
                self.assertEqual(page.read_text(), markup, "Check mode must not write")
                self.assertEqual(images.rewrite(check=False), [])
                self.assertEqual(page.read_text(), markup, "Regeneration must preserve the cache version in every candidate")

    def assert_poster_version(self, url, theme):
        parsed = urlsplit(url)
        version = parse_qs(parsed.query).get("v", [])
        self.assertEqual(len(version), 1, "Every poster URL needs one nonempty cache version")
        canonical = Document(ROOT / SLUG).root
        picture = next(next(canonical.find("section", cls="c-hero")).find("picture"))
        element = next(picture.find("img" if theme == "night" else "source"))
        reference = element.attrs["src" if theme == "night" else "srcset"].split(",")[0].split()[0]
        self.assertEqual(version, parse_qs(urlsplit(reference).query).get("v", []), "One version per poster family across every surface")

    def assert_archive_actions(self, doc, lang):
        self.assertFalse(ticket_links(next(doc.find("main"))), "Archived concert body has no ticket offers")
        self.assertFalse(list(doc.find(cls="sticky-buy")))
        self.assertFalse(list(doc.find(cls="status")))
        subnav = next(doc.find("nav", cls="subnav"))
        for identity in ("program", "artists", "venue"):
            self.assertIn("#" + identity, links(subnav))

    def assert_fresh_themed_poster(self, node):
        self.assertFalse(list(node.find(cls="poster-placeholder")), "Owner supplied the actual concert artwork")
        pictures = list(node.find("picture"))
        self.assertEqual(len(pictures), 1)
        picture = pictures[0]
        images = list(picture.find("img"))
        self.assertEqual(len(images), 1)
        image = images[0]
        self.assertEqual(urlsplit(image.attrs.get("src")).path, POSTER_BASE + "-night.jpg")
        self.assert_poster_version(image.attrs["src"], "night")
        self.assertTrue(image.attrs.get("alt"))
        self.assertEqual(int(image.attrs["width"]) / int(image.attrs["height"]), 4 / 5)
        dark = list(picture.find("source"))
        self.assertEqual(len(dark), 1)
        self.assertEqual(dark[0].attrs.get("media"), "(prefers-color-scheme: dark)")
        for element, theme in ((image, "night"), (dark[0], "light")):
            candidates = [part.strip().split()[0] for part in element.attrs.get("srcset", "").split(",") if part.strip()]
            self.assertGreater(len(candidates), 1, "Responsive artwork sizes must be available")
            for source in [image.attrs["src"]] if element is image else []:
                self.assertTrue((ROOT / urlsplit(source).path.lstrip("/")).is_file())
            for source in candidates:
                self.assertTrue(urlsplit(source).path.startswith(POSTER_BASE + "-" + theme))
                self.assert_poster_version(source, theme)
                self.assertTrue((ROOT / urlsplit(source).path.lstrip("/")).is_file(), source)


    def test_language_metadata_routes_and_sitemap(self):
        urls = {n.text for n in ET.parse(ROOT / "sitemap.xml").iter("{http://www.sitemaps.org/schemas/sitemap/0.9}loc")}
        for prefix, lang, title, venue, _ in LANGUAGES:
            with self.subTest(language=lang):
                path = ROOT / prefix / SLUG
                self.assertTrue(path.is_file(), f"Missing {prefix}{SLUG}")
                doc = Document(path).root
                self.assertEqual(next(doc.find("html")).attrs.get("lang"), lang)
                self.assertEqual(text(next(doc.find("h1"))), title)
                page_title = text(next(doc.find("title")))
                self.assertIn(title, page_title)
                self.assertIn("2026", page_title)
                date_text = "24 жовтня" if lang == "uk" else "24 October"
                self.assertIn("word&music", page_title)
                metadata = {n.attrs.get("name", n.attrs.get("property")): n.attrs.get("content") for n in doc.find("meta")}
                self.assertEqual(metadata.get("og:title"), page_title)
                self.assertEqual(metadata.get("og:url"), f"{ORIGIN}/{prefix}{SLUG}")
                self.assertEqual(metadata.get("og:description"), metadata.get("description"))
                self.assertIn("Будинку вчених" if lang == "uk" else "House of Scientists", metadata.get("description", ""))
                self.assertIn(date_text, metadata.get("description", ""))
                self.assertIn("16:00–17:10", metadata.get("description", ""))
                self.assertEqual(urlsplit(metadata.get("og:image"))._replace(query="").geturl(), f"{ORIGIN}{POSTER_BASE}-night.jpg")
                self.assert_poster_version(metadata["og:image"], "night")
                canonicals = [n.attrs.get("href") for n in doc.find("link") if n.attrs.get("rel") == "canonical"]
                self.assertEqual(canonicals, [f"{ORIGIN}/{prefix}{SLUG}"])
                self.assertIn(canonicals[0], urls)
                alternates = {n.attrs.get("hreflang"): n.attrs.get("href") for n in doc.find("link") if n.attrs.get("rel") == "alternate"}
                self.assertEqual(alternates.get("uk"), f"{ORIGIN}/{SLUG}")
                self.assertEqual(alternates.get("en"), f"{ORIGIN}/en/{SLUG}")
                twin = f"/{'en/' if lang == 'uk' else ''}{SLUG}"
                for control in doc.find(cls="lang"):
                    self.assertIn(twin, links(control))
                ids = {n.attrs.get("id") for n in doc.find()}
                for href in links(doc):
                    if href.startswith("#"):
                        self.assertIn(href[1:], ids)

    def test_old_date_urls_redirect_and_keep_complete_updated_fallback_without_duplicate_event(self):
        old_slug = "concerts/on-the-wings-of-love-25102026.html"
        sitemap_urls = {n.text for n in ET.parse(ROOT / "sitemap.xml").iter("{http://www.sitemaps.org/schemas/sitemap/0.9}loc")}
        for prefix, lang, title, _, sales in LANGUAGES:
            with self.subTest(language=lang):
                alias_path = ROOT / prefix / old_slug
                self.assertTrue(alias_path.is_file(), "Existing shared URLs must continue to resolve")
                alias = Document(alias_path).root
                current = Document(ROOT / prefix / SLUG).root
                head = next(alias.find("head"))
                alias_image = next(n.attrs["content"] for n in head.find("meta") if n.attrs.get("property") == "og:image")
                self.assert_poster_version(alias_image, "night")
                destination = f"{ORIGIN}/{prefix}{SLUG}"
                self.assertEqual([n.attrs.get("href") for n in head.find("link") if n.attrs.get("rel") == "canonical"], [destination])
                refresh = [n.attrs.get("content", "") for n in head.find("meta") if n.attrs.get("http-equiv", "").lower() == "refresh"]
                self.assertEqual(len(refresh), 1)
                match = re.fullmatch(r"\s*0\s*;\s*url\s*=\s*['\"]?([^'\"]+)['\"]?\s*", refresh[0], re.I)
                self.assertIsNotNone(match, "Redirect must be immediate and target the new language-specific URL")
                self.assertEqual(urljoin(f"{ORIGIN}/{prefix}{old_slug}", match.group(1).strip()), destination)
                self.assertEqual(next(alias.find("html")).attrs.get("lang"), lang)
                self.assertEqual(text(next(alias.find("h1"))), title)
                hero = next(alias.find("section", cls="c-hero"))
                self.assertEqual([text(n) for n in hero.find("dd")], [text(n) for n in next(current.find("section", cls="c-hero")).find("dd")])
                self.assertIn("24.10.2026", text(hero))
                self.assertNotIn(sales, text(next(alias.find("main"))))
                self.assert_fresh_themed_poster(hero)
                for identity in ("program", "artists", "venue"):
                    self.assertEqual(tree(section(alias, identity)), tree(section(current, identity)), "No-JS fallback keeps the complete approved concert")
                main = next(alias.find("main"))
                self.assertEqual(tree(main), tree(next(current.find("main"))), "Alias fallback must mirror the archived canonical main")
                self.assert_archive_actions(alias, lang)
                for stale_date in ("25.10", "25 October", "25 жовтня"):
                    self.assertNotIn(stale_date, text(main))
                self.assertFalse(events(alias_path.read_text()), "Aliases must not emit a second MusicEvent")
                self.assertNotIn(f"{ORIGIN}/{prefix}{old_slug}", sitemap_urls)
                listing = Document(ROOT / prefix / "concerts.html").root
                self.assertNotIn(f"/{prefix}{old_slug}", links(listing))

    def test_archived_facts_venue_address_and_maps_are_preserved(self):
        for prefix, lang, _, venue, _ in LANGUAGES:
            with self.subTest(language=lang):
                doc = Document(ROOT / prefix / SLUG).root
                hero = next(doc.find("section", cls="c-hero"))
                facts = next(hero.find("dl", cls="facts"))
                labels = [text(n) for n in facts.find("dt")]
                values = [text(n) for n in facts.find("dd")]
                expected_labels = ["Дата", "Час", "Локація", "Адреса"] if lang == "uk" else ["Date", "Time", "Location", "Address"]
                self.assertEqual(labels, expected_labels)
                self.assertEqual(values[:3], ["24.10.2026", "16:00–17:10", venue])
                address = "вул. Володимирська, 45А" if lang == "uk" else "45A Volodymyrska St"
                self.assertIn(address, values[3])
                block = section(doc, "venue")
                self.assertEqual(text(next(block.find("h3"))), venue)
                self.assertIn(address, text(block))
                self.assertIn("https://kbvnanu.kiev.ua/", links(block))
                map_urls = [href for href in links(hero) + links(block) if "google.com/maps" in href]
                iframe = list(block.find("iframe"))
                self.assertEqual(len(iframe), 1)
                map_urls.append(iframe[0].attrs["src"])
                self.assertGreaterEqual(len(map_urls), 3)
                for href in map_urls:
                    query = parse_qs(urlsplit(href).query)
                    query_text = " ".join(query.get("query", query.get("q", [])))
                    self.assertIn("Володимирська", query_text)
                    self.assertIn("45А", query_text)
                self.assertEqual(iframe[0].attrs.get("loading"), "lazy")
                self.assertTrue(iframe[0].attrs.get("title"))
                self.assertIn("allowfullscreen", iframe[0].attrs)
                self.assertIn("#venue", links(next(doc.find("nav", cls="subnav"))))

    def test_programme_and_performers_for_october_24(self):
        for prefix, lang, *_ in LANGUAGES:
            with self.subTest(language=lang):
                doc = Document(ROOT / prefix / SLUG).root
                reference = Document(ROOT / prefix / REFERENCE).root
                self.assertEqual(text(section(doc, "program")).replace("У програмі — твори", "Звучатимуть твори"), text(section(reference, "program")))
                artists_sec = section(doc, "artists")
                artist_names = [n.text().strip() for n in artists_sec.find("h3")]
                self.assertEqual(len(artist_names), 14)
                if lang == "uk":
                    self.assertIn("Вікторія Карева", artist_names)
                    self.assertIn("Марія Лівенко", artist_names)
                    self.assertNotIn("Максим Гара", artist_names)
                else:
                    self.assertIn("Viktoriia Kareva", artist_names)
                    self.assertIn("Mariia Livenko", artist_names)
                    self.assertNotIn("Maksym Hara", artist_names)
                self.assertFalse(events((ROOT / prefix / SLUG).read_text()))

    def test_archived_programmes_have_no_current_music_event_or_offer(self):
        for prefix, lang, *_ in LANGUAGES:
            for route in (SLUG,):
                with self.subTest(page=prefix + route):
                    self.assertFalse(events((ROOT / prefix / route).read_text()))

    def test_archived_poster_has_no_old_copy_sales_or_header_tickets(self):
        stale = ("25.10", "25 October", "25 жовтня", "25102026", "15.10", "15 October", "15 жовтня", "Біла вітальна", "Будинок актора", "Actor’s House", "actorhall", "Ярославів", "Yaroslaviv", "on-the-wings-of-love-poster")
        for prefix, lang, _, _, sales in LANGUAGES:
            with self.subTest(language=lang):
                doc = Document(ROOT / prefix / SLUG).root
                main = next(doc.find("main"))
                self.assert_archive_actions(doc, lang)
                for old in stale:
                    self.assertNotIn(old, text(main))
                    for node in main.find():
                        self.assertFalse(any(old in str(value) for value in node.attrs.values()), old)
                self.assertFalse(list(main.find(cls="status-pending")))
                statuses = list(main.find(cls="status"))
                self.assertEqual(statuses, [])
                self.assert_fresh_themed_poster(next(doc.find("section", cls="c-hero")))
                header = next(n for n in doc.find("header") if list(n.find("nav")))
                self.assertEqual([(a.attrs.get("href"), a.attrs.get("target"), a.attrs.get("rel"))
                                  for a in header.find("a", cls="btn-acc")],
                                 [(f"/{prefix}concerts/{CURRENT_CONCERT}", None, None)] * 2)

    def test_listing_retains_october_24_in_archive_without_archived_sales(self):
        for prefix, lang, title, venue, _ in LANGUAGES:
            with self.subTest(language=lang):
                listing = Document(ROOT / prefix / "concerts.html").root
                upcoming = list(listing.find('article', cls='upc'))
                self.assertEqual(len(upcoming), 1, "Only the announced concert is upcoming")
                self.assertIn(f"/{prefix}concerts/{CURRENT_CONCERT}", links(upcoming[0]))
                self.assertNotIn(f"/{prefix}{SLUG}", links(upcoming[0]))
                archive = section(listing, "archive")
                route = f"/{prefix}{SLUG}"
                archive_links = [href for href in links(archive) if "/concerts/" in href]
                self.assertTrue(archive_links)
                self.assertIn(route, archive_links)
                self.assertIn(f"/{prefix}concerts/towards-the-stars-29112026.html", archive_links)
                self.assertIn(title, text(archive))
                self.assertIn("24.10", text(archive))
                self.assertFalse(ticket_links(archive), "Archived concerts must not advertise ticket sales")
                home = Document(ROOT / prefix / "index.html").root
                self.assertEqual(ticket_links(next(home.find("main"))),
                                 [f"https://eventmate.app/events/share/koncert-klasicnoi-muziki-novoricna-fantazia?locale={lang}"])

    def test_performer_layouts_css_keeps_desktop_and_mobile_distinct(self):
        css_text = (ROOT / "assets" / "performer-layouts.css").read_text(encoding="utf-8")
        clean_css = css_text.replace(" ", "")
        self.assertIn("@media(min-width:901px)", clean_css,
                      "Desktop-only performer layouts (including :has(...) 2-principal centering) must be scoped to min-width: 901px")
        # Ensure :has() selector is inside the desktop media query block, not unscoped
        desktop_part = clean_css.split("@media(min-width:901px)")[1].split("@media(max-width:900px)")[0]
        self.assertIn(":has(>div:nth-child(2):last-child)", desktop_part,
                      "The :has() rule for 2 principals must be within the desktop media query")
        # Ensure all pages referencing performer-layouts.css share the exact same version query
        versions = set()
        for prefix, _ in (("", "uk"), ("en/", "en")):
            for rel in (SLUG, "concerts/on-the-wings-of-love-25102026.html", "concerts/on-the-wings-of-love.html"):
                path = ROOT / prefix / rel
                m = re.search(r'performer-layouts\.css\?v=(\d+)', path.read_text(encoding="utf-8"))
                self.assertIsNotNone(m, f"Missing performer-layouts.css version in {path}")
                versions.add(m.group(1))
        self.assertEqual(len(versions), 1, f"All pages referencing performer-layouts.css must use the same version, got {versions}")


if __name__ == "__main__":
    unittest.main()
