"""Pictures of things without a shape: puffs of smoke, steam and dust, falling
snow. Drawn from noise, lit from one side, linear colours in."""

import numpy as np
from scipy import ndimage

import mix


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
