#!/usr/bin/env python3
"""Sync every page with the current concert (concert.html) in each language.

- header ticket buttons;
- the assets/concert-rollover.js tag: the concert, its start and the moment it goes to
  the archive: one hour after the start (owner, 27.12.2026), or an exact time in
  <meta name="ticket-sales-end" content="2026-12-27T15:00:00+02:00"> in concert.html;
- the ready archive row (<template id="past-concert-row">) in concerts.html.
"""
import argparse
import re
import sys
from datetime import datetime, timedelta
from urllib.parse import urlsplit

from check_seo import ROOT, canonical_url, public_pages

PROFILE = 'https://eventmate.app/users/share/wordmusic'
# Owner decision 14.12.2026: while the current concert has no Eventmate sale yet,
# the header «Квитки»/«Tickets» opens the word&music profile on Eventmate.
SALE = re.compile(r'https://eventmate\.app/events/share/')
BUTTON = re.compile(r'(<a class="btn btn-acc(?: mobile-ticket)?") href="[^"]*"(?: target="_blank" rel="noopener")?>')

ROLLOVER_VERSION = 2
ROLLOVER = re.compile(r'<script src="/assets/concert-rollover\.js[^>]*></script>\n')
THEME = re.compile(r'<script src="/assets/theme\.js\?v=\d+"></script>\n')
SALES_END = re.compile(r'<meta name="ticket-sales-end" content="([^"]+)">')
ROW = re.compile(r'<template id="past-concert-row">.*?</template>\n', re.S)
ARCHIVE = '<section class="arch" id="archive"'


def schedule():
    """Start and archive moment of the current concert, or None when it has no event data."""
    source = (ROOT / 'concert.html').read_text()
    start = re.search(r'"startDate": "([^"]+)"', source)
    if not start:
        return None
    override = SALES_END.search(source)
    start = datetime.fromisoformat(start[1])
    close = datetime.fromisoformat(override[1]) if override else start + timedelta(hours=1)
    if override and close.date() != start.date():
        sys.exit('concert.html: ticket-sales-end is not on the concert day; remove or update it')
    if start.tzinfo is None or close.tzinfo is None:
        sys.exit('concert.html: concert times need a UTC offset, e.g. +02:00')
    return start, close


def rollover_tag(path, times):
    if not times:
        return ''
    start, close = (moment.isoformat() for moment in times)
    return (f'<script src="/assets/concert-rollover.js?v={ROLLOVER_VERSION}" data-concert="{path}" '
            f'data-start="{start}" data-close="{close}"></script>\n')


def archive_row(prefix, path, times):
    """The concert as it will look in the archive list; the page shows it after the close."""
    if not times:
        return ''
    source = (ROOT / prefix / 'concert.html').read_text()
    home = re.sub(r'<!--.*?-->', '', (ROOT / prefix / 'index.html').read_text(), flags=re.S)
    title = re.search(r'<h1[^>]*>(.*?)</h1>', source, re.S)[1]
    time = re.search(r'<span class="time-range">(.*?)</span>', source)
    venue = re.search(r'<a class="plc"[^>]*>(.*?)</a>', source)
    note = ' · '.join(match[1] for match in (time, venue) if match)
    banner = re.search(rf'<a class="next-banner" href="{re.escape(path)}">(<picture>.*?</picture>)', home, re.S)
    picture = banner[1] if banner else ''
    picture = re.sub(r'sizes="[^"]*"', 'sizes="(max-width:900px) 96px, 144px"', picture)
    picture = re.sub(r' alt="[^"]*"', ' alt="" loading="lazy"', picture)
    label = 'Programme' if prefix else 'Програма'
    link = f'<a href="{path}">{label}</a>' if 'id="program"' in source else ''
    return (f'<template id="past-concert-row"><div class="arow"><div class="th">{picture}</div>'
            f'<span class="meta muted">{times[0]:%d.%m}</span><div><a class="t tem" href="{path}">{title}</a>'
            f'<div class="muted small">{note}</div></div><div class="lk">{link}</div></div></template>\n')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    errors = []
    times = schedule()
    for page in public_pages():
        prefix = 'en/' if page.relative_to(ROOT).parts[0] == 'en' else ''
        current = ROOT / prefix / 'concert.html'
        path = urlsplit(canonical_url(current)).path
        if SALE.search(current.read_text()):
            attrs = f'href="{path}"'
        else:
            locale = 'en' if prefix else 'uk'
            attrs = f'href="{PROFILE}?locale={locale}" target="_blank" rel="noopener"'
        source = page.read_text()
        updated, count = BUTTON.subn(lambda match: f'{match[1]} {attrs}>', source)
        tag = rollover_tag(path, times)
        updated, anchors = THEME.subn(lambda match: match[0] + tag, ROLLOVER.sub('', updated))
        if anchors != 1:
            errors.append(f'{page.relative_to(ROOT)}: expected one theme.js tag for concert-rollover.js')
            continue
        if page == ROOT / prefix / 'concerts.html':
            row = archive_row(prefix, path, times)
            updated = ROW.sub('', updated).replace(ARCHIVE, row + ARCHIVE, 1)
        if count != 2:
            errors.append(f'{page.relative_to(ROOT)}: expected desktop and mobile header ticket buttons')
        elif updated != source:
            if args.check:
                errors.append(f'{page.relative_to(ROOT)}: run tools/tickets.py to update the current concert')
            else:
                page.write_text(updated)
    if errors:
        sys.exit('\n'.join(errors))
    print('current concert on every page ok')


if __name__ == '__main__':
    main()
