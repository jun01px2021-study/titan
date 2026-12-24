"""Mixes the light passes of render.py into pictures. Light is added in
linear numbers and only turned into screen colours at the end, so a scene
gives every lamp its colour and strength here, for day and for night.

  view = View("passes/page")
  hill = view.light("hill", {"moon": ("#9dbbe8", 0.4), "sky": ("#5f7fb4", 0.2)})
  picture = view.shown("hill", fog(hill, view.depth("hill"), "#3a3358", 3000))

Pictures are float arrays, rows by columns by red, green, blue, cover (0..1).
"""

import os

import numpy as np
from PIL import Image
from scipy import ndimage

blur = ndimage.gaussian_filter


def srgb(value):
    """Linear light as a screen colour."""
    value = np.asarray(value, np.float32)
    return np.where(value <= 0.0031308, value * 12.92, 1.055 * np.maximum(value, 1e-9) ** (1 / 2.4) - 0.055)


def linear(value):
    value = np.asarray(value, np.float32)
    return np.where(value <= 0.04045, value / 12.92, ((value + 0.055) / 1.055) ** 2.4)


def rgb(text):
    """ "#rrggbb" as linear light."""
    return linear([int(text[i : i + 2], 16) / 255 for i in (1, 3, 5)])


def film(value):
    """Bright light rolls off softly, as on film."""
    value = np.maximum(value, 0)
    return np.clip(value * (2.51 * value + 0.03) / (value * (2.43 * value + 0.59) + 0.14), 0, 1)


def screen(light, exposure=1.0):
    return srgb(film(np.asarray(light, np.float32) * exposure))


class View:
    """One view's passes. Quick renders are blown up to the full size, so the
    mixing never sees a difference."""

    def __init__(self, folder, size=None):
        self.folder, self.name, self._layers = folder, os.path.basename(folder), {}
        self.names = sorted(f[:-4] for f in os.listdir(folder) if f.endswith(".npz"))
        self.size = size  # (width, height)

    def _load(self, layer):
        if layer in self._layers:
            return self._layers[layer]
        with np.load(os.path.join(self.folder, f"{layer}.npz")) as stored:
            left, top, width, height = stored["frame"]
            full = {}
            for key in stored.files:
                if key == "frame":
                    continue
                part = stored[key].astype(np.float32)
                page = np.zeros((height, width, *part.shape[2:]), np.float32)
                if key == "depth":
                    page[:] = 6e4
                page[top : top + part.shape[0], left : left + part.shape[1]] = part
                full[key] = resize(page, self.size, sharp=key == "depth") if self.size else page
            # A soft edge has no depth of its own: it is where its thing is.
            near = ndimage.minimum_filter(full["depth"], 5)
            full["depth"] = np.where(full["alpha"] < 0.98, near, full["depth"])
        self._layers[layer] = full
        return full

    @property
    def width(self):
        return self.size[0] if self.size else self.alpha(self.names[0]).shape[1]

    @property
    def height(self):
        return self.size[1] if self.size else self.alpha(self.names[0]).shape[0]

    def alpha(self, layer):
        return np.clip(self._load(layer)["alpha"], 0, 1)[..., None]

    def depth(self, layer):
        """How far away it is, in the game's units."""
        return self._load(layer)["depth"][..., None]

    def one(self, layer, group):
        """The light of one lamp or group alone, linear, cover multiplied in."""
        found = self._load(layer).get(group)
        return np.maximum(found, 0) if found is not None else np.zeros((*self.alpha(layer).shape[:2], 3), np.float32)

    def light(self, layer, lamps):
        """The lamps added up: {name: (colour, strength)}."""
        total = np.zeros((*self.alpha(layer).shape[:2], 3), np.float32)
        for name, (colour, strength) in lamps.items():
            total += self.one(layer, name) * rgb(colour) * strength
        return total

    def fog(self, layer, light, colour, start, thick):
        """Mist that thickens with distance: from `start`, and 63% of it
        `thick` units further on."""
        amount = 1 - np.exp(-np.maximum(self.depth(layer) - start, 0) / thick)
        return light * (1 - amount) + rgb(colour) * amount * self.alpha(layer)

    def shown(self, layer, light, exposure=1.0):
        return picture(light, self.alpha(layer), exposure)

    def added(self, layer, light, more, exposure=1.0):
        """`more` light as a picture of its own, to fade in over the layer."""
        return lit(light, self.alpha(layer), more, exposure)


def picture(light, alpha, exposure=1.0):
    """Linear light with its cover multiplied in, as a screen picture."""
    colour = screen(light / np.maximum(alpha, 0.02), exposure)
    return np.concatenate([colour, np.clip(alpha, 0, 1)], -1).astype(np.float32)


def lit(light, alpha, more, exposure=1.0):
    solid = np.maximum(alpha, 0.02)
    base, bright = screen(light / solid, exposure), screen((light + more) / solid, exposure)
    cover = np.clip(((bright - base) / np.maximum(1 - base, 0.02)).max(-1, keepdims=True), 0, 1)
    cover = np.where(cover < 0.012, 0, cover)
    colour = np.clip((bright - (1 - cover) * base) / np.maximum(cover, 1e-3), 0, 1)
    return np.concatenate([colour, cover * np.clip(alpha, 0, 1)], -1).astype(np.float32)


