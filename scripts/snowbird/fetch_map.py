"""One-time: download Snowbird's lifts, runs and forest and save them compactly.

Source: Overture Maps (release below) on AWS, whose lifts and runs come from
OpenStreetMap (© OpenStreetMap contributors, ODbL) and whose land cover comes
from ESA WorldCover (CC BY 4.0). Needs `pip install pyarrow` (only for this
script; the game never needs it).

Output: data/snowbird/map.json, in the same metres as terrain.json
(x east, z south of the origin), rounded to 0.5 m:
  lifts:  [{name, kind, side, pts: [[x, z], ...]}]  front or back side
  runs:   [{name, area, side, pts}]  area = outline polygon, else a centre line
  forest: [[[x, z], ...]]  outlines
  boundary: [[x, z], ...]  the resort's outline
Run with:  python3 scripts/snowbird/fetch_map.py
"""
import json, math, os, struct, sys
import pyarrow.dataset as ds, pyarrow.fs as fs, pyarrow.compute as pc

RELEASE = '2026-12-16.0'
W, E, S, N = -111.700, -111.612, 40.538, 40.594
HERE = os.path.dirname(__file__)
OUT = os.path.join(HERE, '..', '..', 'data', 'snowbird')
META = json.load(open(os.path.join(OUT, 'terrain.json')))
LAT0, LON0 = META['origin']['lat'], META['origin']['lon']
MLAT, MLON = META['metresPerDegree']['lat'], META['metresPerDegree']['lon']
# Back side (Milestone 12): Mineral Basin and the tunnel.
BACK = {'Mineral Basin', 'Baldy', 'Peruvian Tunnel'}

def query(theme, typ):
    s3 = fs.S3FileSystem(anonymous=True, region='us-west-2', proxy_options=os.environ.get('HTTPS_PROXY') or None)
    d = ds.dataset(f'overturemaps-us-west-2/release/{RELEASE}/theme={theme}/type={typ}/', filesystem=s3, format='parquet')
    f = (pc.field('bbox', 'xmin') < E) & (pc.field('bbox', 'xmax') > W) & (pc.field('bbox', 'ymin') < N) & (pc.field('bbox', 'ymax') > S)
    cols = [c for c in ['subtype', 'class', 'names', 'geometry'] if c in d.schema.names]
    return d.to_table(filter=f, columns=cols).to_pylist()

def wkb(b):
    """Minimal WKB reader: returns (type, rings) where rings are lists of (lon, lat)."""
    pos = 0
    def read(fmt, n):
        nonlocal pos
        v = struct.unpack_from(fmt, b, pos); pos += n; return v
    def geom():
        (order,) = read('B', 1)
        e = '<' if order == 1 else '>'
        (t,) = read(e + 'I', 4); t %= 1000
        if t == 1: return 'point', [[read(e + 'dd', 16)]]
        if t == 2:
            (n,) = read(e + 'I', 4); return 'line', [[read(e + 'dd', 16) for _ in range(n)]]
        if t == 3:
            (nr,) = read(e + 'I', 4); rings = []
            for _ in range(nr):
                (n,) = read(e + 'I', 4); rings.append([read(e + 'dd', 16) for _ in range(n)])
            return 'polygon', rings
        if t in (4, 5, 6):
            (n,) = read(e + 'I', 4); parts = [geom() for _ in range(n)]
            return ('multi', parts)
        raise ValueError(t)
    return geom()

def flatten(g):
    """Outer rings / lines of a geometry as lists of (lon, lat)."""
    kind, data = g
    if kind == 'multi':
        out = []
        for p in data: out += flatten(p)
        return out
    if kind == 'polygon': return [('area', data[0])]
    if kind == 'line': return [('line', data[0])]
    return [('point', data[0])]

def local(lon, lat):
    return [round((lon - LON0) * MLON * 2) / 2, round(-(lat - LAT0) * MLAT * 2) / 2]

def inside(pt, poly):
    x, y = pt; c = False
    for i in range(len(poly)):
        (x1, y1), (x2, y2) = poly[i], poly[i - 1]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1: c = not c
    return c

def simplify(pts, tol):
    """Douglas-Peucker in local metres."""
    if len(pts) < 3: return pts
    a, b = pts[0], pts[-1]
    dx, dz = b[0] - a[0], b[1] - a[1]; L = math.hypot(dx, dz) or 1
    best, idx = -1, 0
    for i in range(1, len(pts) - 1):
        d = abs((pts[i][0] - a[0]) * dz - (pts[i][1] - a[1]) * dx) / L
        if d > best: best, idx = d, i
    if best <= tol: return [a, b]
    return simplify(pts[:idx + 1], tol)[:-1] + simplify(pts[idx:], tol)

def simplify_ring(pts, tol):
    """Douglas-Peucker for a closed outline: simplify each half separately."""
    if len(pts) < 5: return pts
    h = len(pts) // 2
    return simplify(pts[:h + 1], tol)[:-1] + simplify(pts[h:], tol)

def name_of(r):
    return (r.get('names') or {}).get('primary') or ''

def main():
    land_use = query('base', 'land_use')
    infra = query('base', 'infrastructure')
    cover = query('base', 'land_cover')
    boundary = None
    for r in land_use:
        if r['class'] == 'winter_sports' and name_of(r) == 'Snowbird':
            boundary = [local(*p) for _, ring in flatten(wkb(r['geometry'])) for p in ring]
    assert boundary, 'no Snowbird boundary found'
    in_resort = lambda pts: inside(pts[len(pts) // 2], boundary) or inside(pts[0], boundary) or inside(pts[-1], boundary)

    lifts = []
    for r in infra:
        if r['subtype'] != 'aerialway' or r['class'] in ('pylon', 'aerialway_station', 'zip_line'): continue
        for kind, ring in flatten(wkb(r['geometry'])):
            if kind != 'line': continue
            pts = [local(*p) for p in ring]
            name = name_of(r)
            if not in_resort(pts) or not name: continue
            side = 'back' if any(name.startswith(b) for b in BACK) else 'front'
            lifts.append({'name': name, 'kind': r['class'], 'side': side, 'pts': [pts[0], pts[-1]] if r['class'] != 'magic_carpet' else simplify(pts, 2)})

    runs = []
    for r in land_use:
        if r['subtype'] != 'winter_sports' or r['class'] != 'downhill': continue
        for kind, ring in flatten(wkb(r['geometry'])):
            if kind == 'point': continue
            pts = (simplify_ring if kind == 'area' else simplify)([local(*p) for p in ring], 3)
            if len(pts) < 2 or not in_resort(pts): continue
            runs.append({'name': name_of(r), 'area': kind == 'area', 'pts': pts})

    forest = []
    for r in cover:
        if r['subtype'] != 'forest': continue
        for kind, ring in flatten(wkb(r['geometry'])):
            if kind == 'area':
                pts = simplify_ring([local(*p) for p in ring], 15)
                if len(pts) >= 3: forest.append(pts)

    out = {
        'credits': 'Lifts and runs © OpenStreetMap contributors (ODbL), via Overture Maps %s. Forest: ESA WorldCover (CC BY 4.0), via Overture Maps.' % RELEASE,
        'lifts': lifts, 'runs': runs, 'forest': forest, 'boundary': simplify_ring(boundary, 4),
    }
    with open(os.path.join(OUT, 'map.json'), 'w') as f:
        json.dump(out, f, separators=(',', ':'))
    print('lifts', len(lifts), 'runs', len(runs), 'forest', len(forest), file=sys.stderr)
    for l in lifts: print(' ', l['side'], l['kind'], l['name'], file=sys.stderr)

if __name__ == '__main__':
    main()
