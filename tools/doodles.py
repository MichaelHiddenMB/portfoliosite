"""Draws the scrapbook doodles (stars, sparkles, scribbles) into assets/images/doodles/.
Each is gone over several times with a thin pen, missing its own lines a little each time.
To change them, edit SHAPES (points on a 100 x 100 square) and run this:

    python3 tools/doodles.py

They're placed in home.html: --x --y --w --turn on the monitor, --px --py --pw on phones (left out: hidden there).
"""
import math
import random
from pathlib import Path

random.seed(7)
R = random.uniform


def star(points=5, inner=0.0, cx=50, cy=50, r=46, turn=-90):
    """inner 0: one line crossing itself. Otherwise an outline that goes in to inner x r."""
    if not inner:
        order = [i * 2 % points for i in range(points + 1)]
        return [(cx + r * math.cos(math.radians(turn + 360 / points * i)), cy + r * math.sin(math.radians(turn + 360 / points * i))) for i in order]
    return [(cx + (r if i % 2 == 0 else r * inner) * math.cos(math.radians(turn + 180 / points * i)),
             cy + (r if i % 2 == 0 else r * inner) * math.sin(math.radians(turn + 180 / points * i))) for i in range(points * 2 + 1)]


def path(f, n):
    return [f(i / n) for i in range(n + 1)]


def scribble(cx, cy, w, h, n):
    """Quick back-and-forth shading."""
    return [(cx + (w / 2) * (1 if i % 2 else -1) * R(0.6, 1) + i * 0.5, cy - h / 2 + h * i / n) for i in range(n + 1)]


TAU = 2 * math.pi
# name: [(points, times gone over, how far off, curved?)]
SHAPES = {
    "star": [(star(), 4, 3.6, False)],
    "star-messy": [(star(turn=-78), 6, 6, False)],
    "star-shaded": [(star(inner=0.42), 3, 3, False), (scribble(50, 52, 38, 52, 15), 1, 2, False), (scribble(50, 38, 20, 40, 11), 1, 2, False)],
    "star-pair": [(star(cx=34, cy=38, r=32), 4, 3, False), (star(cx=79, cy=79, r=17, turn=-60), 4, 2, False)],
    "sparkle": [([(50, 3), (56, 42), (90, 50), (57, 57), (50, 97), (44, 57), (10, 50), (44, 43), (50, 3)], 3, 2.6, False)],
    "sparkles": [([(38, 4), (43, 36), (70, 42), (44, 48), (38, 82), (32, 48), (5, 42), (33, 36), (38, 4)], 3, 2.2, False),
                 ([(80, 58), (83, 74), (97, 78), (83, 82), (80, 98), (77, 82), (63, 78), (77, 74), (80, 58)], 3, 1.4, False)],
    "asterisk": [([(50, 6), (50, 94)], 3, 4, False), ([(12, 28), (88, 72)], 3, 4, False), ([(88, 28), (12, 72)], 3, 4, False)],
    "swirl": [(path(lambda t: (50 + 45 * t ** 0.8 * math.cos(t * TAU * 3.2), 50 + 40 * t ** 0.8 * math.sin(t * TAU * 3.2)), 60), 2, 3, True)],
    "loops": [(path(lambda t: (6 + 82 * t + 13 * math.sin(t * TAU * 5), 50 - 22 * math.cos(t * TAU * 5)), 80), 2, 2.4, True)],
    "heart": [(path(lambda t: (50 + 43 * math.sin(t * TAU) ** 3, 46 - 2.7 * (13 * math.cos(t * TAU) - 5 * math.cos(2 * t * TAU) - 2 * math.cos(3 * t * TAU) - math.cos(4 * t * TAU))), 26), 4, 3, True)],
    "shooting": [(star(cx=73, cy=29, r=25, turn=-70), 4, 2.6, False), ([(54, 44), (6, 82)], 2, 3, False), ([(62, 54), (24, 92)], 2, 3, False), ([(48, 32), (12, 54)], 2, 3, False)],
    "crosses": [([(8, 10), (36, 40)], 3, 2.4, False), ([(37, 9), (8, 41)], 3, 2.4, False), ([(62, 58), (90, 90)], 3, 2.4, False), ([(91, 58), (61, 90)], 3, 2.4, False)],
    "burst": [([(50 + 20 * math.cos(a), 50 + 20 * math.sin(a)), (50 + r * math.cos(a), 50 + r * math.sin(a))], 3, 2.4, False)
              for a, r in ((i * TAU / 9 + 0.2, 46 if i % 2 else 36) for i in range(9))],
    "dots": [(path(lambda t, x=x, y=y, r=r: (x + r * t * math.cos(t * TAU * 3), y + r * t * math.sin(t * TAU * 3)), 18), 2, 0.6, True)
             for x, y, r in ((14, 60, 6), (40, 24, 8), (52, 78, 4.5), (72, 48, 6.5), (91, 16, 4))],
}


def draw(points, off, curved):
    pts = [(x + R(-off, off) * (0.5 if curved else 1), y + R(-off, off) * (0.5 if curved else 1)) for x, y in points]
    if curved:  # through the middles, so it stays round
        mids = [((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) for a, b in zip(pts, pts[1:])]
        return f"M{pts[0][0]:.1f} {pts[0][1]:.1f}" + "".join(f"Q{p[0]:.1f} {p[1]:.1f} {m[0]:.1f} {m[1]:.1f}" for p, m in zip(pts[1:], mids[1:]))
    d = f"M{pts[0][0]:.1f} {pts[0][1]:.1f}"
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):  # each line bows slightly
        d += f"Q{(x0 + x1) / 2 + R(-2, 2):.1f} {(y0 + y1) / 2 + R(-2, 2):.1f} {x1:.1f} {y1:.1f}"
    return d


folder = Path(__file__).resolve().parent.parent / "assets/images/doodles"
folder.mkdir(parents=True, exist_ok=True)
for name, strokes in SHAPES.items():
    body = "".join(f'<path stroke-width="{R(1.5, 2.9):.1f}" d="{draw(p, off, curved)}"/>' for p, times, off, curved in strokes for _ in range(times))
    (folder / f"{name}.svg").write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-6 -6 112 112" fill="none" stroke="#0d0c0a" stroke-linecap="round" stroke-linejoin="round">{body}</svg>\n')
print(f"{len(SHAPES)} doodles in {folder}")
