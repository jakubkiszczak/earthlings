from PIL import ImageFont, ImageDraw
import os
F = os.environ.get('PXFONT_DIR', '/home/claude/game/fonts/')
EXT = set('ąćęłńśźżĄĆĘŁŃŚŹŻ')
_cache = {}
def font(name, size, ext=False):
    k = (name, size, ext)
    if k not in _cache:
        _cache[k] = ImageFont.truetype(F + f'{name}-latin{"-ext" if ext else ""}-{"400-normal" if not name.endswith("700") else ""}.ttf'.replace('--', '-'), size)
    return _cache[k]
FILES = {'pixelify': ('pixelify-sans-latin-400-normal.ttf', 'pixelify-sans-latin-ext-400-normal.ttf'),
         'pixelify_b': ('pixelify-sans-latin-700-normal.ttf', 'pixelify-sans-latin-ext-700-normal.ttf'),
         'tiny5': ('tiny5-latin-400-normal.ttf', 'tiny5-latin-ext-400-normal.ttf'),
         'vt323': ('vt323-latin-400-normal.ttf', 'vt323-latin-ext-400-normal.ttf'),
         'jersey': ('jersey-15-latin-400-normal.ttf', 'jersey-15-latin-ext-400-normal.ttf'),
         'silk': ('silkscreen-latin-400-normal.ttf', 'silkscreen-latin-ext-400-normal.ttf')}
def f2(name, size):
    k = (name, size)
    if k not in _cache:
        a, b = FILES[name]; _cache[k] = (ImageFont.truetype(F + a, size), ImageFont.truetype(F + b, size))
    return _cache[k]
def width(text, name, size):
    fa, fb = f2(name, size)
    return sum((fb if ch in EXT else fa).getlength(ch) for ch in text)
def text(img, xy, s, name='pixelify', size=11, fill=(230, 210, 170), shadow=None, anchor='l', outline=None):
    fa, fb = f2(name, size)
    d = ImageDraw.Draw(img); d.fontmode = '1'
    x, y = xy
    w = width(s, name, size)
    if anchor == 'r': x -= w
    elif anchor == 'm': x -= w / 2
    x = int(round(x))
    for ch in s:
        f = fb if ch in EXT else fa
        if outline:
            for (u, v) in ((-1, 0), (1, 0), (0, -1), (0, 1), (1, 1), (-1, 1), (1, -1), (-1, -1)):
                d.text((x + u, y + v), ch, font=f, fill=outline)
        if shadow: d.text((x + 1, y + 1), ch, font=f, fill=shadow)
        d.text((x, y), ch, font=f, fill=fill)
        x += f.getlength(ch)
    return w
