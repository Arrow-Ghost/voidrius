#!/bin/sh
# Capture sectors in three parallel Chrome runs and build two contact sheets. usage: sh tools/look.sh <outDir> [quality] [ranges...]
O=$1; Q=${2:-high}; shift 2; [ $# -eq 0 ] && set -- 1-7 8-14 15-20; mkdir -p "$O"
for r in "$@"; do timeout 58 node tools/shots.mjs "$O" $r $Q 5 > "$O/log-$r.txt" 2>&1 & done; wait
grep -h -A6 "ERRORS" "$O"/log-*.txt | cut -c1-700; cat "$O"/log-*.txt | grep -c firstFrame
python - "$O" <<'P'
import sys,glob
from PIL import Image
d=sys.argv[1]; fs=sorted(glob.glob(d+'/s[0-9]*.png'))
for k in range(0,len(fs),10):
    b=fs[k:k+10]; o=Image.new('RGB',(1920,360*((len(b)+1)//2)))
    for i,f in enumerate(b): o.paste(Image.open(f).convert('RGB').resize((960,540)).crop((0,110,960,470)),((i%2)*960,(i//2)*360))
    o.save(f'{d}/sheet{k//10}.jpg',quality=86)
P
