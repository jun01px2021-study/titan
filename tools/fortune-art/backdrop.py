"""The ground and the sky of a map's scene, from the map's own textures, and
the plain colours the site shows under them."""

import itertools

import numpy as np
from PIL import Image

GROUND = 512
SKY_WIDTH, SKY_HEIGHT = 512, 256


def ground(texture):
    return texture.convert("RGB").resize((GROUND, GROUND), Image.LANCZOS)


def _side(texture):
    """One side of the skybox; a square one keeps only what is above the
    horizon, its top half."""
    image = texture.convert("RGB")
    if image.height == image.width:
        image = image.crop((0, 0, image.width, image.height // 2))
    return np.asarray(image.resize((SKY_WIDTH, SKY_HEIGHT), Image.LANCZOS), dtype=np.float32)


def _step(left, right):
    """How much the picture jumps where two sides meet."""
    return float(np.abs(left[:, -2:].mean(1) - right[:, :2].mean(1)).mean())


def _soften(strip, at, half):
    """Fades the columns around a join into each other, round the end too."""
    columns = [(at + offset) % strip.shape[1] for offset in range(-half, half)]
    left, right = strip[:, columns[0]].copy(), strip[:, columns[-1]].copy()
    for number, column in enumerate(columns):
        share = number / (len(columns) - 1)
        strip[:, column] = 0.5 * strip[:, column] + 0.5 * (left * (1 - share) + right * share)


def sky(textures):
    """The sides as one strip that goes round without a seam: in the order and
    the way round in which their edges meet best. A sky with one picture for
    all sides is that picture and its mirror image."""
    sides = [_side(texture) for texture in textures]
    if len(sides) == 1:
        strip = np.concatenate([sides[0], sides[0][:, ::-1]], axis=1)
        return Image.fromarray(strip.astype(np.uint8))
    count, best = len(sides), None
    for order in itertools.permutations(range(1, count)):
        for turned in itertools.product((False, True), repeat=count):
            row = [sides[n][:, ::-1] if flip else sides[n] for n, flip in zip((0, *order), turned)]
            step = sum(_step(row[n], row[(n + 1) % count]) for n in range(count))
            if best is None or step < best[0]:
                best = (step, row)
    step, row = best
    strip = np.concatenate(row, axis=1)
    for number in range(count):
        _soften(strip, number * SKY_WIDTH, 48 if step > 3 else 12)
    return Image.fromarray(np.clip(strip, 0, 255).astype(np.uint8))


def _hex(pixels):
    return "#" + "".join(f"{round(float(value)):02x}" for value in pixels.reshape(-1, 3).mean(0))


def colours(ground_image, sky_image):
    """The ground's mean colour, the sky's at the horizon and at the top."""
    strip = np.asarray(sky_image, dtype=np.float32)
    tenth = strip.shape[0] // 10
    return {
        "ground": _hex(np.asarray(ground_image, dtype=np.float32)),
        "haze": _hex(strip[-tenth:]),
        "sky": _hex(strip[:tenth]),
    }
