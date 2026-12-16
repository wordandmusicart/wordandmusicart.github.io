#!/usr/bin/env python3
"""Structural acceptance gates for docs/landing-artists.md (stdlib only).

Behaviour, responsive layout and portrait identity still require browser/source
review; these checks deliberately do not assert CSS values or JS implementation.
"""
import json
import os
import unittest
import xml.etree.ElementTree as ET
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(os.environ.get("SITE_ROOT", Path(__file__).resolve().parents[1]))
ORIGIN = "https://wordandmusic.art"
CURRENT_CONCERT = "new-year-fantasy-27122026.html"
ANNOUNCED_CONCERTS = {"on-the-wings-of-love-24102026.html", "towards-the-stars-29112026.html", CURRENT_CONCERT}
# Owner decision 14.12.2026: while the current concert has no Eventmate sale,
# the header «Квитки»/«Tickets» opens the word&music Eventmate profile.
TICKETS_PROFILE = "https://eventmate.app/users/share/wordmusic"
# Eventmate sale for the current 27.12.2026 concert (owner, 16.12.2026).
CURRENT_TICKET = "https://eventmate.app/events/share/koncert-klasicnoi-muziki-novoricna-fantazia"
ACTIVE_TICKET_PAGES = {prefix + name for prefix in ("", "en/")
                       for name in ("index.html", "concerts.html", "concert.html", "concerts/" + CURRENT_CONCERT)}
ACTIVE_CONCERT_PAGES = {prefix + name for prefix in ("", "en/")
                        for name in ("concert.html", "concerts/" + CURRENT_CONCERT)}
CONCERT_ALIASES = {"on-the-wings-of-love-25102026.html"}
CONCERT_ONLY_ARTISTS = {"miao-xinyue", "den-yatsziuen", "anna-bielanova", "taras-kapran", "nykyta-naumov"}
DIRECTORY_GROUPS = (("vocal", "voices"), ("music", "musicians"), ("author", "author"))
VOID = set("area base br col embed hr img input link meta param source track wbr".split())


class Node:
    def __init__(self, tag, attrs=(), parent=None):
        self.tag, self.attrs, self.parent = tag, dict(attrs), parent
        self.children = []

    def find(self, tag=None, cls=None):
        for child in self.children:
            if isinstance(child, Node):
                if (tag is None or child.tag == tag) and (cls is None or cls in child.attrs.get("class", "").split()):
                    yield child
                yield from child.find(tag, cls)

    def text(self):
        return " ".join(child.text() if isinstance(child, Node) else child for child in self.children)


class Document(HTMLParser):
    def __init__(self, path):
        super().__init__(convert_charrefs=True)
        self.root = Node("document")
        self.current = self.root
        self.feed(path.read_text(encoding="utf-8"))

    def handle_starttag(self, tag, attrs):
        node = Node(tag, attrs, self.current)
        self.current.children.append(node)
        if tag not in VOID:
            self.current = node

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in VOID:
            self.handle_endtag(tag)

    def handle_endtag(self, tag):
        node = self.current
        while node.parent is not None:
            if node.tag == tag:
                self.current = node.parent
                return
            node = node.parent

    def handle_data(self, data):
        self.current.children.append(data)


def links(node):
    return [a.attrs.get("href", "") for a in node.find("a")]


def primary_links(nav):
    """A mobile dropdown may also contain language and ticket controls."""
    result = []
    for anchor in nav.find("a"):
        if "mobile-ticket" in anchor.attrs.get("class", "").split():
            continue
        ancestor = anchor.parent
        in_language_control = False
        while ancestor is not nav and ancestor is not None:
            if "lang" in ancestor.attrs.get("class", "").split():
                in_language_control = True
            ancestor = ancestor.parent
        if not in_language_control:
            result.append(anchor)
    return result


def normalized_name(value):
    return " ".join(value.translate(str.maketrans({"’": "'", "ʼ": "'", "`": "'"})).split())


