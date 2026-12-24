#!/usr/bin/env python3 -I
"""Builds assets/airports.json from the public domain OurAirports list.

Download https://davidmegginson.github.io/ourairports-data/airports.csv, then run:
    python3 -I tools/build-airports.py airports.csv > assets/airports.json
Keeps airports with an IATA code and scheduled flights, large ones first.
"""
import csv, json, re, sys

rows = []
with open(sys.argv[1], encoding='utf8') as file:
    for a in csv.DictReader(file):
        if not a['iata_code'] or a['scheduled_service'] not in ('yes', '1') or a['type'] == 'closed':
            continue
        city = re.split(r'\s*[(/,]', a['municipality'])[0].strip() or a['name']
        rows.append([a['iata_code'], city, a['name'], a['iso_country'], round(float(a['latitude_deg']), 2), round(float(a['longitude_deg']), 2), int(a['type'] == 'large_airport')])
rows.sort(key=lambda r: (-r[6], r[0]))
print('[' + ',\n'.join(json.dumps(r, ensure_ascii=False, separators=(',', ':')) for r in rows) + ']')
