#!/usr/bin/env python3
"""Make a published circle from a cut-out (design-system §6).

    python3 tools/circle_portrait.py <id> cutout.png [--eye Y] [--cx X] [--air 0.045]

The cut-out is a transparent PNG from Photoshop: Remove Background, then
Enhance edge. The same light background goes under every circle, in both site
themes and in print. The eye line lands on 0.365 of the circle and the crown
2-7 % below its edge, so all heads in a row share one scale and one line.

--eye / --cx: eye line and head centre in cut-out pixels, when the detector
does not see the face (profile, strong tilt) or picks the wrong centre.
Writes assets/img/circles/<id>.webp (+ -480). Then set `portrait.circle` in
assets/artists.json to the printed value and run build_artists.py,
sync_programme_portraits.py, build_team.py and portrait_sheet.cjs.

Needs pillow and opencv-python-headless.
"""
import argparse
import json

import numpy as np
from PIL import Image

from portrait_crop import ROOT, TARGET, largest_face

BACKGROUND = ROOT / 'tools/portrait-background.webp'
OUT = ROOT / 'assets/img/circles'


def framing(cutout, eye=None, cx=None, air=0.045):
    """Square (x, y, size) in cut-out pixels; it may extend above the photograph."""
    alpha = np.array(cutout)[..., 3]
    if eye is None or cx is None:
        flat = Image.new('RGBA', cutout.size, (214, 220, 229, 255))
        flat.alpha_composite(cutout)
        face = largest_face(flat.convert('L'), max(40, min(cutout.size) // 8))
        if face is None:
            raise SystemExit('No frontal face: pass --eye and --cx')
        x, y, w, h = face
        eye = y + 0.4 * h if eye is None else eye
        cx = x + w / 2 if cx is None else cx
    reach = max(1, round(eye * 0.25))
    column = alpha[:int(eye), max(0, int(cx) - reach):int(cx) + reach] > 128
    crown = int(np.argmax(column.sum(1) > column.shape[1] * 0.1))
    size = (eye - crown) / (TARGET['eye'] - air)
    return cx - size / 2, eye - TARGET['eye'] * size, size


def compose(cutout, box, side):
    x, y, size = box
    background = Image.open(BACKGROUND).convert('RGBA').resize((side, side), Image.LANCZOS)
    whole = round(size)
    view = cutout.transform((whole, whole), Image.AFFINE, (1, 0, round(x), 0, 1, round(y)))
    background.alpha_composite(view.resize((side, side), Image.LANCZOS))
    return background.convert('RGB')


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('id')
    parser.add_argument('cutout')
    parser.add_argument('--eye', type=float)
    parser.add_argument('--cx', type=float)
    parser.add_argument('--air', type=float, default=0.045)
    args = parser.parse_args()
    if not 0.02 <= args.air <= 0.07:
        parser.error('air above the head stays within 0.02-0.07')
    cutout = Image.open(args.cutout).convert('RGBA')
    box = framing(cutout, args.eye, args.cx, args.air)
    side = min(960, round(box[2]))  # never enlarge the photograph
    image = compose(cutout, box, side)
    OUT.mkdir(exist_ok=True)
    image.save(OUT / f'{args.id}.webp', quality=88, method=6)
    if side > 480:
        image.resize((480, 480), Image.LANCZOS).save(OUT / f'{args.id}-480.webp', quality=86, method=6)
    print(json.dumps({'circle': {'src': f'/assets/img/circles/{args.id}.webp', 'size': side}}))


if __name__ == '__main__':
    main()
