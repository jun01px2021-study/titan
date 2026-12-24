"""The three pictures of a landmark, all from the same render and TF2's own
textures (nothing painted):

  <id>.webp       built: the render, stray bits removed, trimmed
  <id>-plan.webp  unbuilt: the Engineer's blueprint paper with the render's
                  own edges as white lines
  <id>-hit.webp   damaged: darkened, with the game's scorch marks

The numbers are those of the first ten maps, so all maps look alike.
"""

import random

import numpy as np
from PIL import Image, ImageChops, ImageOps
from scipy import ndimage

LONGEST = 960
INK = np.array([226.0, 234.0, 255.0])
SAVE = {"quality": 82, "method": 6, "alpha_quality": 90}


def paper_blue(texture):
    """The blueprint's own blue: the darker half of its pixels (the lines on
    it are light)."""
    pixels = np.asarray(texture.convert("RGB"), dtype=np.float32)
    light = pixels.mean(axis=2)
    return pixels[light < np.median(light)].mean(axis=0)


def trim(image, share=0.02):
    """Without loose bits smaller than `share` of the largest one, cut to what
    is left."""
    alpha = np.asarray(image.getchannel("A"))
    solid = alpha > 24
    labels, count = ndimage.label(solid, structure=np.ones((3, 3)))
    if not count:
        raise ValueError("the render is empty")
    if count > 1:
        sizes = ndimage.sum(solid, labels, range(1, count + 1))
        keep = np.isin(labels, 1 + np.flatnonzero(sizes >= sizes.max() * share))
        # The soft edge next to what stays, stays too.
        keep = ndimage.binary_dilation(keep, iterations=2)
        image = image.copy()
        image.putalpha(Image.fromarray(np.where(keep, alpha, 0).astype(np.uint8)))
    left, top, right, low = image.getchannel("A").point(lambda a: 255 if a > 8 else 0).getbbox()
    pad = 6
    return image.crop(
        (max(0, left - pad), max(0, top - pad), min(image.width, right + pad), min(image.height, low + pad))
    )


def fit(image):
    scale = min(1.0, LONGEST / max(image.size))
    if scale == 1.0:
        return image
    return image.resize((round(image.width * scale), round(image.height * scale)), Image.LANCZOS)


def plan(image, blue):
    width, height = image.size
    alpha = np.asarray(image.getchannel("A"), dtype=np.float32) / 255.0
    grey = np.asarray(image.convert("RGB"), dtype=np.float32).mean(axis=2) * alpha
    edges = np.hypot(ndimage.sobel(grey, 0), ndimage.sobel(grey, 1))
    edges = np.clip((edges - 60.0) / 160.0, 0.0, 1.0)
    outline = np.clip(ndimage.sobel(alpha, 0) ** 2 + ndimage.sobel(alpha, 1) ** 2, 0.0, 1.0)
    line = np.clip(edges * 0.8 + outline, 0.0, 1.0)[..., None]
    # The faint grid of a drafting sheet.
    step = max(12, round(max(width, height) / 40))
    grid = np.zeros((height, width, 1), np.float32)
    grid[::step, :] = grid[:, ::step] = 0.12
    sheet = np.broadcast_to(blue, (height, width, 3)) * (1 - grid) + INK * grid
    sheet = sheet * (1 - line) + INK * line
    shape = ndimage.binary_dilation(alpha > 0.1, iterations=1) * 0.92
    out = Image.fromarray(np.clip(sheet, 0, 255).astype(np.uint8))
    out.putalpha(Image.fromarray((shape * 255).astype(np.uint8)))
    return out


def hit(image, scorch, seed):
    chance = random.Random(seed)
    colour = image.convert("RGB")
    colour = Image.blend(colour, ImageOps.grayscale(colour).convert("RGB"), 0.45)
    colour = ImageChops.multiply(colour, Image.new("RGB", colour.size, (150, 128, 112)))
    alpha = image.getchannel("A")
    rows, columns = np.nonzero(np.asarray(alpha) > 200)
    for _ in range(9):
        at = chance.randrange(len(columns))
        size = int(max(image.size) * chance.uniform(0.12, 0.26))
        mark = scorch.resize((size, size), Image.LANCZOS).rotate(chance.uniform(0, 360))
        # The mark is dark smoke on clear: only its darkness goes in.
        dark = Image.new("RGB", mark.size, (255, 255, 255))
        dark.paste(mark.convert("RGB"), (0, 0), mark)
        x, y = int(columns[at]) - size // 2, int(rows[at]) - size // 2
        under = colour.crop((x, y, x + size, y + size))
        colour.paste(ImageChops.multiply(under, dark), (x, y))
    out = colour.convert("RGBA")
    out.putalpha(alpha)
    return out


def looks(render, paper, scorch, seed):
    """{"": built, "-plan": blueprint, "-hit": scorched} from one render."""
    built = fit(trim(render))
    return {"": built, "-plan": plan(built, paper_blue(paper)), "-hit": hit(built, scorch, seed)}
