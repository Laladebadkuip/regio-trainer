"""Makes admin1-nuts3.geojson: Natural Earth, with the finer Eurostat NUTS 3 districts for European countries.
Usage (from the work folder): python3 nuts.py"""
import json, os, subprocess
if not os.path.exists('nuts3.json'):
    subprocess.run(['curl', '-sfL', '-o', 'nuts3.json', 'https://raw.githubusercontent.com/eurostat/Nuts2json/master/pub/v2/2021/4326/03M/nutsrg_3.json'], check=True)
A = dict(AT='AUT', BE='BEL', BG='BGR', CH='CHE', CZ='CZE', DE='DEU', DK='DNK', EE='EST', EL='GRC', ES='ESP', FI='FIN', FR='FRA', HR='HRV', HU='HUN', IE='IRL', IT='ITA', LI='LIE', LT='LTU', LU='LUX', LV='LVA', NL='NLD', NO='NOR', PL='POL', PT='PRT', RO='ROU', SE='SWE', SI='SVN', SK='SVK')
def area(r): return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(r, r[1:] + r[:1])) / 2
new = []
for f in json.load(open('nuts3.json'))['features']:
    i = f['properties']['id']
    if i[:2] not in A or not f['geometry']: continue
    g = f['geometry']; polys = [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']
    # d3 wants outer rings clockwise and holes the other way
    polys = [[r if (area(r) < 0) == (n == 0) else r[::-1] for n, r in enumerate(p)] for p in polys]
    big = max((p[0] for p in polys), key=lambda r: abs(area(r)))
    new.append(dict(type='Feature', geometry=dict(type='MultiPolygon', coordinates=polys), properties=dict(adm0_a3=A[i[:2]], iso_3166_2=i, postal=i, name=f['properties']['na'],
        longitude=sum(p[0] for p in big) / len(big), latitude=sum(p[1] for p in big) / len(big))))
have = {f['properties']['adm0_a3'] for f in new}
old = [f for f in json.load(open('admin1.geojson'))['features'] if f['properties']['adm0_a3'] not in have]
json.dump(dict(type='FeatureCollection', features=old + new), open('admin1-nuts3.geojson', 'w'))
print(len(new), 'districts in', len(have), 'countries')
