"""Dopisuje (albo odświeża) pliki w assets/art/manifest.json.
Uruchomienie: .venv/bin/python tools/manifest_add.py <rola> "<narzędzie>" <plik albo katalog>…"""
import hashlib
import json
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
MP = ROOT / 'assets' / 'art' / 'manifest.json'


def entry(p, role, tool):
    e = dict(path=str(p.relative_to(ROOT)), role=role)
    if p.suffix == '.png':
        e.update(size=list(Image.open(p).size), filter='nearest')
    e.update(source=dict(kind='generated', tool=tool, post='original'), status='approved', sha256=hashlib.sha256(p.read_bytes()).hexdigest()[:16])
    return e


if __name__ == '__main__':
    role, tool, *paths = sys.argv[1:]
    raw = MP.read_text()
    m = json.loads(raw)
    at = {a['path']: i for i, a in enumerate(m['assets'])}
    n = 0
    for q in paths:
        q = (ROOT / q).resolve()
        for p in sorted(q.glob('*') if q.is_dir() else [q]):
            if p.suffix not in ('.png', '.json'):
                continue
            e = entry(p, role, tool)
            if e['path'] in at:
                m['assets'][at[e['path']]] = e
            else:
                m['assets'].append(e)
            n += 1
    MP.write_text(json.dumps(m, ensure_ascii=False, indent=1) + ('\n' if raw.endswith('\n') else ''))
    print('manifest:', n, 'plików')
