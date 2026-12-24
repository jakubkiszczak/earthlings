"""Plan dystryktów ras Tornemii (docs/tornemia/districts.png): plan miasta z zaznaczonymi dystryktami i legenda ze sztandarami.
Obszary, barwy, posągi i wyposażenie: tornemia_races.py. Uruchomienie: .venv/bin/python -W ignore tools/tornemia_districts.py
(najpierw tools/tornemia_plan.py – stąd podkład). Współrzędne w kaflach miasta."""
import numpy as np
from PIL import Image, ImageDraw

import tornemia as TO
from tornemia_races import ART, D
from tornemia_plan import FONT, INK, OUT, PAPER, S

LEG = 860


def flag(d, x, y, key, bg, fg, p=6):
    """sztandar 13×20 pikseli z godłem i wciętym dołem"""
    d.rectangle([x - p, y - p, x + 14 * p - 1, y - 1], fill=(120, 84, 44))
    for j in range(20):
        for i in range(13):
            if j >= 17 and abs(i - 6) < (j - 16) * 1.6:
                continue
            d.rectangle([x + i * p, y + j * p, x + i * p + p - 1, y + j * p + p - 1], fill=fg if i in (0, 12) or j == 0 else bg)
    for j, row in enumerate(ART[key]):
        for i, ch in enumerate(row):
            if ch == '#':
                d.rectangle([x + (i + 2) * p, y + (j + 3) * p, x + (i + 2) * p + p - 1, y + (j + 3) * p + p - 1], fill=fg)


def main():
    n = TO.NCELL * TO.C // TO.T
    base = Image.open(OUT).convert('RGB').crop((0, 0, n * S, n * S))
    a = np.asarray(base).astype(np.float32)
    yy, xx = (np.mgrid[0:n * S, 0:n * S] + 0.5) / S
    r = np.hypot(xx - 60, yy - 60)
    free = (r < 56.6) & (r > 19.4) & (np.abs(xx - TO.river_x(yy)) > TO.RIVER_HALF + 0.1)
    grey = a.mean(2, keepdims=True)
    a = np.where((r < 60)[..., None], a * 0.55 + grey * 0.25 + 50, a * 0.4 + 150)
    for (key, _, _, bg, fg, poly, _, _) in D:
        m = Image.new('L', base.size)
        ImageDraw.Draw(m).polygon([(x * S, y * S) for x, y in poly], fill=255)
        m = (np.asarray(m) > 0) & free
        c = np.array(bg if key != 'orc' else (96, 74, 72), np.float32)
        a[m] = a[m] * 0.5 + c * 0.5
        e = m & ~(np.roll(m, 5, 0) & np.roll(m, -5, 0) & np.roll(m, 5, 1) & np.roll(m, -5, 1))
        a[e] = c * 0.8
    im = Image.new('RGB', (n * S + LEG, n * S), PAPER)
    im.paste(Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)), (0, 0))
    d = ImageDraw.Draw(im)
    for (key, name, race, bg, fg, _, (x, y), _) in D:
        flag(d, int(x * S) - 26, int(y * S) - 92, key, bg, fg, 4)
        d.text((x * S, y * S + 12), name, font=FONT(27), fill=INK, anchor='mm', stroke_width=5, stroke_fill=(255, 252, 240))
        d.text((x * S, y * S + 42), race, font=FONT(22), fill=INK, anchor='mm', stroke_width=5, stroke_fill=(255, 252, 240))
    for (t, x, y) in (('Pałac', 60, 60), ('Wielki plac', 60, 98)):
        d.text((x * S, y * S), t, font=FONT(26), fill=INK, anchor='mm', stroke_width=5, stroke_fill=(255, 252, 240))
    X = n * S + 40
    d.text((X, 34), 'Tornemia – dystrykty ras', font=FONT(42), fill=INK)
    d.text((X, 92), 'Pałac, katedra i wielki plac zostają wspólne. Półolbrzymy bez dystryktu.', font=FONT(24), fill=(96, 82, 66))
    for i, (key, name, race, bg, fg, _, _, lines) in enumerate(D):
        y = 156 + i * 216
        flag(d, X + 8, y + 8, key, bg, fg, 8)
        d.text((X + 148, y), f'{name} – {race}', font=FONT(32), fill=INK)
        for j, t in enumerate(lines):
            d.text((X + 148, y + 46 + j * 34), t, font=FONT(25), fill=(70, 58, 46))
    im.save(OUT.with_name('districts.png'))
    print(OUT.with_name('districts.png'))


if __name__ == '__main__':
    main()
