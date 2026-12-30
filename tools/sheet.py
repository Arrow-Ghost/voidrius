import sys, glob, os
from PIL import Image
d = sys.argv[1]; cols = int(sys.argv[2]); w = int(sys.argv[3]); fs = sorted(glob.glob(d + '/' + (sys.argv[4] if len(sys.argv) > 4 else 's*.png')))
ims = [Image.open(f).convert('RGB') for f in fs]; h = int(w * ims[0].height / ims[0].width); rows = -(-len(ims) // cols)
o = Image.new('RGB', (cols * w, rows * h))
for i, m in enumerate(ims): o.paste(m.resize((w, h), Image.LANCZOS), ((i % cols) * w, (i // cols) * h))
o.save(d + '/sheet.jpg', quality=88)
