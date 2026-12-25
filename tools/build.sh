#!/bin/bash
# HR=1 build.sh ... uses the finest images, after HR=1 setup.sh
# Usage: build.sh <country> [work folder]. Builds only site/countries/<country>.json, .jpg and -flat.jpg
set -e
T=$(cd "$(dirname "$0")" && pwd); C=$1; W=${2:-/tmp/regio-work}; O="$T/../site/countries"
cd "$W"; A=ne1/NE1_LR_LC_SR_W.tif; B=flat/NE1_LR_LC.tif
[ -n "$HR" ] && A=hr/NE1_HR_LC_SR_W.tif && B=hr/NE1_HR_LC.tif
G=admin1.geojson; grep -q '"borders": *"nuts3"' "$T/$C.json" && G=admin1-nuts3.geojson && { [ -f $G ] || python3 "$T/nuts.py"; }
node "$T/build-country.mjs" $G "$T/$C.json" "$O/$C.json"
python3 "$T/make-background.py" relief $A "$O/$C.json" &
python3 "$T/make-background.py" flat $B "$O/$C.json" & wait
