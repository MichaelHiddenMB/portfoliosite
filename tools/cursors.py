"""Draws the Windows 95 style pointers in assets/cursors/, used on the desk computer.
X is black, o is white. Each is saved at SIZE and doubled (@2x) for sharp screens.
After changing SIZE, update the tip of the hand in css/monitor.css (6 x SIZE).

    python3 tools/cursors.py      (needs Pillow: pip install pillow)
"""
from pathlib import Path
from PIL import Image

SIZE = 2  # 1 is the original Windows 95 size; keep it a whole number so the pixels stay even

ARROW = """
X
XX
XoX
XooX
XoooX
XooooX
XoooooX
XooooooX
XoooooooX
XooooooooX
XoooooXXXXX
XooXooX
XoX XooX
XX  XooX
X    XooX
     XooX
      XooX
      XooX
       XX
"""
HAND = """
     XX
    XooX
    XooX
    XooX
    XooX
    XooXXX
    XooXooXXX
    XooXooXooXX
    XooXooXooXoX
XXX XooXooXooXooX
XooXXooooooooXooX
XoooXoooooooooooX
 XooXoooooooooooX
  XoXoooooooooooX
  XoooooooooooooX
   XooooooooooooX
   XoooooooooooX
    XooooooooooX
    XooooooooooX
     XooooooooX
     XooooooooX
     XXXXXXXXXX
"""
COLORS = {"X": (0, 0, 0, 255), "o": (255, 255, 255, 255)}
out = Path(__file__).resolve().parent.parent / "assets/cursors"
for name, art in {"arrow": ARROW, "hand": HAND}.items():
    rows = art.strip("\n").split("\n")
    w, h = max(map(len, rows)), len(rows)
    img = Image.new("RGBA", (w, h))
    for y, row in enumerate(rows):
        for x, c in enumerate(row):
            if c in COLORS: img.putpixel((x, y), COLORS[c])
    for end, n in ("", SIZE), ("@2x", SIZE * 2):
        img.resize((w * n, h * n), Image.NEAREST).save(out / f"{name}{end}.png", optimize=True)
