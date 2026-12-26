"""Grades one real photo of the Gates of Minsk into the evening and morning backdrops of the home page.

Photo: Egor Kunovsky, https://unsplash.com/photos/SpM0P08Yo8g (Unsplash License, free for commercial use).
    python3 -I scripts/minsk-photo/grade.py <photo.jpg> <output dir>
Buildings are never moved or redrawn: only colour changes, and windows and street lamps that exist are lit.
"""
import sys
import numpy as np
from PIL import Image, ImageFilter

W, H = 2400, 1800
rng = np.random.default_rng(2023)
photo = Image.open(sys.argv[1]).convert('RGB').resize((W, H), Image.LANCZOS)
rgb = np.asarray(photo, np.float32) / 255
Y, X = np.mgrid[0:H, 0:W].astype(np.float32)
lum = rgb @ np.float32([.3, .59, .11])


def step(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def blur(a, r):
    if a.ndim == 3:
        return np.dstack([blur(a[..., i], r) for i in range(a.shape[2])])
    size = max(1, round(r))  # three box passes are close enough to a Gaussian
    for axis in (0, 1) * 3:
        pad = [(size + 1, size) if i == axis else (0, 0) for i in (0, 1)]
        total = np.cumsum(np.pad(a, pad, 'edge'), axis=axis, dtype=np.float64)
        ahead, behind = np.take(total, range(2 * size + 1, total.shape[axis]), axis), np.take(total, range(total.shape[axis] - 2 * size - 1), axis)
        a = ((ahead - behind) / (2 * size + 1)).astype(np.float32)
    return a


def ramp(v, stops):
    at = [s[0] for s in stops]
    colours = np.float32([[int(s[1][i:i + 2], 16) / 255 for i in (1, 3, 5)] for s in stops])
    return np.dstack([np.interp(v, at, colours[:, i]) for i in range(3)]).astype(np.float32)


def windows():
    """Dark openings in pale walls, found by morphological closing at the scale of each distance."""
    grey = Image.fromarray((lum * 255).astype(np.uint8))
    light = np.zeros((H, W), np.float32)
    for size, top, bottom, low, high, share in ((5, 385, 590, 2, 14, .6), (11, 560, 1100, 5, 90, .7), (19, 900, H, 25, 420, .55)):
        close = grey.filter(ImageFilter.MaxFilter(size)).filter(ImageFilter.MinFilter(size))
        wall = np.asarray(close, np.float32) / 255
        tint = blur(rgb, size)
        warm = tint[..., 0] - tint[..., 2] > -.005
        green = tint[..., 1] - np.maximum(tint[..., 0], tint[..., 2]) > .015
        mask = (wall - lum > .08 + .11 * wall) & (wall > .26) & warm & ~green & (Y > top) & (Y < bottom)
        for x0, y0, x1, y1 in ((1085, 810, 1310, 975), (1405, 890, 1455, 950)):  # lamp posts on the square, a carved crest
            mask[y0:y1, x0:x1] = False
        todo = set(zip(*np.nonzero(mask)))
        while todo:
            seed = todo.pop()
            blob, queue = [seed], [seed]
            while queue:
                y, x = queue.pop()
                for near in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                    if near in todo:
                        todo.remove(near)
                        blob.append(near)
                        queue.append(near)
            ys, xs = np.array(blob).T
            tall, wide = np.ptp(ys) + 1, np.ptp(xs) + 1
            if not low <= len(blob) <= high or wide > tall * 1.6 or tall > wide * 4 or len(blob) < .45 * tall * wide:
                continue
            if rng.random() < share:
                light[ys, xs] = np.maximum(light[ys, xs], rng.uniform(.35, 1))
    return light


def lamps():
    """Street lamps along the real streets, as (x, y, radius)."""
    points = []
    def along(a, b, n, r0, r1, power=1.6):
        for t in np.linspace(0, 1, n):
            k = 1 - (1 - t) ** power
            points.append((a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, r0 + (r1 - r0) * k))
    along((60, 1600), (985, 1040), 13, 6, 2.6)      # Kirova street, left pavement
    along((210, 1650), (1130, 1010), 13, 6, 2.6)    # Kirova street, right pavement
    along((1090, 930), (1300, 880), 5, 2.6, 2.4, 1)  # station square
    along((1560, 868), (2080, 905), 7, 2.6, 2.8, 1)
    along((2030, 830), (2400, 850), 6, 2.4, 2.6, 1)
    along((1590, 520), (1640, 440), 6, 1.6, .9, 1)   # the road beyond the railway
    along((1750, 600), (2400, 585), 9, 1.7, 1.7, 1)
    return points


def spots(points, scale=1.0):
    out = np.zeros((H, W), np.float32)
    for x, y, r in points:
        r *= scale
        x0, x1, y0, y1 = (int(max(0, x - 4 * r))), int(min(W, x + 4 * r + 1)), int(max(0, y - 4 * r)), int(min(H, y + 4 * r + 1))
        out[y0:y1, x0:x1] += np.exp(-((X[y0:y1, x0:x1] - x) ** 2 + (Y[y0:y1, x0:x1] - y) ** 2) / (2 * r * r))
    return out


# The roofline: in every column, the first row below the clouds that stops looking like the sky above it.
above = rgb[335:350].mean(0)
differs = np.abs(rgb[350:425] - above[None]).max(-1) > .075
differs[-1] = True
roof = 350 + differs.argmax(0)
roof[:600] = np.maximum(roof[:600], 398)  # the glow on the left is not a roof
ground = np.clip(Y - roof[None] + 1, 0, 1)
smooth = np.asarray(photo.filter(ImageFilter.MedianFilter(3)), np.float32) / 255
soft = np.where(ground[..., None] > .5, smooth, blur(rgb, 3))  # the sky carries JPEG blocks
tone = soft @ np.float32([.42, .48, .10])


def night():
    far = np.exp(-np.maximum(Y - 395, 0) / 160) * ground
    base = ramp(tone, [(0, '#0B0706'), (.18, '#1D130F'), (.38, '#45291A'), (.62, '#9A5A2C'), (1, '#F3BE74')]) * .8 + .2 * soft ** 1.25
    sky = 1 - ground
    glow = np.exp(-((Y - 400) / 150) ** 2) * sky
    base = base * (.95 + .1 * far)[..., None] + (glow * .30)[..., None] * np.float32([1, .5, .16]) + (far * .07)[..., None] * np.float32([1, .5, .2])
    lit = windows()
    points = lamps()
    core, pool = spots(points), spots(points, 9)
    sign = step(.18, .4, rgb[..., 0] - np.maximum(rgb[..., 1], rgb[..., 2])) * (X > 500) * (X < 830) * (Y > 590) * (Y < 780)
    warm = np.float32([1, .62, .22])
    out = base * (1 + (pool * 1.5)[..., None] * np.float32([1, .72, .4]))
    out += lit[..., None] * np.float32([1, .56, .19]) * .95
    out += (blur(lit, 3) * .55 + blur(lit, 14) * .75)[..., None] * warm
    out += (core * 1.2 + blur(core, 10) * 1.0 + pool * .07)[..., None] * np.float32([1, .74, .4])
    out += (sign * .7 + blur(sign, 12) * .8)[..., None] * np.float32([1, .3, .12])
    out = np.clip(1 - np.exp(-out * 1.75), 0, 1) ** 1.12
    return np.maximum(out, sky[..., None] * np.float32([26, 20, 18]) / 255)


def morning():
    v = np.clip(tone * 1.25, 0, 1) ** .62
    base = ramp(v, [(0, '#4A382C'), (.3, '#7E6250'), (.55, '#B9967A'), (.78, '#EBD3B2'), (1, '#FFF9EE')]) * .72 + .28 * np.clip(soft * 1.5, 0, 1) ** .62
    haze = np.where(Y < 400, 1, np.exp(-np.maximum(Y - 400, 0) / 330)) * .62
    sky = ramp(np.clip(Y / 400, 0, 1), [(0, '#FAFAF9'), (.55, '#FBF1E1'), (1, '#F8E2BF')]) + (blur(lum, 4) - blur(lum, 60))[..., None] * .5 * (1 - ground)[..., None]
    veil = .12
    base = base * (1 - veil) + veil
    base = base * (1 - haze[..., None]) + haze[..., None] * np.float32([.985, .90, .77])
    return np.clip(np.where(ground[..., None] > 0, base * ground[..., None] + sky * (1 - ground[..., None]), sky), 0, 1)


def save(name, graded, paper, quality):
    paper = np.float32([int(paper[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    fade = step(0, 330, Y)[..., None]
    full = Image.fromarray(((graded * fade + paper * (1 - fade)) * 255 + rng.random((H, W, 1)) - .5).clip(0, 255).astype(np.uint8))
    solid = tuple(int(round(v * 255)) for v in paper)
    for suffix, size, scale, left, top in (('', (2400, 1400), 1, 0, 220), ('-mobile', (900, 1400), .76, -458, 392)):
        page = Image.new('RGB', size, solid)
        page.paste(full.resize((int(W * scale), int(H * scale)), Image.LANCZOS), (left, top))
        page.save(f'{sys.argv[2]}/minsk-{name}{suffix}.webp', quality=quality, method=6)


save('dark', night(), '#1A1412', 78)
save('light', morning(), '#FAFAF9', 78)
