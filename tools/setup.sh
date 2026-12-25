#!/bin/bash
# Prepares a scratch folder on this machine with the libraries and the free map data (about 250 MB).
set -e
W=${1:-/tmp/regio-work}; mkdir -p "$W"/{ne1,flat}; cd "$W"
[ -f package.json ] || npm init -y >/dev/null
npm i --silent topojson-server@3 topojson-client@3 topojson-simplify@3 d3-geo@3 polygon-clipping@0.15 puppeteer-core http-server
S=https://naturalearth.s3.amazonaws.com/10m_raster
[ -f admin1.geojson ] || { curl -sfL -o a.part https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson && mv a.part admin1.geojson; } &
[ -f ne1/NE1_LR_LC_SR_W.tif ] || { curl -sfL -o r.zip $S/NE1_LR_LC_SR_W.zip && unzip -oq r.zip -d ne1 && rm r.zip; } &
[ -f flat/NE1_LR_LC.tif ] || { curl -sfL -o f.zip $S/NE1_LR_LC.zip && unzip -oq f.zip -d flat && rm f.zip; } &
[ -f lakes.geojson ] || curl -sfL -o lakes.geojson https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_lakes.geojson &
# HR=1: also the finest images (about 600 MB more), for small countries
if [ -n "$HR" ]; then mkdir -p hr
  for n in NE1_HR_LC_SR_W NE1_HR_LC; do [ -f hr/$n.tif ] || { curl -sfL -o $n.zip $S/$n.zip && unzip -oq $n.zip -d hr && rm $n.zip; } & done
fi
wait
python3 -c "import numpy, PIL" || pip install -q numpy pillow
ls -la admin1.geojson ne1/NE1_LR_LC_SR_W.tif flat/NE1_LR_LC.tif
