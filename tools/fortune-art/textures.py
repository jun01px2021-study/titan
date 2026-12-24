"""The materials of one landmark, ready to be read a point at a time."""

import math

import numpy as np

# The game's black that closes a building from above, as the first ten maps
# show it: a little lighter than black, so its shape can be seen.
BLACK = (0.11, 0.095, 0.085)
STEPS = 12


def to_linear(value):
    return np.where(value <= 0.04045, value / 12.92, ((value + 0.055) / 1.055) ** 2.4)


def to_srgb(value):
    return np.where(value <= 0.0031308, value * 12.92, 1.055 * np.maximum(value, 1e-9) ** (1 / 2.4) - 0.055)


_LINEAR = to_linear(np.arange(256) / 255).astype(np.float32)


def _halves(image):
    """The texture and every half size of it, down to one pixel."""
    out = [image]
    while max(out[-1].shape[:2]) > 1 and len(out) < STEPS:
        last = out[-1]
        height, width = last.shape[:2]
        tall, wide = max(1, height // 2), max(1, width // 2)
        rows, columns = height // tall if height > 1 else 1, width // wide if width > 1 else 1
        cut = last[: tall * rows, : wide * columns]
        out.append(cut.reshape(tall, rows, wide, columns, 4).mean((1, 3)))
    return out


def _tint(colour):
    return [1.0] * 3 if not colour else [(int(colour[i : i + 2], 16) / 255) ** 2.2 for i in (1, 3, 5)]


class Textures:
    """Every texture the materials `used` ask for, in one long row of pixels
    in linear light. Half floats: a landmark can have 3 GB of them otherwise."""

    def __init__(self, pack, used):
        materials = pack.materials
        self.base = np.array([m["base"] for m in materials])
        self.over = np.array([m["blend"] for m in materials])
        self.see_through = np.array([m["alpha"] != "solid" for m in materials])
        self.two_sided = np.array([m["two"] for m in materials], bool)
        self.tint = np.array([_tint(m["tint"]) for m in materials], np.float32)
        flat = [BLACK if "toolsblack" in m["path"] else m["flat"] or (-1, 0, 0) for m in materials]
        self.flat = np.array(flat, np.float32)
        # pack.py gives a material without a picture a plain grey.
        self.lost = np.array(
            [m["base"] < 0 and not m.get("water") and "toolsblack" not in m["path"] for m in materials]
        )
        numbers = {int(n) for n in np.concatenate([self.base[used], self.over[used]]) if n >= 0}
        count = max(numbers, default=0) + 1
        self.start = np.zeros((count, STEPS), np.int64)
        self.size = np.ones((count, STEPS, 2), np.int64)
        self.steps = np.zeros(count, int)
        rows, at = [], 0
        for number in sorted(numbers):
            picture = pack.picture(number)
            if picture is None:
                raise SystemExit(f"texture {number} of the pack cannot be read")
            pixels = np.asarray(picture.convert("RGBA"))
            alpha = pixels[..., 3:].astype(np.float32) / 255
            levels = _halves(np.concatenate([_LINEAR[pixels[..., :3]], alpha], -1))
            self.steps[number] = len(levels)
            for step, level in enumerate(levels):
                height, width = level.shape[:2]
                self.start[number, step], self.size[number, step] = at, (width, height)
                rows.append(level.reshape(-1, 4).astype(np.float16))
                at += width * height
        self.pixels = np.concatenate(rows) if rows else np.zeros((1, 4), np.float16)

    def read(self, numbers, uv, density, pixel, chance):
        """The colour and the alpha at every spot; white where there is no
        texture. `density` is how much of the texture one square unit shows,
        `pixel` how many units one pixel of the picture is."""
        out = np.ones((len(numbers), 4), np.float32)
        rows = np.flatnonzero(numbers >= 0)
        if not len(rows):
            return out
        numbers, uv = numbers[rows], uv[rows]
        whole = self.size[numbers, 0]
        # Halfway between two sizes the dice choose, which looks like a mix.
        step = 0.5 * np.log2(np.maximum(density[rows] * whole[:, 0] * whole[:, 1], 1e-9))
        step += math.log2(pixel) + chance.random(len(rows)) - 0.5
        step = np.clip(np.floor(step), 0, self.steps[numbers] - 1).astype(int)
        size = self.size[numbers, step]
        spot = np.floor((uv % 1.0) * size + chance.random(uv.shape) - 0.5).astype(np.int64) % size
        out[rows] = self.pixels[self.start[numbers, step] + spot[:, 1] * size[:, 0] + spot[:, 0]]
        return out
