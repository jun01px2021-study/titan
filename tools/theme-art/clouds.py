"""Pictures of things without a shape: puffs of smoke, steam and dust, falling
snow. Drawn from noise, lit from one side, linear colours in."""

import numpy as np
from scipy import ndimage

import mix
import scenes
from tf_places import looking


def puffs(count, light, dark, size=192, seed=3, wispy=0.55, sun=(-0.6, -0.8)):
    """Clouds of smoke, each another one: `light` on the side of the sun."""
    y, x = (np.mgrid[0:size, 0:size] + 0.5) / size * 2 - 1
    out = []
    for number in range(count):
        bumps = mix.noise((size, size), size / 3, size / 3, seed + number, 5)
        bumps = bumps / max(1e-6, np.abs(bumps).max())
        thick = np.clip((1 - np.hypot(x, y * 1.05)) * 1.5 - 0.35 + bumps * wispy, 0, 1)
        # Light goes through thin smoke and stops at what is in its way.
        shade = np.zeros_like(thick)
        for step in (0.05, 0.1, 0.18):
            shade += ndimage.shift(mix.blur(thick, size / 60), (-sun[1] * step * size, -sun[0] * step * size), order=1)
        bright = np.exp(-shade * 0.75)[..., None]
        colour = mix.rgb(dark) * (1 - bright) + mix.rgb(light) * bright
        edge = np.clip((1 - np.maximum(np.abs(x), np.abs(y))) * 12, 0, 1)
        cover = (1 - np.exp(-thick * 3.2)) * edge
        out.append(np.concatenate([mix.srgb(colour), cover[..., None]], -1).astype(np.float32))
    return out


def column(size, path, wide, light, dark, seed=3, count=46, sun=(-0.6, -0.8), power=0.8):
    """Smoke that climbs along `path`, a line of (x, y) from the fire up;
    `wide` is its size in pixels at the bottom and at the top."""
    made, random = puffs(6, light, dark, seed=seed, sun=sun), np.random.default_rng(seed)
    out = np.zeros((size[1], size[0], 4), np.float32)
    places = np.linspace(0, 1, len(path))
    for up in np.linspace(1, 0, count):
        big = (wide[0] + (wide[1] - wide[0]) * up) * random.uniform(0.8, 1.2)
        x, y = (np.interp(up, places, [at[i] for at in path]) + random.normal(0, 0.1) * big for i in (0, 1))
        one = made[random.integers(6)][:, :: random.choice((-1, 1))]
        one = mix.fit(one, (max(8, int(big)),) * 2)
        # It thins out on its way up.
        out = mix.put(out, mix.place(size, one, (x - big / 2, y - big / 2)), power * (1 - up) ** 0.7)
    return out


def snow(size, count, wide, colour="#ffffff", seed=5):
    """A square of falling flakes that repeats on every side."""
    random = np.random.default_rng(seed)
    y, x = np.mgrid[0:size, 0:size] + 0.5
    cover = np.zeros((size, size), np.float32)
    for left, top, big, strong in random.random((count, 4)):
        radius = wide * (0.55 + 0.9 * big**2)
        across = np.abs(x - left * size)
        down = np.abs(y - top * size)
        far = np.hypot(np.minimum(across, size - across), np.minimum(down, size - down))
        cover = np.maximum(cover, np.clip(1.25 - far / radius, 0, 1) ** 1.4 * (0.45 + 0.55 * strong))
    flat = np.broadcast_to(mix.srgb(mix.rgb(colour)), (size, size, 3))
    return np.concatenate([flat, cover[..., None]], -1).astype(np.float32)


def rain(size, count, long, wide, seed):
    """A square of rain that repeats on every side, straight down: the site
    leans it into the wind."""
    random = np.random.default_rng(seed)
    cover = np.zeros((size, size), np.float32)
    rows = np.arange(size)
    for left, top, much, strong in random.random((count, 4)):
        reach = long * (0.55 + 0.75 * much)
        gone = ((rows - top * size) % size) / reach
        fade = np.where(gone < 1, gone**1.5 * np.clip((1 - gone) * 12, 0, 1), 0)
        x = left * size
        for column in range(int(x) - 2, int(x) + 4):
            near = np.clip(wide / 2 + 0.5 - abs(column + 0.5 - x), 0, 1)
            if near > 0:
                cover[:, column % size] = np.maximum(cover[:, column % size], fade * near * (0.3 + 0.7 * strong))
    flat = np.broadcast_to(np.array(mix.srgb(mix.rgb("#dfe9f7")), np.float32), (size, size, 3))
    return np.concatenate([flat, cover[..., None]], -1).astype(np.float32)


def above(theme, view):
    """For every pixel of the sky: where it looks at the clouds from below."""
    asked = scenes.view(theme, view.name)
    turn = looking((0, 0, 0), asked["yaw"], asked["pitch"])
    width, height = view.size
    wide = np.tan(np.radians(asked["fov"]) / 2) * asked["over"]
    x = ((np.arange(width) + 0.5) / width * 2 - 1) * wide
    y = (1 - (np.arange(height) + 0.5) / height * 2) * wide * height / width
    way = -turn[:3, 2] + x[None, :, None] * turn[:3, 0] + y[:, None, None] * turn[:3, 1]
    way /= np.linalg.norm(way, axis=-1, keepdims=True)
    return way


FIELD = {}


def field(across, down, seed):
    """One square of noise that is read again for every view."""
    key = (across, down, seed)
    if key not in FIELD:
        made = mix.noise((1024, 1024), across, down, seed, 7)
        FIELD[key] = (made - made.mean()) / made.std()
    return FIELD[key]


def deck(way, high, seed, drift=(0, 0), bump=300):
    """A bank of clouds `high` over the land, seen from below."""
    rise = np.maximum(way[..., 2], 0) + 0.13
    x, y = way[..., 0] / rise * high + drift[0], way[..., 1] / rise * high + drift[1]
    # The noise mirrors itself, so its square has no edge.
    x, y = (np.abs((v + 5120) % 2048 - 1024) for v in (x, y))
    return ndimage.map_coordinates(field(bump, bump, seed), [y, x], order=1, mode="nearest")
