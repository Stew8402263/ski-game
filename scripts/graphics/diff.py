"""How different two folders of pictures are, spot by spot (checks only).
  python3 scripts/graphics/diff.py before_dir after_dir
"""
import glob
import os
import sys
from PIL import Image, ImageChops, ImageStat

for f in sorted(glob.glob(os.path.join(sys.argv[2], '*.jpg'))):
    b = os.path.join(sys.argv[1], os.path.basename(f))
    if os.path.exists(b):
        d = ImageChops.difference(Image.open(f).convert('RGB'), Image.open(b).convert('RGB'))
        print(os.path.basename(f).ljust(30), 'average difference %.2f of 255' % (sum(ImageStat.Stat(d).mean) / 3))
