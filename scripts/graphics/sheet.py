"""Puts pictures side by side for a quick look (checks only).
  python3 scripts/graphics/sheet.py out.jpg [--cols=2] [--width=800] a.jpg b.jpg ...
"""
import os
import sys
from PIL import Image, ImageDraw

args = [a for a in sys.argv[1:] if not a.startswith('--')]
opts = dict(a[2:].split('=') for a in sys.argv[1:] if a.startswith('--'))
cols, width = int(opts.get('cols', 2)), int(opts.get('width', 800))
ims = []
for f in args[1:]:
    im = Image.open(f).convert('RGB')
    im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    label = os.path.join(os.path.basename(os.path.dirname(f)), os.path.splitext(os.path.basename(f))[0])
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, 8 + 7 * len(label), 18], fill=(20, 24, 40))
    d.text((5, 4), label, fill=(255, 255, 255))
    ims.append(im)
rows = [ims[i:i + cols] for i in range(0, len(ims), cols)]
heights = [max(i.height for i in r) for r in rows]
sheet = Image.new('RGB', (cols * width, sum(heights)), (20, 24, 40))
y = 0
for r, h in zip(rows, heights):
    for k, im in enumerate(r):
        sheet.paste(im, (k * width, y))
    y += h
sheet.save(args[0], quality=88)
