"""Like make-background.py, but composes one image from Indonesia's two stacked map panels.
Usage: python3 indonesia-background.py NE1_LR_LC_SR_W.tif NE1_LR_LC.tif ../site/countries/indonesia.json"""
import json, sys, os
import numpy as np
from PIL import Image, ImageEnhance, ImageFilter
Image.MAX_IMAGE_PIXELS = None
relief, flat, cfg = sys.argv[1:]
c = json.load(open(cfg)); S = 1.6
for style, tif in (('relief', relief), ('flat', flat)):
    src = Image.open(tif).convert('RGB'); W, H = src.size
    canvas = Image.new('RGB', (int(c['w'] * S), int(c['h'] * S)), (144, 218, 238))
    for p in c['panels']:
        x0, y0, x1, y1 = p['rect']
        xs = x0 + (np.arange(int((x1 - x0) * S)) + .5) / S
        ys = y0 + (np.arange(int((y1 - y0) * S)) + .5) / S
        lon = np.degrees((xs - p['tx']) / p['k'])
        lat = np.degrees(2 * np.arctan(np.exp((p['ty'] - ys) / p['k'])) - np.pi / 2)
        cx = ((lon + 180) / 360 * W).astype(int).clip(0, W - 1); cy = ((90 - lat) / 180 * H).astype(int).clip(0, H - 1)
        a = np.asarray(src.crop((cx.min(), cy.min(), cx.max() + 1, cy.max() + 1)))[np.ix_(cy - cy.min(), cx - cx.min())]
        im = Image.fromarray(a)
        if style == 'flat':
            f = np.asarray(im.filter(ImageFilter.GaussianBlur(1.5))).astype(np.int16)
            v = (f[..., 1] - f[..., 0]).clip(-12, 40)
            at = [-12, -1, 3, 9, 22, 36]
            tint = np.array([[247, 240, 224], [243, 239, 217], [226, 240, 208], [200, 236, 200], [170, 223, 182], [148, 211, 162]])
            lut = np.stack([np.interp(np.arange(-12, 41), at, tint[:, i]) for i in range(3)], 1).round().astype(np.uint8)
            out = lut[v + 12]; out[f.min(2) > 236] = 252
            im = Image.fromarray(out)
        else:
            im = ImageEnhance.Color(im.point([round(255 * (i / 255) ** .72) for i in range(256)] * 3)).enhance(1.55)
        canvas.paste(im, (round(x0 * S), round(y0 * S)))
    path = os.path.join(os.path.dirname(cfg), next(s['src'] for s in c['bg']['styles'] if s['id'] == style)); canvas.save(path, quality=80); print(path, canvas.size, os.path.getsize(path))