def glow(light, exposure=1.0):
    """Light on nothing (sparks, a halo) as a picture that covers as much as
    it shines."""
    colour = screen(light, exposure)
    cover = colour.max(-1, keepdims=True)
    cover = np.where(cover < 0.012, 0, cover)
    return np.concatenate([np.clip(colour / np.maximum(cover, 1e-3), 0, 1), cover], -1).astype(np.float32)


def put(under, over, strength=1.0):
    """A picture over another; the lower one keeps its own cover if it has one."""
    cover = over[..., 3:] * strength
    if under.shape[-1] == 3:
        return under * (1 - cover) + over[..., :3] * cover
    total = cover + under[..., 3:] * (1 - cover)
    colour = over[..., :3] * cover + under[..., :3] * under[..., 3:] * (1 - cover)
    return np.concatenate([colour / np.maximum(total, 1e-4), total], -1)


def spread(under, over, reach):
    """Carries a picture on for `reach` pixels behind what stands before it,
    so no gap opens when the nearer layer shifts."""
    hidden = (under[..., 3] < 0.98) & (over[..., 3] > 0.98)
    far, (row, column) = ndimage.distance_transform_edt(under[..., 3] < 0.98, return_indices=True)
    fill = hidden & (far <= reach)
    out = under.copy()
    out[fill] = under[row[fill], column[fill]]
    out[fill, 3] = 1
    return out


def join(parts):
    """Pictures of layers that stand among each other: [(picture, depth)],
    the nearer one on top at every pixel."""
    total, depth = parts[0]
    for picture, far in parts[1:]:
        nearer = far < depth
        total = np.where(nearer, put(total, picture), put(picture, total))
        depth = np.where(nearer, far, depth)
    return total


def resize(value, size, sharp=False):
    """Any float array to (width, height), one channel at a time; `sharp`
    makes no numbers between two pixels."""
    width, height = size
    if value.shape[:2] == (height, width):
        return value

    def one(channel):
        how = Image.Resampling.LANCZOS if channel.shape[1] > width else Image.Resampling.BICUBIC
        how = Image.Resampling.NEAREST if sharp else how
        return np.asarray(Image.fromarray(channel.astype(np.float32)).resize((width, height), how))

    if value.ndim == 2:
        return one(value)
    return np.stack([one(value[..., i]) for i in range(value.shape[-1])], -1)


def fit(source, size):
    """A picture with cover in another size, without dark edges."""
    flat = source.copy()
    flat[..., :3] *= flat[..., 3:]
    flat = resize(flat, size)
    cover = np.clip(flat[..., 3:], 0, 1)
    return np.concatenate([np.clip(flat[..., :3] / np.maximum(cover, 1e-3), 0, 1), cover], -1)


def place(size, source, at, strength=1.0):
    """The picture at a place of an empty one of `size` (width, height)."""
    width, height = size
    out = np.zeros((height, width, 4), np.float32)
    left, top = int(at[0]), int(at[1])
    rows, columns = source.shape[:2]
    y0, y1, x0, x1 = max(top, 0), min(top + rows, height), max(left, 0), min(left + columns, width)
    if y1 > y0 and x1 > x0:
        out[y0:y1, x0:x1] = source[y0 - top : y1 - top, x0 - left : x1 - left]
        out[..., 3] *= strength
    return out


def image(array):
    return Image.fromarray((np.clip(array, 0, 1) * 255 + 0.5).astype(np.uint8))


def noise(size, across, down, seed, octaves=6):
    """Soft random hills: `across` and `down` are the largest bump in pixels."""
    width, height = size
    random, total, sum_, strength = np.random.default_rng(seed), 0, 0, 1.0
    for _ in range(octaves):
        spots = random.normal(size=(max(4, int(height / down) + 3), max(4, int(width / across) + 3)))
        zoom = (height / (spots.shape[0] - 2), width / (spots.shape[1] - 2))
        total = total + ndimage.zoom(spots, zoom, order=3)[:height, :width] * strength
        sum_ += strength
        strength, across, down = strength * 0.52, across / 2, down / 2
        if across < 2 or down < 2:
            break
    return (total / sum_).astype(np.float32)


def ramp(size, stops, horizon=1.0):
    """A sky from top to bottom: [(how far down to the horizon, "#rrggbb")]."""
    width, height = size
    down = (np.arange(height) + 0.5) / height / horizon
    colours = np.array([rgb(colour) for _, colour in stops])
    column = np.stack([np.interp(down, [at for at, _ in stops], colours[:, i]) for i in range(3)], -1)
    return np.broadcast_to(column[:, None], (height, width, 3)).astype(np.float32)


def stars(size, count, horizon=1.0, seed=6):
    """Points of light that thin out towards the horizon, linear."""
    width, height = size
    random = np.random.default_rng(seed)
    count = int(count * width * height / (1920 * 1200))
    x, y = random.random(count) * width, random.random(count) ** 1.3 * height * horizon * 0.85
    sky = np.zeros((height, width), np.float32)
    sky[np.minimum(y, height - 1).astype(int), x.astype(int)] += np.minimum(random.pareto(2.2, count) * 0.1 + 0.04, 1.1)
    sky += blur(np.where(sky > 0.35, sky, 0), max(width, height) / 1800) * 3
    fade = np.clip(1.1 - np.arange(height) / height / horizon, 0, 1)[:, None]
    return (sky * fade)[..., None] * np.array([0.85, 0.92, 1.0], np.float32)
