#!/bin/bash
# Makes the relief under the world map: world.jpg, and world-<column>-<row>.jpg, sharper pieces for when you zoom in.
# Usage: world-background.sh <work folder>, after build-world.mjs. Only needed again when the frame of world.json changes.
set -e
T=$(cd "$(dirname "$0")" && pwd); O="$T/../site/countries"; cd "$1"; mkdir -p world
A=ne1/NE1_LR_LC_SR_W.tif; [ -f hr/NE1_HR_LC_SR_W.tif ] && A=hr/NE1_HR_LC_SR_W.tif
python3 - "$O/world.json" <<'P'
import json,sys
w=json.load(open(sys.argv[1]))
json.dump({'proj':w['proj'],'bg':{'x':0,'y':0,'w':w['w'],'h':w['h'],'styles':[{'id':'relief','src':'big.bmp'}]}},open('world/world.json','w'))
P
S=10.8 python3 "$T/make-background.py" relief $A world/world.json
python3 - "$O" <<'P'
import sys
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
o=sys.argv[1];im=Image.open('world/big.bmp');W,H=im.size
im.resize((2880,round(2880*H/W)),Image.LANCZOS).save(o+'/world.jpg',quality=80)
for c in range(8):
    for r in range(5):  # 2 pixels of overlap hide the seams
        im.crop((W*c//8,H*r//5,min(W,W*(c+1)//8+2),min(H,H*(r+1)//5+2))).save(f'{o}/world-{c}-{r}.jpg',quality=78)
P
rm world/big.bmp; du -ch "$O"/world*.jpg | tail -1; ls -la "$O/world.jpg"
