"""Draws the Windows 95 style pointers in assets/cursors/, used on the desk computer.
X is black, o is white. Each is saved at normal size and doubled (@2x) for sharp screens.

    python3 tools/cursors.py      (needs Pillow: pip install pillow)
"""
from pathlib import Path
from PIL import Image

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
    img = Image.new("RGBA", (32, 32))
    for y, row in enumerate(art.strip("\n").split("\n")):
        for x, c in enumerate(row):
            if c in COLORS: img.putpixel((x, y), COLORS[c])
    img.save(out / f"{name}.png", optimize=True)
    img.resize((64, 64), Image.NEAREST).save(out / f"{name}@2x.png", optimize=True)
