"""Draws the item picture of a music item: its cover on a record sleeve, the
record sliding out (titantf/titan#1736).

    python3 draw.py <covers dir> <out dir>

Every <covers dir>/<slug>.(jpg|png) becomes <out>/items/music/<slug>.png (384px),
<out>/items-256/music/<slug>.webp and <out>/items-512/music/<slug>.webp, the
three files the site uses for item art. The record is the one of the drawn
pictures (apps/web/public/art/drawn).
Needs Pillow.
"""

import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

DRAWN = Path(__file__).resolve().parents[2] / "apps/web/public/art/drawn"
SIZE = 768  # drawn at twice the size of the picture
UNIT = SIZE / 128
SLEEVE = {"side": 92, "x": 3}
RECORD = {"side": 104, "x": 24}


def units(value):
    return round(value * UNIT)


def square(cover):
    """The middle of a cover that is not quite square."""
    side = min(cover.size)
    left, top = (cover.width - side) // 2, (cover.height - side) // 2
    return cover.crop((left, top, left + side, top + side))


def record(colour, drawn):
    """The record with its paper label in the cover's colour."""
    disc = Image.open(drawn / "record.webp").convert("RGBA")
    label = Image.open(drawn / "record-a.webp").convert("RGBA")
    paint = Image.new("RGBA", label.size, (*colour, 255))
    red, green, blue, alpha = label.split()
    tint = [
        band.point(lambda v, c=c: v * c // 255)
        for band, c in zip((red, green, blue), paint.getpixel((0, 0)))
    ]
    disc.alpha_composite(Image.merge("RGBA", (*tint, alpha)))
    side = units(RECORD["side"])
    return disc.resize((side, side), Image.LANCZOS)


def draw(cover, drawn=DRAWN):
    side = units(SLEEVE["side"])
    face = square(cover.convert("RGB")).resize((side, side), Image.LANCZOS)
    colour = face.resize((1, 1), Image.BOX).getpixel((0, 0))
    art = Image.new("RGBA", (SIZE, SIZE))
    disc = record(colour, drawn)
    art.alpha_composite(disc, (units(RECORD["x"]), (SIZE - disc.height) // 2))
    left, top = units(SLEEVE["x"]), (SIZE - side) // 2
    box = (left, top, left + side - 1, top + side - 1)
    shadow = Image.new("RGBA", art.size)
    ImageDraw.Draw(shadow).rectangle(
        (box[0], box[1] + 4, box[2] + 8, box[3] + 10), fill=(0, 0, 0, 150)
    )
    art.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(7)))
    art.paste(face, (left, top))
    # A thin light edge, so a black cover still reads on the dark theme.
    edge = Image.new("RGBA", art.size)
    ImageDraw.Draw(edge).rectangle(box, outline=(255, 255, 255, 56), width=3)
    art.alpha_composite(edge)
    return art


def main():
    covers, out = Path(sys.argv[1]), Path(sys.argv[2])
    drawn = Path(sys.argv[3]) if len(sys.argv) > 3 else DRAWN
    full = out / "items/music"
    # The WebP copies by their size, both smaller than the drawing (SIZE).
    copies = {side: out / f"items-{side}/music" for side in (256, 512)}
    for folder in (full, *copies.values()):
        folder.mkdir(parents=True, exist_ok=True)
    for path in sorted(covers.iterdir()):
        if path.suffix not in {".jpg", ".png"}:
            continue
        with Image.open(path) as cover:
            art = draw(cover, drawn)
        art.resize((384, 384), Image.LANCZOS).save(
            full / f"{path.stem}.png", optimize=True
        )
        for side, folder in copies.items():
            art.resize((side, side), Image.LANCZOS).save(
                folder / f"{path.stem}.webp", quality=80, method=6
            )


if __name__ == "__main__":
    main()
