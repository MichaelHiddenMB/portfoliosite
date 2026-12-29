"""Makes assets/card-previews.webp: every card, small, on one picture.
The binder shows these until the sharp images arrive. Run it again after adding or changing card images:

    python3 tools/card_previews.py      (needs Pillow: pip install pillow)

Cards sit in order of the number their file name starts with, so data/cards.js can be rearranged freely.
"""
from pathlib import Path
from PIL import Image

COLS, W, H = 15, 105, 147  # same as PREVIEW in js/binder.js
ROOT = Path(__file__).resolve().parent.parent

files = {int(f.name.split("-")[0]) - 1: f for f in (ROOT / "assets/cards").glob("*.webp")}
sheet = Image.new("RGB", (COLS * W, (max(files) // COLS + 1) * H), "#24272d")
for i, f in files.items():
    with Image.open(f) as card:
        small = card.convert("RGB").resize((W, H), Image.LANCZOS)
    sheet.paste(small, (i % COLS * W, i // COLS * H))
out = ROOT / "assets/card-previews.webp"
sheet.save(out, quality=55, method=6)
print(f"{len(files)} cards, {sheet.width}x{sheet.height}, {out.stat().st_size // 1024} KB")
