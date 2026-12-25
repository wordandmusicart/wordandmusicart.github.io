#!/usr/bin/env python3
"""Make a published 4:5 performer tile from a cut-out (design-system §6).

    python3 tools/tile_portrait.py <id> cutout.png [--eye Y] [--cx X] [--width W]

The cut-out is a transparent PNG from Photoshop: Remove Background, then
Enhance edge. The eye line lands on 0.30 of the height and heads share one
scale. The tile gets narrower when the photograph ends inside it, so a cut
sleeve never hangs in the air.

--eye / --cx: eye line and head centre in cut-out pixels, when the detector
does not see the face. --width: tile width in cut-out pixels, for the same case.
Writes assets/img/tiles/<id>.webp (+ -600). Then set `portrait.tile` in
assets/artists.json to the printed value and run sync_programme_portraits.py.

Needs pillow and opencv-python-headless.
"""
import argparse
import json

import numpy as np
from PIL import Image, ImageCms

from portrait_crop import ROOT, largest_face

BACKGROUND = ROOT / 'tools/tile-background.webp'
OUT = ROOT / 'assets/img/tiles'
EYE = 0.30
FACE = 0.34  # detected face width / tile width


def framing(cutout, eye=None, cx=None, width=None):
    """Tile (x, y, width) in cut-out pixels; it may extend above the photograph."""
    alpha = np.array(cutout)[..., 3]
    if None in (eye, cx, width):
        flat = Image.new('RGBA', cutout.size, (214, 220, 229, 255))
        flat.alpha_composite(cutout)
        face = largest_face(flat.convert('L'), max(40, min(cutout.size) // 8))
        if face is None:
            raise SystemExit('No frontal face: pass --eye, --cx and --width')
        x, y, w, h = face
        eye = y + 0.4 * h if eye is None else eye
        cx = x + w / 2 if cx is None else cx
        width = w / FACE if width is None else width
    height_px, width_px = alpha.shape
    # First row where the subject touches the left / right edge of the photograph.
    edges = [np.flatnonzero(column.max(1) > 60) for column in (alpha[:, :3], alpha[:, -3:])]
    left, right = (rows[0] if len(rows) else np.inf for rows in edges)
    smallest = width * 0.5
    while width > smallest:
        y = eye - EYE * 1.25 * width
        bottom = y + 1.25 * width
        for shift in sorted(np.linspace(-0.06, 0.06, 13), key=abs):
            x = cx - width / 2 + shift * width
            if (bottom <= height_px + 1 and (x >= -1 or left >= bottom)
                    and (x + width <= width_px + 1 or right >= bottom)):
                return x, y, width
        width *= 0.99
    raise SystemExit('The photograph is too tight for a 4:5 tile')


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('id')
    parser.add_argument('cutout')
    parser.add_argument('--eye', type=float)
    parser.add_argument('--cx', type=float)
    parser.add_argument('--width', type=float)
    args = parser.parse_args()
    cutout = Image.open(args.cutout).convert('RGBA')
    x, y, width = framing(cutout, args.eye, args.cx, args.width)
    side = min(1200, round(width)) // 4 * 4  # never enlarge the photograph
    size = (side, side * 5 // 4)
    whole = (round(width), round(width * 1.25))
    view = cutout.transform(whole, Image.AFFINE, (1, 0, round(x), 0, 1, round(y))).resize(size, Image.LANCZOS)
    image = Image.open(BACKGROUND).convert('RGBA').resize(size, Image.LANCZOS)
    image.alpha_composite(view)
    image = image.convert('RGB')
    icc = ImageCms.ImageCmsProfile(ImageCms.createProfile('sRGB')).tobytes()
    OUT.mkdir(exist_ok=True)
    image.save(OUT / f'{args.id}.webp', quality=90, method=6, icc_profile=icc)
    if side > 600:
        image.resize((600, 750), Image.LANCZOS).save(OUT / f'{args.id}-600.webp', quality=88, method=6, icc_profile=icc)
    print(json.dumps({'tile': {'src': f'/assets/img/tiles/{args.id}.webp', 'width': size[0], 'height': size[1]}}))


if __name__ == '__main__':
    main()
