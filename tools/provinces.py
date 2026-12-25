"""Lists province ids of a country: python3 provinces.py admin1.geojson MEX"""
import json, sys
for f in json.load(open(sys.argv[1]))['features']:
    p = f['properties']
    if p['adm0_a3'] == sys.argv[2]: print(p['iso_3166_2'], p['postal'], p['name'], round(p['longitude'], 1), round(p['latitude'], 1), sep='\t')
