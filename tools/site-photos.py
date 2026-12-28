#!/usr/bin/env python3
"""Prepare the 360 site photos for the Explorer.

    python3 tools/site-photos.py <folder of originals> [--width 2048]

Reads equirectangular panoramas (any size, 2:1) whose file name ends in the
capture number, such as IMG_20261223_112407_00_011.jpg or P011.webp, and writes
media/site/<width>/011.webp plus a thumbnail in media/site/thumb/.

This site is public, so every photo passes through here first:
  - captures in LEAVE_OUT show people from the visit and are never written
  - everything below 43 degrees down (camera rig, whoever is holding it) is
    replaced by a soft patch of the surrounding floor
  - REMOVE lists small distant figures and reflections, painted out.
    Boxes are in pixels of a 2048-wide image and are scaled to the output size.
Captures that are in none of the lists below are refused until someone has looked at them.

The Explorer opens the 2048 file first and swaps in the 4096 one. For a larger set,
run with --width 8192, check the result by eye, then set `hi: 8192` in
assets/site-visit.js.
Needs: pip install pillow numpy opencv-python-headless
"""
import argparse, io, re, sys
from pathlib import Path
import cv2
import numpy as np
from PIL import Image, ImageCms, ImageOps

Image.MAX_IMAGE_PIXELS = None
ROOT = Path(__file__).resolve().parent.parent
LEAVE_OUT = {'008', '016', '018', '019', '025', '028', '041', '042', '043', '044', '045', '046', '047', '048'}
CHECKED = {'009', '010', '011', '012', '013', '014', '015', '017', '020', '021', '022', '023', '024', '026', '027',
           '029', '030', '031', '032', '033', '034', '035', '036', '037', '038', '039', '040'}
# x0, y0, x1, y1 in pixels of a 2048 x 1024 image
REMOVE = {
    '009': [(1575, 532, 1631, 566)],             # passer-by outside the window
    '014': [(96, 526, 107, 540)],                # a hand at the edge of the arch
    '015': [(1598, 502, 1618, 548), (1520, 492, 1537, 548)],
    '020': [(389, 505, 407, 555), (412, 508, 432, 559), (14, 494, 34, 542)],
    '022': [(996, 516, 1013, 548)],
    '024': [(1939, 527, 1957, 566)],
    '027': [(35, 497, 76, 589)],
    '032': [(1520, 497, 1550, 568), (1596, 499, 1617, 552)],
    '035': [(1211, 509, 1227, 531), (33, 513, 44, 543)],
    '039': [(590, 556, 625, 624)],
    '040': [(1038, 506, 1052, 533)],
}
CUT, SOFT = .742, .018          # where the floor patch starts, and its soft edge


def load(path):
    im = ImageOps.exif_transpose(Image.open(path))
    icc = im.info.get('icc_profile')
    im = im.convert('RGB')
    if icc:
        im = ImageCms.profileToProfile(im, ImageCms.ImageCmsProfile(io.BytesIO(icc)), ImageCms.createProfile('sRGB'))
    return im


def wrap_blur(a, sigma):
    """Blur along the horizon, joining the left and right edges."""
    pad = min(a.shape[1], int(sigma * 3))
    b = np.concatenate([a[:, -pad:], a, a[:, :pad]], 1)
    return cv2.GaussianBlur(b, (0, 0), sigmaX=sigma, sigmaY=.1)[:, pad:pad + a.shape[1]]


def floor_patch(a):
    h, w = a.shape[:2]
    y0 = int(h * CUT)
    ring = a[int(h * (CUT - .03)):int(h * (CUT - .002))].mean(0, keepdims=True).astype(np.float32)
    near, far = wrap_blur(ring, w * .012), wrap_blur(ring, w * .09)
    mean = ring.mean(1, keepdims=True)
    out = a.copy()
    start = int(h * (CUT - SOFT))
    for y in range(start, h):
        t = min(1, max(0, (y - y0) / (h - y0)))
        k1, k2 = min(1, t * 3), min(1, max(0, t * 1.6 - .3))
        row = (near * (1 - k1) + far * k1) * (1 - k2) + mean * k2
        m = min(1, (y - start) / max(1, y0 - start))
        out[y] = np.clip(a[y] * (1 - m) + row[0] * m, 0, 255)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('src', type=Path)
    ap.add_argument('--width', type=int, default=2048)
    ap.add_argument('--quality', type=int, default=82)
    o = ap.parse_args()
    out, thumbs = ROOT / f'media/site/{o.width}', ROOT / 'media/site/thumb'
    out.mkdir(parents=True, exist_ok=True); thumbs.mkdir(parents=True, exist_ok=True)
    n = 0
    for p in sorted(o.src.rglob('*')):
        m = re.search(r'(\d{3})\.(webp|jpe?g|png|tiff?)$', p.name, re.I)
        if not m: continue
        cap = m[1]
        if cap in LEAVE_OUT: print(cap, 'left out: people'); continue
        if cap not in CHECKED: print(cap, 'REFUSED: not checked for people yet', file=sys.stderr); continue
        im = load(p)
        if abs(im.width / im.height - 2) > .01: print(cap, 'skipped: not a 2:1 panorama', file=sys.stderr); continue
        if im.width < o.width: print(cap, f'only {im.width} px wide, kept at that size')
        w = min(im.width, o.width)
        a = np.asarray(im.resize((w, w // 2), Image.LANCZOS)).copy()
        k = w / 2048
        if cap in REMOVE:
            mask = np.zeros(a.shape[:2], np.uint8)
            for x0, y0, x1, y1 in REMOVE[cap]: mask[int(y0 * k):int(y1 * k), int(x0 * k):int(x1 * k)] = 255
            a = cv2.inpaint(a, mask, 4 * k, cv2.INPAINT_TELEA)
        img = Image.fromarray(floor_patch(a))
        img.save(out / f'{cap}.webp', quality=o.quality, method=6)
        img.crop((int(w * .28), int(w * .11), int(w * .72), int(w * .36))).resize((480, 273), Image.LANCZOS).save(thumbs / f'{cap}.webp', quality=76, method=6)
        n += 1
    print(n, 'photos written to', out)


if __name__ == '__main__':
    main()
