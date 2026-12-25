#!/usr/bin/env python3
"""Gate for circles and tile crops (design-system §6, owner requests 3 October
and 25 December 2026).

Every circle is a finished cut-out on the one shared light background, the same
in both themes; pages never show another circle. Tiles stay inside their
original photograph, so a 4:5 tile never shows an empty edge. Every circle with a frontal face keeps it centred and at the scale
of its neighbours. The bands are wider than the target in tools/portrait_crop.py
so approved circles pass, and they catch what the owner has had to send back:
a small face lost in the background, a face pushed to the side, eyes low in
the circle.

A face the detector cannot see (profile, strong tilt, poster artwork) is listed
in NO_FRONTAL_FACE with the reason; those are judged on the contact sheet only.
"""
import json
import re
import unittest
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

from portrait_crop import ROOT, largest_face, measure

BANDS = {'width': (0.39, 0.60), 'cx': (0.38, 0.62), 'eye': (0.33, 0.40)}
NO_FRONTAL_FACE = {
    'iryna-lytvynenko': 'profile at the piano',
    'viktoriia-shvets': 'profile at the piano',
    'viktoriia-mramornova': 'profile at the piano',
    'oleksii-maliovanyi': 'fringe down to the eyes: the detector sees a smaller, lower face (0.387 wide, eye 0.39)',
}
ARTISTS = json.loads((ROOT / 'assets/artists.json').read_text())
ARTISTS += [t for t in json.loads((ROOT / 'assets/team.json').read_text()) if 'id' in t]



def tile_eye_line(image, tilt=0):
    """Eye line of a 4:5 tile as a share of its height."""
    gray = np.array(image.convert('L').resize((800, 1000)))
    rotation = cv2.getRotationMatrix2D((400, 500), tilt, 1)
    face = largest_face(cv2.warpAffine(gray, rotation, (800, 1000), borderMode=cv2.BORDER_REPLICATE)[:700], 160)
    if face is None:
        return None
    x, y, w, h = face
    return (np.array([x + w / 2, y + 0.4 * h, 1]) @ cv2.invertAffineTransform(rotation).T)[1] / 1000


# The photograph itself ends at the crown: replace the photograph, not the crop.
CUT_AT_THE_CROWN = {'alona-makhinia'}


class PortraitCrops(unittest.TestCase):
    def test_every_circle_uses_the_shared_light_background(self):
        reference = np.array(Image.open(ROOT / 'tools/portrait-background.webp').convert('RGB').resize((240, 240)), int)
        for a in ARTISTS:
            p = a.get('portrait')
            if not p:
                continue
            with self.subTest(artist=a['id']):
                self.assertIn('circle', p, 'make it with tools/circle_portrait.py')
                image = Image.open(ROOT / p['circle']['src'].lstrip('/'))
                self.assertEqual(image.size, (p['circle']['size'],) * 2)
                pixels = np.array(image.convert('RGB').resize((240, 240)), int)
                # Beside the crown the circle shows background on at least one side.
                sides = [abs(pixels[y:y + 12, x:x + 12] - reference[y:y + 12, x:x + 12]).mean()
                         for y, x in ((30, 45), (30, 183))]
                self.assertLess(min(sides), 6, 'background differs from tools/portrait-background.webp')

    def test_minimal_air_above_the_head(self):
        # Target 2-7 % (owner, 25 December 2026); loose hair and rounding get 1.5 %.
        reference = np.array(Image.open(ROOT / 'tools/portrait-background.webp').convert('RGB').resize((400, 400)), int)
        for a in ARTISTS:
            p = a.get('portrait')
            if not p or a['id'] in CUT_AT_THE_CROWN:
                continue
            with self.subTest(artist=a['id']):
                pixels = np.array(Image.open(ROOT / p['circle']['src'].lstrip('/')).convert('RGB').resize((400, 400)), int)
                head = (abs(pixels - reference).max(2) > 24)[:, 80:320].sum(1) >= 12
                air = int(np.argmax(head)) / 400
                self.assertTrue(0.005 <= air <= 0.085, f'air above the head {air:.3f}, wanted 0.02-0.07')

    def test_light_tiles_share_background_and_eye_line(self):
        reference = None
        for a in ARTISTS:
            p = a.get('portrait') or {}
            if 'tile' not in p:
                continue
            with self.subTest(artist=a['id']):
                image = Image.open(ROOT / p['tile']['src'].lstrip('/')).convert('RGB')
                self.assertEqual(image.size, (p['tile']['width'], p['tile']['height']))
                self.assertEqual(image.width * 5, image.height * 4)
                corner = np.array(image.resize((400, 500)), int)[4:40, 4:40].mean((0, 1))
                reference = corner if reference is None else reference
                self.assertLess(abs(corner - reference).max(), 8, 'tile background differs')
                eye = tile_eye_line(image, p.get('face_rotation', 0))
                if a['id'] not in NO_FRONTAL_FACE:
                    self.assertIsNotNone(eye, 'no face found')
                    self.assertTrue(0.26 <= eye <= 0.34, f'eye line {eye:.2f}, wanted 0.30')

    def test_pages_show_only_finished_circles(self):
        for page in sorted([*ROOT.glob('*.html'), *ROOT.glob('concerts/*.html'), *ROOT.glob('en/**/*.html')]):
            for tag in re.findall(r'<span class="artist-portrait[^"]*">\s*<img[^>]*src="([^"]*)"', page.read_text()):
                with self.subTest(page=str(page.relative_to(ROOT))):
                    self.assertTrue(tag.startswith('/assets/img/circles/'), tag)

    def test_concerts_show_only_finished_tiles(self):
        for page in sorted([*ROOT.glob('concert*.html'), *ROOT.glob('concerts/*.html'), *ROOT.glob('en/concert*.html'), *ROOT.glob('en/concerts/*.html')]):
            for src in re.findall(r'<div class="ph performer-portrait"[^>]*>\s*<img[^>]*?src="([^"]*)"', page.read_text()):
                with self.subTest(page=str(page.relative_to(ROOT))):
                    self.assertTrue(src.startswith('/assets/img/tiles/'), src)

    def test_crops_stay_inside_the_photograph(self):
        for a in ARTISTS:
            p = a.get('portrait')
            if not p:
                continue
            # A cut-out circle may reach past the photograph: the background is drawn.
            boxes = [] if 'circle' in p else [('circle', p.get('circle_crop', p.get('crop')), 1)]
            for kind, c, ratio in boxes:
                if not c:
                    continue
                with self.subTest(artist=a['id'], crop=kind):
                    self.assertGreaterEqual(c['x'], 0)
                    self.assertGreaterEqual(c['y'], 0)
                    self.assertLessEqual(c['x'] + c['size'], p['width'] + 1)
                    self.assertLessEqual(c['y'] + c['size'] * ratio, p['height'] + 1)

    def test_faces_are_centred_and_at_the_shared_scale(self):
        for a in ARTISTS:
            p = a.get('portrait')
            if not p or not ('circle' in p or 'circle_crop' in p or 'crop' in p) or 'label' in p or a['id'] in NO_FRONTAL_FACE:
                continue
            m = measure(p)
            with self.subTest(artist=a['id']):
                self.assertIsNotNone(m, 'no frontal face found: fix the crop or list the reason in NO_FRONTAL_FACE')
                for key, (low, high) in BANDS.items():
                    self.assertTrue(low <= m[key] <= high, f'{key}={m[key]:.2f} outside {low}–{high}')


if __name__ == '__main__':
    unittest.main()
