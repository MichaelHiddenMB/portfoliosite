"""Draws the pen doodles on Home into assets/images/home/doodles/ and on About into assets/images/about/.
Each shape is gone over more than once with an unsteady hand, like a quick scribble.
To add one: describe it in SHAPES (Home) or ABOUT as lines through points on a 100 x 100 square, run this,
then place it in home.html and css/style.css like the others.

    python3 tools/doodles.py
"""
import math
import random
from pathlib import Path


def line(*points, steps=14):
    """Straight lines through the points."""
    out = []
    for (x0, y0), (x1, y1) in zip(points, points[1:]):
        out += [(x0 + (x1 - x0) * i / steps, y0 + (y1 - y0) * i / steps) for i in range(steps)]
    return out + [points[-1]]


def arc(cx, cy, rx, ry=None, start=0, end=360, steps=44):
    """Part of an ellipse, in degrees; 0 is to the right and 90 is down."""
    ry = ry or rx
    return [(cx + rx * math.cos(math.radians(start + (end - start) * i / steps)),
             cy + ry * math.sin(math.radians(start + (end - start) * i / steps))) for i in range(steps + 1)]


def curve(f, steps=60):
    return [f(i / steps) for i in range(steps + 1)]


def rounded(*points, steps=10):
    """A smooth line that bends past the points instead of turning sharply at them."""
    mids = [points[0]] + [((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) for a, b in zip(points[1:], points[2:-1])] + [points[-1]]
    return [((1 - t) ** 2 * a[0] + 2 * t * (1 - t) * p[0] + t * t * b[0], (1 - t) ** 2 * a[1] + 2 * t * (1 - t) * p[1] + t * t * b[1])
            for a, p, b in zip(mids, points[1:-1], mids[1:]) for t in (k / steps for k in range(steps + 1))]


def hatch(cx, cy, r, gap=5):
    """Diagonal shading inside a circle."""
    out = []
    d = -r + gap
    while d < r:
        half = math.sqrt(r * r - d * d) * 0.9
        a, b = (cx + (d - half) * 0.707, cy + (d + half) * 0.707), (cx + (d + half) * 0.707, cy + (d - half) * 0.707)
        out += [a, b]
        d += gap
    return line(*out, steps=5)


TAU = 2 * math.pi
SHAPES = {
    "heart": [curve(lambda t: (50 + 2.7 * 16 * math.sin(t * TAU) ** 3,
                               46 - 2.7 * (13 * math.cos(t * TAU) - 5 * math.cos(2 * t * TAU) - 2 * math.cos(3 * t * TAU) - math.cos(4 * t * TAU))))],
    "spiral": [curve(lambda t: (50 + 44 * t * math.cos(t * TAU * 3.4), 50 + 44 * t * math.sin(t * TAU * 3.4)), 110)],
    "bolt": [line((60, 4), (24, 54), (48, 52), (36, 97), (78, 38), (52, 41), (60, 4))],
    "smiley": [arc(50, 50, 44, start=-80, end=290), line((36, 32), (36, 46), steps=5), line((62, 31), (63, 45), steps=5), arc(50, 54, 25, 21, 15, 165)],
    "flower": [curve(lambda t: (50 + (31 + 14 * math.cos(5 * t * TAU)) * math.cos(t * TAU), 50 + (31 + 14 * math.cos(5 * t * TAU)) * math.sin(t * TAU)), 120), arc(50, 50, 9)],
    "code": [line((28, 24), (5, 50), (28, 76)), line((60, 14), (41, 88)), line((72, 24), (95, 50), (72, 76))],
    "headphones": [arc(50, 54, 40, 44, 180, 360), arc(50, 54, 33, 36, 184, 356), arc(14, 70, 9, 17), arc(86, 70, 9, 17), hatch(14, 70, 11, 4), hatch(86, 70, 11, 4)],
    "pokeball": [arc(50, 50, 45), line((5, 50), (37, 50)), line((63, 50), (95, 50)), arc(50, 50, 13), arc(50, 50, 6),
                 line((14, 40), (30, 13), (27, 44), (46, 8), (41, 33), (60, 9), (59, 33), (74, 15), (72, 42), (87, 27), (84, 43), steps=6)],
    "squiggle": [curve(lambda t: (50 + 24 * math.sin(t * TAU * 3), 3 + 94 * t), 90)],
    "crosses": [line((10, 14), (40, 44)), line((41, 12), (11, 45)), line((58, 60), (88, 90)), line((89, 58), (59, 91))],
}
ABOUT = {
    "cloud": [arc(27, 60, 19, 17, 90, 262), arc(47, 42, 22, 22, 188, 335), arc(74, 57, 20, 20, 262, 450), line((27, 77), (74, 77))],
    "butterfly": [line((50, 34), (50, 78)), line((49, 34), (40, 14), steps=8), line((51, 34), (61, 14), steps=8),
                  rounded((47, 52), (30, 24), (8, 22), (6, 42), (20, 55), (47, 54)), rounded((53, 52), (70, 24), (92, 22), (94, 42), (80, 55), (53, 54)),
                  rounded((47, 57), (22, 62), (20, 80), (34, 88), (47, 62)), rounded((53, 57), (78, 62), (80, 80), (66, 88), (53, 62))],
    "notes": [arc(24, 78, 13, 9), hatch(24, 78, 9, 3), arc(74, 69, 13, 9), hatch(74, 69, 9, 3), line((36, 76), (34, 20), (85, 10), (86, 67)), line((35, 32), (85, 22))],
    "mushroom": [arc(50, 50, 43, 42, 180, 360), curve(lambda t: (7 + 86 * t, 50 + 8 * math.sin(math.pi * t)), 30), arc(33, 34, 7), arc(58, 24, 6), arc(72, 41, 5),
                 line((38, 57), (35, 86)), line((62, 57), (66, 86)), arc(50.5, 86, 15.5, 8, 0, 180), line((44, 70), (44, 74), steps=4), line((56, 70), (56, 74), steps=4), arc(50, 76, 5, 4, 10, 170)],
    "snail": [curve(lambda t: (44 + 30 * (1 - 0.88 * t) * math.cos(1.1 + t * TAU * 2.4), 50 - 30 * (1 - 0.88 * t) * math.sin(-1.1 - t * TAU * 2.4)), 100),
              line((4, 82), (72, 82)), curve(lambda t: (72 + 22 * math.sin(math.pi * t * 0.62), 82 - 40 * t), 24), line((72, 73), (76, 47), steps=10), arc(83, 43, 9, 8, 170, 380),
              line((79, 36), (75, 21), steps=8), line((87, 36), (93, 22), steps=8), arc(75, 19, 2), arc(94, 20, 2), line((84, 43), (84, 45), steps=2)],
    "small-heart": [SHAPES["heart"][0]],
}


def shaky(points, size):
    """The same line, drawn by a hand that wanders a little."""
    waves = [(random.uniform(0.5, 1) * size, random.uniform(0.02, 0.09), random.uniform(0, TAU)) for _ in range(6)]
    out, along = [], 0
    for i, (x, y) in enumerate(points):
        if i:
            along += math.dist(points[i - 1], points[i])
        dx = sum(a * math.sin(along * f + p) for a, f, p in waves[:3]) / 1.6
        dy = sum(a * math.sin(along * f + p) for a, f, p in waves[3:]) / 1.6
        out.append((x + dx, y + dy))
    return out


random.seed(12)
images = Path(__file__).resolve().parent.parent / "assets/images"
for folder, shapes in ((images / "home/doodles", SHAPES), (images / "about", ABOUT)):
    folder.mkdir(parents=True, exist_ok=True)
    for name, strokes in shapes.items():
        paths = []
        for stroke in strokes:
            for width in (4.6, 3.2, 2.2):
                points = shaky(stroke, 1.9)
                d = "M" + " ".join(f"{x:.1f} {y:.1f}" for x, y in points)
                paths.append(f'<path stroke-width="{width}" d="{d}"/>')
        (folder / f"{name}.svg").write_text(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-3 -3 106 106" fill="none" stroke="#0d0c0a" '
            f'stroke-linecap="round" stroke-linejoin="round">{"".join(paths)}</svg>\n')
    print(f"{len(shapes)} doodles in {folder}")
