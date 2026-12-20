#!/usr/bin/env python3
"""Génère le logo pixel art (bocal de kombucha) et toutes les tailles Android.
Usage : python3 scripts/make-icons.py   (nécessite Pillow ; sorties versionnées, à relancer si la grille change)
La grille doit rester identique à JAR_LOGO de src/pixelart.ts (un test le vérifie)."""
import re, pathlib
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
RES = ROOT / 'android/app/src/main/res'
src = (ROOT / 'src/pixelart.ts').read_text()
block = re.search(r"export const JAR_LOGO = \[(.*?)\] as const", src, re.S).group(1)
GRID = re.findall(r"'([^']{16})'", block)
assert len(GRID) == 16, 'grille 16 x 16 attendue'

# Couleurs de la palette sombre de l'application (src/theme.css).
COL = {'l': '#a89c88', 'L': '#f3ece0', 's': '#f3ece0', 'k': '#c98a2b', 'K': '#d9c25a', 'm': '#8f5e15', 'M': '#d9c25a'}
BG = '#14110d'

def rgba(h, a=255):
    return (int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16), a)

def art(scale, mono=False):
    im = Image.new('RGBA', (16 * scale, 16 * scale), (0, 0, 0, 0))
    px = im.load()
    for y, row in enumerate(GRID):
        for x, ch in enumerate(row):
            if ch in COL:
                c = (0, 0, 0, 255) if mono else rgba(COL[ch])
                for dy in range(scale):
                    for dx in range(scale):
                        px[x * scale + dx, y * scale + dy] = c
    return im

def centred(im, size, bg=None):
    out = Image.new('RGBA', (size, size), rgba(bg) if bg else (0, 0, 0, 0))
    o = ((size - im.width) // 2, (size - im.height) // 2)
    out.alpha_composite(im, o)
    return out

DPI = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}
for d, f in DPI.items():
    size = int(48 * f)
    scale = max(1, size // 16)
    # Icône classique (Android < 8) : carré plein, et version ronde.
    sq = centred(art(scale), size, BG)
    out = RES / f'mipmap-{d}'
    sq.save(out / 'ic_launcher.png')
    mask = Image.new('L', (size, size), 0)
    m = mask.load()
    r = size / 2
    for y in range(size):
        for x in range(size):
            if (x + .5 - r) ** 2 + (y + .5 - r) ** 2 <= r * r:
                m[x, y] = 255
    rd = sq.copy(); rd.putalpha(mask)
    rd.save(out / 'ic_launcher_round.png')
    # Icône adaptative (Android 8+) : calque de 108 dp, zone utile 66 dp au centre.
    fsize = int(108 * f)
    fscale = max(1, int(fsize * 0.6) // 16)
    dd = RES / f'drawable-{d}'
    dd.mkdir(exist_ok=True)
    centred(art(fscale), fsize).save(dd / 'ic_launcher_foreground.png')
    centred(art(fscale, mono=True), fsize).save(dd / 'ic_launcher_monochrome.png')

# Écran de démarrage Android 12+ : 288 dp, motif visible dans un cercle de 192 dp.
(RES / 'drawable-nodpi').mkdir(exist_ok=True)
centred(art(20), 576).save(RES / 'drawable-nodpi/ic_splash.png')

# Logo de l'écran d'accueil de l'application web et favicon.
pub = ROOT / 'public'
pub.mkdir(exist_ok=True)
centred(art(2), 32, BG).save(pub / 'favicon.png')
centred(art(32), 512, BG).save(ROOT / 'docs/logo-512.png')
print('ok')
