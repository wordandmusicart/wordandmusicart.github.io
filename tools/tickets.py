#!/usr/bin/env python3
"""Sync the header ticket buttons with the current concert in each language."""
import argparse
import re
import sys
from urllib.parse import urlsplit

from check_seo import ROOT, canonical_url, public_pages

PROFILE = 'https://eventmate.app/users/share/wordmusic'
# Owner decision 14.12.2026: while the current concert has no Eventmate sale yet,
# the header «Квитки»/«Tickets» opens the word&music profile on Eventmate.
SALE = re.compile(r'https://eventmate\.app/events/share/')
BUTTON = re.compile(r'(<a class="btn btn-acc(?: mobile-ticket)?") href="[^"]*"(?: target="_blank" rel="noopener")?>')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    errors = []
    for page in public_pages():
        prefix = 'en/' if page.relative_to(ROOT).parts[0] == 'en' else ''
        current = ROOT / prefix / 'concert.html'
        if SALE.search(current.read_text()):
            attrs = f'href="{urlsplit(canonical_url(current)).path}"'
        else:
            locale = 'en' if prefix else 'uk'
            attrs = f'href="{PROFILE}?locale={locale}" target="_blank" rel="noopener"'
        source = page.read_text()
        updated, count = BUTTON.subn(lambda match: f'{match[1]} {attrs}>', source)
        if count != 2:
            errors.append(f'{page.relative_to(ROOT)}: expected desktop and mobile header ticket buttons')
        elif updated != source:
            if args.check:
                errors.append(f'{page.relative_to(ROOT)}: run tools/tickets.py to update header links')
            else:
                page.write_text(updated)
    if errors:
        sys.exit('\n'.join(errors))
    print('header ticket links ok')


if __name__ == '__main__':
    main()