def public_pages():
    return sorted(set(ROOT.glob("*.html")) | set((ROOT / "en").rglob("*.html"))
                  | set((ROOT / "concerts").glob("*.html")) | set((ROOT / "photo").glob("*.html")))


class LandingArtistsAcceptance(unittest.TestCase):
    def test_public_footers_have_three_accessible_theme_choices(self):
        for path in public_pages():
            with self.subTest(page=str(path.relative_to(ROOT))):
                doc = Document(path).root
                footers = list(doc.find("footer"))
                self.assertEqual(len(footers), 1)
                controls = [node for node in footers[0].find("button") if "data-theme-mode" in node.attrs]
                self.assertEqual([node.attrs.get("data-theme-mode") for node in controls], ["auto", "light", "dark"])
                for control in controls:
                    self.assertTrue(control.attrs.get("aria-label") or control.text().strip(), "Theme buttons need accessible names")
                    self.assertEqual(control.attrs.get("aria-pressed"), str(control.attrs["data-theme-mode"] == "auto").lower())
                self.assertTrue(any(urlsplit(href).path.endswith("/privacy.html") for href in links(footers[0])), "Theme controls must share the footer with Privacy")

    def test_artist_records_are_bilingual_source_backed_and_preserved(self):
        data_path = ROOT / "assets/artists.json"
        self.assertTrue(data_path.is_file(), "The artist evidence register must exist")
        records = json.loads(data_path.read_text(encoding="utf-8"))
        self.assertIsInstance(records, list)
        self.assertTrue(records)
        ids = [record.get("id") for record in records]
        self.assertTrue(all(isinstance(value, str) and value for value in ids))
        self.assertEqual(len(ids), len(set(ids)), "Artist identities must be unique")
        archive_names = set()
        for path in sorted((ROOT / "concerts").glob("*.html")):
            if path.name in ANNOUNCED_CONCERTS | CONCERT_ALIASES:
                continue
            for people in Document(path).root.find(cls="people"):
                archive_names.update(normalized_name(name.text()) for name in people.find("h3"))
        self.assertTrue(archive_names, "The archive must provide a performer evidence baseline")
        manifest_names = {normalized_name(record.get("name", {}).get("uk", "")) for record in records}
        self.assertFalse(archive_names - manifest_names,
                         f"Archive performers omitted: {sorted(archive_names - manifest_names)}")
        author = [r for r in records if normalized_name(r.get("name", {}).get("uk", "")) == "Геннадій Таранюк"]
        self.assertEqual(len(author), 1, "Include the project author once")
        self.assertEqual(author[0].get("group"), "author")
        for record in records:
            with self.subTest(artist=record.get("id")):
                for field in ("name", "role"):
                    for language in ("uk", "en"):
                        value = record.get(field, {}).get(language)
                        self.assertTrue(isinstance(value, str) and value.strip(), f"Missing {field}.{language}")
                self.assertIn(record.get("group"), {group for group, _ in DIRECTORY_GROUPS})
                if "directory_visible" in record:
                    self.assertIsInstance(record["directory_visible"], bool)
                sources = record.get("sources")
                self.assertIsInstance(sources, list)
                self.assertTrue(sources, "Every identity/role requires an archive source")
                for source in sources:
                    parsed = urlsplit(source)
                    self.assertFalse(parsed.scheme or parsed.netloc)
                    # The register stores site-relative URLs, with or without
                    # a leading slash; both resolve from the public site root.
                    route = "/" + parsed.path.lstrip("/")
                    self.assertNotIn("..", Path(route).parts)
                    self.assertTrue(route == "/video.html" or route == "/concert.html" or route.startswith("/concerts/"))
                    source_path = ROOT / route.lstrip("/")
                    self.assertTrue(source_path.is_file(), f"Source route does not exist: {source}")
                    if parsed.fragment:
                        source_doc = Document(source_path).root
                        self.assertTrue(any(node.attrs.get("id") == parsed.fragment for node in source_doc.find()), f"Source fragment does not exist: {source}")
                portrait = record.get("portrait")
                if portrait is not None:
                    self.assertIsInstance(portrait, dict)
                    self.assertTrue(portrait.get("source"), "A portrait requires explicit image attribution")
                    src = portrait.get("src", "")
                    self.assertTrue(src.startswith("/"), "Portrait must use a preserved local asset")
                    self.assertTrue((ROOT / src.lstrip("/")).is_file(), f"Missing portrait asset: {src}")

    def test_directory_renders_only_visible_records_in_source_order_with_group_counts(self):
        records = json.loads((ROOT / "assets/artists.json").read_text(encoding="utf-8"))
        for language, prefix in (("uk", ""), ("en", "en/")):
            with self.subTest(language=language):
                path = ROOT / prefix / "artists.html"
                doc = Document(path).root
                groups = list(doc.find("section", cls="artist-group"))
                self.assertEqual([group.attrs.get("id") for group in groups],
                                 [anchor for _, anchor in DIRECTORY_GROUPS])
                expected_order = []
                for section, (group, anchor) in zip(groups, DIRECTORY_GROUPS):
                    visible = [record for record in records if record["group"] == group
                               and record.get("directory_visible", True)]
                    expected_ids = [record["id"] for record in visible]
                    expected_order.extend(expected_ids)
                    rows = list(section.find("article", cls="artist-row"))
                    self.assertEqual([row.attrs.get("id") for row in rows], expected_ids,
                                     f"{anchor}: render exactly the visible identities in manifest order")
                    self.assertEqual([row.attrs.get("data-artist") for row in rows], expected_ids)
                    headings = list(section.find(cls="artist-group-heading"))
                    self.assertEqual(len(headings), 1)
                    counts = list(headings[0].find("span", cls="meta"))
                    self.assertEqual([count.text().strip() for count in counts], [str(len(visible))])
                    for record, row in zip(visible, rows):
                        for field in ("name", "role"):
                            self.assertIn(record[field][language], row.text(),
                                          f"{record['id']}: {field}.{language} must appear in its directory row")
                self.assertEqual([row.attrs.get("id") for row in doc.find("article", cls="artist-row")],
                                 expected_order, "No additional directory rows outside the groups")
                raw_html = path.read_text(encoding="utf-8")
                for record in records:
                    if not record.get("directory_visible", True):
                        self.assertNotIn(record["id"], raw_html, "Concert-only IDs must be absent from directory HTML")
                        self.assertNotIn(normalized_name(record["name"][language]), normalized_name(doc.text()),
                                         "Concert-only names must be absent from the directory")

    def test_requested_concert_only_artists_remain_in_manifest_and_bilingual_concert_sources(self):
        records = json.loads((ROOT / "assets/artists.json").read_text(encoding="utf-8"))
        by_id = {record["id"]: record for record in records}
        self.assertTrue(CONCERT_ONLY_ARTISTS <= by_id.keys(), "Preserve all five artist records")
        self.assertEqual({record["id"] for record in records if record.get("directory_visible") is False},
                         CONCERT_ONLY_ARTISTS, "Hide exactly the five identities requested by the owner")
        for identity in sorted(CONCERT_ONLY_ARTISTS):
            with self.subTest(artist=identity):
                record = by_id[identity]
                self.assertIs(record.get("directory_visible"), False)
                concert_sources = [urlsplit(source).path.lstrip("/") for source in record["sources"]
                                   if urlsplit(source).path.lstrip("/").startswith("concerts/")]
                self.assertTrue(concert_sources, "Concert-only artists must retain their concert evidence")
                for source in concert_sources:
                    for language, prefix in (("uk", ""), ("en", "en/")):
                        source_path = ROOT / prefix / source
                        self.assertTrue(source_path.is_file(), f"Missing preserved concert source: {source_path}")
                        self.assertIn(normalized_name(record["name"][language]),
                                      normalized_name(Document(source_path).root.text()),
                                      f"{identity} must remain in {prefix}{source}")

    def test_home_has_six_ordered_scenes_and_footer_in_contacts(self):
        for prefix in ("", "en/"):
            with self.subTest(language=prefix or "uk"):
                doc = Document(ROOT / prefix / "index.html").root
                scenes = list(doc.find(cls="home-scene"))
                self.assertEqual([s.attrs.get("id") for s in scenes],
                                 ["intro", "about", "past-concerts", "media", "locations", "contacts"])
                self.assertEqual(len(list(scenes[-1].find("footer"))), 1,
                                 "The footer must belong to the last scene")
                self.assertFalse(any(n.attrs.get("id") == "repertoire" for n in doc.find()))
                self.assertFalse(any(urlsplit(href).fragment == "repertoire" for href in links(doc)))

    def test_home_locations_have_five_official_venues_and_localized_heading(self):
        common_links = {"https://library.gov.ua/", "https://www.actorhall.com/",
                        "https://sofiia-kyivska.ua/"}
        for prefix, heading, tauvers, manor in (
            ("", "Локації", "https://www.tauvers-gallery.com/ua",
             "https://kyivhistorymuseum.org.ua/branch/sadyba-na-kudriavtsi/"),
            ("en/", "Venues", "https://www.tauvers-gallery.com/en",
             "https://kyivhistorymuseum.org.ua/en/branch/manor-house-on-kudryavka/"),
        ):
            with self.subTest(language=prefix or "uk"):
                doc = Document(ROOT / prefix / "index.html").root
                locations = [node for node in doc.find("section") if node.attrs.get("id") == "locations"]
                self.assertEqual(len(locations), 1)
                location = locations[0]
                self.assertEqual([node.text().strip() for node in location.find("h2")], [heading])
                anchors = list(location.find("a"))
                self.assertEqual(len(anchors), 5, "Locations must contain only the five venue links")
                self.assertEqual(set(links(location)), common_links | {tauvers, manor})
                for anchor in anchors:
                    self.assertTrue(anchor.text().strip(), "Every venue mark needs an accessible venue name")
                    marks = list(anchor.find("img"))
                    self.assertEqual(len(marks), 1, "Every venue link needs one official mark")
                    src = marks[0].attrs.get("src", "")
                    self.assertTrue(src.startswith("/assets/venues/"))
                    self.assertTrue((ROOT / src.lstrip("/")).is_file(), f"Missing venue mark: {src}")
                self.assertNotIn("Кирило Русанівський", location.text())
                self.assertNotIn("Kyrylo Rusanivsky", location.text())

    def test_team_page_lists_the_owner_approved_people(self):
        artists = {record["id"]: record for record in json.loads((ROOT / "assets/artists.json").read_text())}
        expected = {
            "uk": [("Кирило Русанівський", "Арт-директор · Фото та відео"), ("Альона Махіня", "Менеджер з партнерств")],
            "en": [("Kyrylo Rusanivsky", "Art Director · Photo and Video"), ("Alona Makhinia", "Partnerships Manager")],
        }
        for lang, prefix, heading in (("uk", "", "Команда"), ("en", "en/", "Team")):
            with self.subTest(language=lang):
                doc = Document(ROOT / prefix / "team.html").root
                self.assertEqual([node.text().strip() for node in doc.find("h1")], [heading])
                rows = list(doc.find(cls="artist-row"))
                found = [(next(iter(row.find("h2"))).text().strip(), next(iter(row.find("p"))).text().strip())
                         for row in rows]
                performers = [(artists[i]["name"][lang], artists[i]["role"][lang])
                              for i in ("anzhelina-shvachka", "liliia-hrevtsova", "hennadii-taraniuk")]
                self.assertEqual(found, performers + expected[lang])
                images = [next(iter(row.find("img"))) for row in rows]
                self.assertEqual([i.attrs.get("alt") for i in images], [name for name, _ in found])
                for image in images:
                    self.assertTrue((ROOT / image.attrs["src"].lstrip("/")).is_file())
                home = Document(ROOT / prefix / "index.html").root
                self.assertFalse(any(n.attrs.get("id") == "team" for n in home.find()),
                                 "The team lives on its own page, not on the home page")

    def test_existing_gallery_photographer_names_link_to_his_site(self):
        galleries = ("autumn-rendezvous", "roads-of-love", "stabat-mater", "winter-extravaganza")
        for prefix, name in (("", "Кирило Русанівський"), ("en/", "Kyrylo Rusanivsky")):
            for gallery in galleries:
                with self.subTest(page=f"{prefix}photo/{gallery}.html"):
                    doc = Document(ROOT / prefix / "photo" / f"{gallery}.html").root
                    credits = [anchor for header in doc.find(cls="list-head")
                               for anchor in header.find("a") if anchor.text().strip() == name]
                    self.assertEqual(len(credits), 1, "Link the existing credited name exactly once")
                    self.assertEqual(credits[0].attrs.get("href"), "https://rusanivsky.com/")

    def test_home_preserves_media_access(self):
        for prefix, locale in (("", "uk"), ("en/", "en")):
            with self.subTest(language=locale):
                doc = Document(ROOT / prefix / "index.html").root
                scenes = {n.attrs.get("id"): n for n in doc.find(cls="home-scene")}
                self.assertIn("intro", scenes)
                asides = list(scenes["intro"].find("aside"))
                self.assertEqual(len(asides), 1, "The intro announces the current concert")
                self.assertIn(f"/{prefix}concerts/{CURRENT_CONCERT}", links(asides[0]))
                self.assertIn("media", scenes)
                self.assertIn(f"/{prefix}photo.html", links(scenes["media"]))
                self.assertIn(f"/{prefix}video.html", links(scenes["media"]))

    def test_public_pages_only_link_active_current_concert_ticket_sales(self):
        for path in public_pages():
            rel = path.relative_to(ROOT).as_posix()
            locale = "en" if rel.startswith("en/") else "uk"
            expected_ticket = f"{CURRENT_TICKET}?locale={locale}"
            with self.subTest(page=rel):
                doc = Document(path).root
                eventmate_links = [a.attrs.get("href", "") for a in doc.find("a")
                                   if urlsplit(a.attrs.get("href", "")).hostname == "eventmate.app"]
                if rel in ACTIVE_TICKET_PAGES:
                    self.assertTrue(eventmate_links, f"{rel} must link to the active Eventmate sale")
                    self.assertEqual(set(eventmate_links), {expected_ticket},
                                     f"{rel} must only link to the current concert Eventmate sale with ?locale={locale}")
                else:
                    self.assertFalse(eventmate_links, f"{rel} must not link to Eventmate")
                sticky = list(doc.find(cls="sticky-buy"))
                subnav_links = [href for nav in doc.find(cls="subnav") for r in nav.find(cls="r") for href in links(r)]
                if rel in ACTIVE_CONCERT_PAGES:
                    self.assertEqual(len(sticky), 1, f"{rel} must have .sticky-buy")
                    self.assertEqual(links(sticky[0]), [expected_ticket])
                    self.assertEqual(subnav_links, [expected_ticket], f"{rel} must have .subnav .r ticket CTA")
                else:
                    self.assertFalse(sticky, f"{rel} must not have .sticky-buy")
                    self.assertFalse(subnav_links, f"{rel} must not have .subnav .r ticket CTA")
                for status in doc.find(cls="status"):
                    self.assertNotIn('status-pending', status.attrs.get('class', '').split(),
                                     f"{rel} must not show pending status once sales are open")

    def test_every_public_header_has_ordered_navigation_and_controls(self):
        self.assertGreater(len(public_pages()), 2)
        for path in public_pages():
            with self.subTest(page=str(path.relative_to(ROOT))):
                doc = Document(path).root
                # A section may have its own semantic header. The site header
                # is the one containing the primary navigation.
                headers = [node for node in doc.find("header")
                           if any(nav.attrs.get("id") == "nav" for nav in node.find("nav"))]
                self.assertEqual(len(headers), 1)
                header = headers[0]
                primary = list(header.find("nav"))
                self.assertEqual(len(primary), 1)
                prefix = "en/" if path.relative_to(ROOT).parts[0] == "en" else ""
                navigation_links = primary_links(primary[0])
                hrefs = [a.attrs.get("href", "") for a in navigation_links]
                self.assertEqual(hrefs[:4], [f"/{prefix}{name}.html" for name in ("concerts", "artists", "photo", "video")])
                self.assertEqual(hrefs[5], f"/{prefix}team.html")
                self.assertEqual([urlsplit(href).fragment for href in (hrefs[4], *hrefs[6:])], ["about", "contacts"])
                self.assertFalse(any(urlsplit(href).fragment == "repertoire" for href in links(header)))
                self.assertTrue(list(header.find(cls="lang")), "Language choice must remain in header")
                tickets = list(header.find("a", cls="btn-acc"))
                self.assertEqual([a.attrs.get("href") for a in tickets], [f"/{prefix}concerts/{CURRENT_CONCERT}"] * 2)
                for ticket in tickets:
                    self.assertIsNone(ticket.attrs.get("target"))
                    self.assertIsNone(ticket.attrs.get("rel"))
                route = path.relative_to(ROOT).as_posix()
                leaf = path.name
                expected = leaf.removesuffix(".html") if leaf in {"artists.html", "concerts.html", "photo.html", "video.html", "team.html"} else None
                current = [a.attrs.get("href") for a in navigation_links if a.attrs.get("aria-current", "false") != "false"]
                if expected:
                    self.assertEqual(current, [f"/{prefix}{expected}.html"])
                    selected = next(a for a in navigation_links if a.attrs.get("href") == current[0])
                    self.assertEqual(selected.attrs.get("aria-current"), "page")
                elif leaf == "concert.html" or "/concerts/" in "/" + route:
                    self.assertTrue(not current or current == [f"/{prefix}concerts.html"])
                elif "/photo/" in "/" + route:
                    self.assertTrue(not current or current == [f"/{prefix}photo.html"])
                else:
                    self.assertEqual(current, [], "Home/privacy must not mark another page current")

    def test_artist_routes_have_paired_metadata_language_links_and_sitemap(self):
        sitemap = ET.parse(ROOT / "sitemap.xml")
        urls = {n.text for n in sitemap.iter("{http://www.sitemaps.org/schemas/sitemap/0.9}loc")}
        for prefix, language, twin in (("", "uk", "/en/artists.html"), ("en/", "en", "/artists.html")):
            with self.subTest(language=language):
                path = ROOT / prefix / "artists.html"
                self.assertTrue(path.is_file(), f"Missing public artist route: {path.relative_to(ROOT)}")
                doc = Document(path).root
                self.assertEqual(next(doc.find("html")).attrs.get("lang"), language)
                metadata = list(doc.find("link"))
                canonical = [n.attrs.get("href") for n in metadata if n.attrs.get("rel") == "canonical"]
                self.assertEqual(canonical, [f"{ORIGIN}/{prefix}artists.html"])
                alternatives = {n.attrs.get("hreflang"): n.attrs.get("href") for n in metadata if n.attrs.get("rel") == "alternate"}
                self.assertEqual(alternatives.get("uk"), f"{ORIGIN}/artists.html")
                self.assertEqual(alternatives.get("en"), f"{ORIGIN}/en/artists.html")
                self.assertIn(canonical[0], urls)
                language_control = next(doc.find(cls="lang"), None)
                self.assertIsNotNone(language_control)
                self.assertIn(twin, links(language_control))
                self.assertTrue(list(doc.find("h1")), "Artists page must be indexable without JavaScript")


if __name__ == "__main__":
    unittest.main()
