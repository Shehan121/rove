#!/usr/bin/env python3 -I
"""Builds assets/countries.txt, a map of which country each quarter degree belongs to.

Download ne_50m_admin_0_countries.geojson from Natural Earth (public domain), then run:
    python3 -I tools/build-countries.py countries.geojson assets/airports.json > assets/countries.txt
One line per row from north to south. Each run is a country code, or "." for sea, and a length in base 36.
"""
import json, sys

STEP, WIDE, HIGH = 0.25, 1440, 720
grid = [['.'] * WIDE for _ in range(HIGH)]
NAMED = {'Somaliland': 'SO', 'N. Cyprus': 'CY'}
# Places Natural Earth draws as part of another country: south, north, west, east.
OWN = {'GF': (2, 6, -55, -51), 'GP': (15.7, 16.7, -62, -60.9), 'MQ': (14.3, 15, -61.4, -60.7), 'RE': (-21.6, -20.7, 55, 56),
       'YT': (-13.1, -12.5, 44.9, 45.4), 'BQ': (11.9, 12.5, -68.6, -68), 'CC': (-12.6, -11.7, 96.5, 97.2), 'CX': (-10.8, -10.2, 105.3, 106),
       'UA': (44.2, 46.25, 32.3, 36.65)}  # Crimea, as the United Nations recognises it

def cell(lat, lon):
    return min(HIGH - 1, int((90 - lat) / STEP)), int((lon + 180) / STEP) % WIDE

def code_at(code, lat, lon):
    if code in ('FR', 'NL', 'AU', 'RU'):
        for own, (s, n, w, e) in OWN.items():
            if s <= lat <= n and w <= lon <= e and (code == 'RU') == (own == 'UA'):
                return own
    return code

shapes = []
for f in json.load(open(sys.argv[1]))['features']:
    p, g = f['properties'], f['geometry']
    code = NAMED.get(p['NAME'], p['ISO_A2_EH'])
    if code != '-99':
        shapes += [(code, rings) for rings in ([g['coordinates']] if g['type'] == 'Polygon' else g['coordinates'])]

for code, rings in shapes:
    top = max(y for x, y in rings[0]); low = min(y for x, y in rings[0])
    for row in range(max(0, cell(top, 0)[0]), cell(low, 0)[0] + 1):
        lat = 90 - (row + 0.5) * STEP
        cross = sorted(a[0] + (lat - a[1]) * (b[0] - a[0]) / (b[1] - a[1]) for r in rings for a, b in zip(r, r[1:]) if (a[1] > lat) != (b[1] > lat))
        for start, end in zip(cross[::2], cross[1::2]):
            for col in range(WIDE):
                lon = -180 + (col + 0.5) * STEP
                if start <= lon < end:
                    grid[row][col] = code_at(code, lat, lon)
# Tiny places can miss every centre, so their outlines and airports claim any empty cell they touch.
for code, rings in shapes:
    for x, y in rings[0]:
        r, c = cell(y, x)
        if grid[r][c] == '.':
            grid[r][c] = code_at(code, y, x)
found = {c for row in grid for c in row}
for code, rings in shapes:
    if code not in found:
        r, c = cell(rings[0][0][1], rings[0][0][0])
        grid[r][c] = code
for a in json.load(open(sys.argv[2])):
    r, c = cell(a[4], a[5])
    if grid[r][c] == '.':
        grid[r][c] = a[3]

digits = '0123456789abcdefghijklmnopqrstuvwxyz'
def base36(n):
    return (base36(n // 36) if n > 35 else '') + digits[n % 36]
for row in grid:
    out, col = '', 0
    while col < WIDE:
        end = col
        while end < WIDE and row[end] == row[col]:
            end += 1
        out += row[col] + base36(end - col)
        col = end
    print(out)
