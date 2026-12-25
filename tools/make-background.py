"""Warps a public domain Natural Earth 1 raster to a country's map and colours it.
Usage: python3 make-background.py relief NE1_LR_LC_SR_W.tif site/countries/brazil.json
       python3 make-background.py flat NE1_LR_LC.tif site/countries/brazil.json"""
import json, sys, os
import numpy as np
from PIL import Image, ImageEnhance, ImageFilter, ImageDraw
Image.MAX_IMAGE_PIXELS = None
style, tif, cfg = sys.argv[1:]
c = json.load(open(cfg)); b, p = c['bg'], c['proj']; S = float(os.environ.get('S', 1.6))
src = Image.open(tif).convert('RGB'); W, H = src.size
xs = b['x'] + (np.arange(int(b['w'] * S)) + .5) / S
ys = b['y'] + (np.arange(int(b['h'] * S)) + .5) / S
L0 = p.get('lon0', 0)  # the middle of a map that crosses the date line
lon = np.degrees((xs - p['tx']) / p['k']) + L0
lat = np.degrees(2 * np.arctan(np.exp((p['ty'] - ys) / p['k'])) - np.pi / 2)
cx = ((lon + 180) % 360 / 360 * W).astype(int).clip(0, W - 1); cy = ((90 - lat) / 180 * H).astype(int).clip(0, H - 1)
x0, y0 = cx.min(), cy.min()
a = np.asarray(src.crop((x0, y0, cx.max() + 1, cy.max() + 1)))[np.ix_(cy - y0, cx - x0)]
im = Image.fromarray(a)
if style == 'flat':
    # how green the land cover is (green minus red) picks a tint from sand to forest
    f = np.asarray(im.filter(ImageFilter.GaussianBlur(1.5))).astype(np.int16)
    v = (f[..., 1] - f[..., 0]).clip(-12, 40)
    at = [-12, -1, 3, 9, 22, 36]
    tint = np.array([[247, 240, 224], [243, 239, 217], [226, 240, 208], [200, 236, 200], [170, 223, 182], [148, 211, 162]])
    lut = np.stack([np.interp(np.arange(-12, 41), at, tint[:, i]) for i in range(3)], 1).round().astype(np.uint8)
    out = lut[v + 12]; out[(f.min(2) > 236) | (f.min(2) > 200) & (f[..., 2] > f[..., 0] + 4)] = 252  # ice, and the white sea of the source
    im = Image.fromarray(out)
else:
    im = im.point([round(255 * (i / 255) ** .72) for i in range(256)] * 3)
    im = ImageEnhance.Color(im).enhance(1.55)
# big lakes in the colour of the sea, when lakes.geojson is in the work folder
if os.path.exists('lakes.geojson'):
    d = ImageDraw.Draw(im); sea = '#90daee' if style == 'flat' else '#8fd6ec'
    def px(r):
        r = np.array(r)[:, :2]; lat = np.radians(r[:, 1].clip(-85, 85))
        return list(map(tuple, np.stack([(((r[:, 0] - L0 + 180) % 360 - 180) * p['k'] * np.pi / 180 + p['tx'] - b['x']) * S, (p['ty'] - p['k'] * np.log(np.tan(np.pi / 4 + lat / 2)) - b['y']) * S], 1)))
    for f in json.load(open('lakes.geojson'))['features']:
        g = f['geometry']
        if not g or (f['properties'].get('scalerank') or 0) > 4: continue
        for poly in ([g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']):
            q = px(poly[0]); xy = np.array(q)
            if len(q) > 2 and np.ptp(xy[:, 0]) < np.pi * p['k'] * S and xy[:, 0].max() > 0 and xy[:, 1].max() > 0 and xy[:, 0].min() < im.width and xy[:, 1].min() < im.height: d.polygon(q, fill=sea)
out = os.path.join(os.path.dirname(cfg), next(s['src'] for s in b['styles'] if s['id'] == style)); im.save(out, quality=80); print(out, im.size, os.path.getsize(out))
