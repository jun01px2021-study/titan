"""Writes a theme's pictures, and checks that none is missing or too heavy.

  THEME_OUT=out python pictures.py skull-island --passes passes

The scene's file in arts/ draws them: art.view(name) gives the passes, art.save
writes one WebP. A sheet of everything comes along for the eye.
"""

import argparse
import os
import sys

import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import mix  # noqa: E402
import scenes  # noqa: E402

# What every theme has, and its size; the scene's own layers come on top.
EVERY = {
    "day": (1920, 1200),
    "night": (1920, 1200),
    "day-phone": (900, 1600),
    "night-phone": (900, 1600),
    "banner-day": (1600, 400),
    "banner-night": (1600, 400),
    "thumb-day": (480, 300),
    "thumb-night": (480, 300),
    "backdrop-day": (176, 176),
    "backdrop-night": (176, 176),
    "plate-day": (320, 80),
    "plate-night": (320, 80),
    "frame": (264, 264),
}
SHOWN = {"page": (1920, 1200), "banner": (1600, 400)}


class Art:
    def __init__(self, theme, passes, out, drawn=None):
        self.theme, self.passes, self.out = theme, passes, out
        self.drawn = drawn  # the scene's file in arts/
        self.views, self.saved = {}, {}
        os.makedirs(out, exist_ok=True)

    def has(self, name):
        return os.path.isdir(os.path.join(self.passes, name))

    def view(self, name):
        if name not in self.views:
            size = scenes.view(self.theme, name)["size"]
            self.views[name] = mix.View(os.path.join(self.passes, name), size)
        return self.views[name]

    def save(self, picture, name, quality=80, size=None):
        """One WebP; `size` makes it smaller (soft light needs few pixels)."""
        if size:
            picture = mix.fit(picture, size) if picture.shape[-1] == 4 else mix.resize(picture, size)
        path = os.path.join(self.out, f"{name}.webp")
        made = mix.image(picture)
        made.save(path, quality=quality, method=6, alpha_quality=86)
        self.saved[name] = made
        print(f"{name}: {made.width}x{made.height}, {os.path.getsize(path) / 1024:.0f} KB", flush=True)

    def middle(self, picture, view):
        """The part of a layer picture that shows when nothing is shifted."""
        width, height = SHOWN.get(view, picture.shape[1::-1])
        top, left = (picture.shape[0] - height) // 2, (picture.shape[1] - width) // 2
        return picture[top : top + height, left : left + width]

    def faults(self):
        out = [f"{name} is missing" for name in EVERY if name not in self.saved]
        for name, size in EVERY.items():
            if name in self.saved and self.saved[name].size != size:
                out.append(f"{name} is {self.saved[name].size}, not {size}")
        return out

    def sheet(self, path, across=5, cell=(380, 240)):
        """Every picture, small, over light and dark squares."""
        names = sorted(self.saved)
        rows = -(-len(names) // across)
        page = Image.new("RGB", (across * cell[0], rows * (cell[1] + 18)), "#101010")
        write = ImageDraw.Draw(page)
        for number, name in enumerate(names):
            x, y = number % across * cell[0], number // across * (cell[1] + 18)
            made = self.saved[name].convert("RGBA")
            made.thumbnail((cell[0] - 6, cell[1]))
            under = np.indices((made.height, made.width)).sum(0) // 12 % 2 * 40 + 60
            under = Image.fromarray(under.astype(np.uint8)).convert("RGBA")
            page.paste(Image.alpha_composite(under, made).convert("RGB"), (x, y + 16))
            write.text((x + 2, y + 2), name, fill="white")
        page.save(path)


def look(theme, passes, out):
    """Every view by night and by day in the scene's own LOOK, and every
    lamp alone, small."""
    art = Art(theme, passes, out)
    for name in theme.VIEWS:
        if not art.has(name):
            continue
        view = art.view(name)
        layers = [layer for layer in getattr(theme, "ORDER", view.names) if layer in view.names] or view.names
        for mode, (lamps, sky) in theme.LOOK.items():
            page = mix.screen(mix.ramp(view.size, sky, 0.7))
            for layer in layers:
                page = mix.put(page, view.shown(layer, view.light(layer, lamps)))
            mix.image(page).save(os.path.join(out, f"look-{name}-{mode}.png"))
        for layer in layers:
            for group in theme.LOOK["night"][0] | theme.LOOK["day"][0]:
                light = view.one(layer, group)
                if light.max() > 0:
                    made = mix.image(mix.screen(light)).resize((view.width // 4, view.height // 4))
                    made.save(os.path.join(out, f"pass-{name}-{layer}-{group}.jpg"))


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("scene")
    parser.add_argument("--passes", default="passes")
    parser.add_argument("--out", default="out")
    parser.add_argument("--look", action="store_true", help="plain day and night views only")
    parser.add_argument("--strict", action="store_true", help="fail when a picture is missing")
    args = parser.parse_args()
    if args.look:
        look(scenes.load(args.scene), args.passes, args.out)
        return
    drawn = scenes.art(args.scene)
    art = Art(scenes.load(args.scene), args.passes, os.path.join(args.out, args.scene), drawn)
    drawn.art(art)
    art.sheet(os.path.join(args.out, "sheet.png"))
    faults = art.faults()
    print("\n".join(faults) or "all pictures are there")
    if args.strict and faults:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
