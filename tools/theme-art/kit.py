"""The pictures every theme has, from the few a scene draws itself.

A file in arts/ gives layers(art, view, mode): {name: picture} from back to front, the
way living-scene.tsx stacks them, and this writes them all: the layers of the
page and the banner, the still pictures, tile, backdrop and nameplate. What a
scene may say:

  SOFT    names of layers of light and fog: drawn at half size
  QUALITY {name: quality} of a layer's WebP (78 when not named)
  STILL   {name: strength} in the still picture (1 when not named)
  BAKED   names of what only the still pictures show, as the canvas draws it
  CROPS   {"thumb" | "backdrop" | "plate": (view, left, top, width)} in pixels
  CARDS   {name: layers of light} of the shop tile, to fade over its picture
"""

import functools

import numpy as np

import mix
from pictures import EVERY

MODES = ("night", "day")
PREFIX = {"page": "", "banner": "banner-"}
QUALITY = {"sky": 74}


def whole(layers, still, skip=()):
    """The layers on top of each other."""
    page = None
    for name, layer in layers.items():
        if name in skip:
            continue
        page = layer[..., :3] if page is None else mix.put(page, layer, still.get(name, 1))
    return page


def crop(page, left, top, width, size):
    """A part of a picture in the shape of `size`."""
    height = round(width * size[1] / size[0])
    part = page[top : top + height, left : left + width]
    if part.shape[:2] != (height, width):
        raise ValueError(f"the crop {left}, {top}, {width} leaves the picture {page.shape[1]}x{page.shape[0]}")
    return (mix.fit if page.shape[-1] == 4 else mix.resize)(part, size)


def write(art):
    theme = art.drawn
    soft, still = getattr(theme, "SOFT", ()), getattr(theme, "STILL", {})
    baked = getattr(theme, "BAKED", ())
    qualities = QUALITY | getattr(theme, "QUALITY", {})
    crops, cards = {}, getattr(theme, "CARDS", {})
    for what, (view, *_) in theme.CROPS.items():
        crops.setdefault(view, []).append(what)
    for view in dict.fromkeys(("page", "banner", "phone", *crops)):
        for mode in MODES:
            layers = theme.layers(art, art.view(view), mode)
            page = whole(layers, still)
            for name, layer in layers.items() if view in PREFIX else ():
                if name in baked:
                    continue
                half = (layer.shape[1] // 2, layer.shape[0] // 2) if name in soft else None
                quality = 60 if name in soft else qualities.get(name, 78)
                art.save(layer, f"{PREFIX[view]}{name}-{mode}", quality, half)
            for what in crops.get(view, ()):
                name = f"{what}-{mode}"
                art.save(crop(page, *theme.CROPS[what][1:], EVERY[name]), name, 84)
                for card, lights in cards.items() if what == "thumb" else ():
                    shining = functools.reduce(mix.put, (layers[light] for light in lights))
                    art.save(crop(shining, *theme.CROPS[what][1:], EVERY[name]), f"card-{card}-{mode}", 60)
            if view == "phone":
                art.save(page, f"{mode}-phone", 78)
            elif view in PREFIX:
                art.save(art.middle(page, view), mode if view == "page" else f"banner-{mode}", 78)


def cells(pictures, size, across):
    """Small pictures on one sheet, row by row, each inside a cell of `size`."""
    width, height = size
    rows = -(-len(pictures) // across)
    sheet = np.zeros((rows * height, across * width, 4), np.float32)
    for number, picture in enumerate(pictures):
        scale = min(width / picture.shape[1], height / picture.shape[0])
        fitted = mix.fit(picture, (max(1, round(picture.shape[1] * scale)), max(1, round(picture.shape[0] * scale))))
        y = number // across * height + (height - fitted.shape[0]) // 2
        x = number % across * width + (width - fitted.shape[1]) // 2
        sheet[y : y + fitted.shape[0], x : x + fitted.shape[1]] = fitted
    return sheet


def trim(picture, edge=2):
    """Only the part of a picture that shows."""
    rows, columns = np.where(picture[..., 3] > 0.01)
    if not len(rows):
        return picture
    top, left = max(0, rows.min() - edge), max(0, columns.min() - edge)
    return picture[top : rows.max() + 1 + edge, left : columns.max() + 1 + edge]


def shine(view, layer, group, colour, soft, strength=0.8):
    """Something that glows, with the light in the air around it; without a
    colour it keeps its own."""
    core = np.minimum(view.one(layer, group), 2.0)
    core = core if colour is None else core.max(-1, keepdims=True) * mix.rgb(colour)
    return mix.glow((core + halo(core, soft) * 1.2 + halo(core, soft * 3) * 0.8) * strength)


def halo(light, soft):
    """Coloured light spread over the air."""
    return np.stack([mix.blur(light[..., i], soft) for i in range(3)], -1)
