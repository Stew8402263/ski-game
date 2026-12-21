"""One-time: download Snowbird elevation and save it compactly for the game.

Source: AWS Terrain Tiles (Terrarium PNGs, from USGS 3DEP in the US).
Output:
  data/snowbird/terrain.bin   uint16 little-endian heights, decimetres above
                              `base`, row by row from north (z = zMin) to south
  data/snowbird/terrain.json  grid size, cell size and map origin

World axes: x = metres east of the origin, z = metres SOUTH (so skiing
north, down to the base, is -z like the test slope), y = metres up.
Run with:  python3 scripts/snowbird/fetch_terrain.py
"""
import io, json, math, os, struct, sys, urllib.request
from PIL import Image

LAT0, LON0 = 40.566, -111.656           # map origin, near the middle of the resort
LAT_MIN, LAT_MAX = 40.538, 40.594
LON_MIN, LON_MAX = -111.700, -111.612
ZOOM = 14
CELL = 8.0                               # metres between samples
M_PER_DEG_LAT = 110574.0
M_PER_DEG_LON = 111320.0 * math.cos(math.radians(LAT0))
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'data', 'snowbird')
CACHE = os.environ.get('TILE_CACHE', '/tmp/terrarium')

def tile_xy(lat, lon, z):
    n = 2 ** z
    x = (lon + 180) / 360 * n
    y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
    return x, y

def get_tile(z, x, y):
    os.makedirs(CACHE, exist_ok=True)
    path = f'{CACHE}/{z}_{x}_{y}.png'
    if not os.path.exists(path):
        url = f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
        with urllib.request.urlopen(url, timeout=60) as r, open(path, 'wb') as f:
            f.write(r.read())
    return Image.open(path).convert('RGB')

def main():
    x0, y0 = tile_xy(LAT_MAX, LON_MIN, ZOOM)
    x1, y1 = tile_xy(LAT_MIN, LON_MAX, ZOOM)
    tx0, ty0, tx1, ty1 = int(x0), int(y0), int(x1), int(y1)
    tiles = {}
    for tx in range(tx0, tx1 + 1):
        for ty in range(ty0, ty1 + 1):
            tiles[(tx, ty)] = get_tile(ZOOM, tx, ty).load()
    print('tiles', len(tiles), file=sys.stderr)

    def elev_px(px, py):
        tx, ty = int(px // 256), int(py // 256)
        r, g, b = tiles[(tx, ty)][int(px) % 256, int(py) % 256]
        return r * 256 + g + b / 256 - 32768

    def elev(lat, lon):
        fx, fy = tile_xy(lat, lon, ZOOM)
        px, py = fx * 256 - 0.5, fy * 256 - 0.5
        ix, iy = math.floor(px), math.floor(py)
        ax, ay = px - ix, py - iy
        e00, e10 = elev_px(ix, iy), elev_px(ix + 1, iy)
        e01, e11 = elev_px(ix, iy + 1), elev_px(ix + 1, iy + 1)
        return (e00 * (1 - ax) + e10 * ax) * (1 - ay) + (e01 * (1 - ax) + e11 * ax) * ay

    x_min = (LON_MIN - LON0) * M_PER_DEG_LON + CELL
    x_max = (LON_MAX - LON0) * M_PER_DEG_LON - CELL
    z_min = -(LAT_MAX - LAT0) * M_PER_DEG_LAT + CELL
    z_max = -(LAT_MIN - LAT0) * M_PER_DEG_LAT - CELL
    nx = int((x_max - x_min) // CELL) + 1
    nz = int((z_max - z_min) // CELL) + 1
    heights = []
    for j in range(nz):
        z = z_min + j * CELL
        lat = LAT0 - z / M_PER_DEG_LAT
        for i in range(nx):
            x = x_min + i * CELL
            lon = LON0 + x / M_PER_DEG_LON
            heights.append(elev(lat, lon))
    base = math.floor(min(heights))
    with open(os.path.join(OUT, 'terrain.bin'), 'wb') as f:
        f.write(struct.pack(f'<{len(heights)}H', *[max(0, min(65535, round((h - base) * 10))) for h in heights]))
    meta = {
        'source': 'AWS Terrain Tiles (Terrarium, USGS 3DEP), zoom %d' % ZOOM,
        'origin': {'lat': LAT0, 'lon': LON0},
        'metresPerDegree': {'lat': M_PER_DEG_LAT, 'lon': M_PER_DEG_LON},
        'cell': CELL, 'nx': nx, 'nz': nz, 'xMin': x_min, 'zMin': z_min,
        'base': base, 'scale': 0.1,
        'minHeight': min(heights), 'maxHeight': max(heights),
    }
    with open(os.path.join(OUT, 'terrain.json'), 'w') as f:
        json.dump(meta, f, indent=1)
    print(json.dumps(meta), file=sys.stderr)

if __name__ == '__main__':
    main()
