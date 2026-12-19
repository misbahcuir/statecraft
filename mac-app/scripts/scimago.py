# Turns a SCImago "Download data" CSV into src/ir-journals.json.
import csv, json, sys, io
src, out = sys.argv[1], sys.argv[2]
raw = open(src, encoding='utf-8-sig', errors='replace').read()
rows = list(csv.DictReader(io.StringIO(raw), delimiter=';'))
res = []
for r in rows:
    if (r.get('Type') or '').strip().lower() != 'journal': continue
    q = (r.get('SJR Best Quartile') or r.get('SJR Quartile') or '').strip()
    if q not in ('Q1', 'Q2', 'Q3', 'Q4'): continue
    issns = [i.strip() for i in (r.get('Issn') or '').split(',') if len(i.strip()) == 8]
    if not issns: continue
    issns = [i[:4] + '-' + i[4:] for i in issns]
    res.append({'name': r['Title'].strip(), 'issn': issns, 'publisher': (r.get('Publisher') or '').strip(), 'q': q, 'rank': int(r.get('Rank') or 0)})
res.sort(key=lambda j: j['rank'])
json.dump(res, open(out, 'w'), ensure_ascii=False, indent=0)
from collections import Counter
print(len(rows), 'rows ->', len(res), 'journals', Counter(j['q'] for j in res))
