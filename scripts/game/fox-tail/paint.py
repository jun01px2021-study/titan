"""The Fox Tail's texture and material: the picture, the .vtf and the .vmt (make.py)."""

import math
import struct

import numpy as np

from shape import BODY_BOX, EDGE, GUTTER, LOCK_TWIST, TUFT_BOX, TUFT_SWIRL, TUFTS, lock, radius

SIZE, FINE = 256, 4  # painted four times larger, then made small
TOP, MIDDLE, BELOW = (0.76, 0.35, 0.09), (0.87, 0.46, 0.14), (0.95, 0.65, 0.34)
ROOT, CREAM, CREAM_SHADE = (0.66, 0.32, 0.11), (0.97, 0.91, 0.78), (0.91, 0.82, 0.66)
SHADOW = np.array((0.62, 0.36, 0.26))  # shade is a warm brown, never grey
CREAM_SHADOW = np.array((0.84, 0.73, 0.58))
TEETH = 9  # points of the zigzag edge


def mix(a, b, t):
    return np.asarray(a) * (1 - t) + np.asarray(b) * t


def step(low, high, x):
    t = np.clip((x - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def orange(angle, s):
    """The coat: dark on the back, light below, brown at the root. `angle` is 0 below."""
    top = 0.5 - 0.5 * np.cos(angle)
    out = mix(BELOW, MIDDLE, step(0.05, 0.45, top)[..., None])
    out = mix(out, TOP, step(0.5, 0.95, top)[..., None])
    return mix(ROOT, out, step(0.0, 0.24, s)[..., None])


def cream(angle, s):
    top = 0.5 - 0.5 * np.cos(angle)
    return mix(CREAM, CREAM_SHADE, (0.5 * top * (1 - step(0.78, 1.0, s)))[..., None])


def fur(x, y, rng, wide, long, amount, around=None):
    """Brush strokes that run along y: how much lighter or darker (about 1) each spot is.

    Every stroke is a thin leaf with a point at both ends, light along its middle and darker on its lower
    side. Later ones, nearer to y = 0, lie over earlier ones. `around`: the length after which x repeats."""
    tone = np.ones_like(x)
    span = around or 2.0
    rows = np.arange(1.02, -long, -long * 0.22)
    for row in rows:
        count = round(span / wide * 0.62)
        for j in range(count):
            middle = (j + rng.uniform(0, 1)) * span / count - (0 if around else 1)
            start, length = row + rng.uniform(-0.3, 0.3) * long, long * rng.uniform(0.7, 1.25)
            t = (y - start) / length
            away = x - middle - rng.uniform(-0.25, 0.25) * wide * t
            if around:
                away = (away + span / 2) % span - span / 2
            half = wide * rng.uniform(0.35, 0.65) * np.sin(np.pi * np.clip(t, 0, 1) ** 0.7)
            inside = np.clip((half - np.abs(away)) / (0.30 * wide), 0, 1)
            light = 1 + amount * (rng.uniform(-0.8, 0.8) + 0.5 * away / wide + 0.5 * np.clip(t, 0, 1) - 0.2)
            tone = mix(tone, light, 0.85 * inside)
    return tone


def paint_body(high, wide):
    """The skin of the body: rows are the length, columns go once around, with the wind of the ridges in it."""
    rng = np.random.default_rng(368)
    s = ((np.arange(high) + 0.5) / high)[:, None] * np.ones(wide)
    column = np.ones(high)[:, None] * (np.arange(wide) + 0.5) / wide * 2 * math.pi
    angle = column + LOCK_TWIST * s
    # The edge: long orange points over the cream, no two alike.
    spots = np.arange(TEETH) + rng.uniform(-0.22, 0.22, TEETH)
    away = (column[0][:, None] / (2 * math.pi) * TEETH - spots + TEETH / 2) % TEETH - TEETH / 2
    points = rng.uniform(0.09, 0.15, TEETH) * np.clip(1 - np.abs(away) / 0.72, 0, 1) ** 0.85
    edge = EDGE - 0.055 + points.max(1)
    is_cream = step(-0.0035, 0.0035, s - edge)
    coat = mix(orange(angle, s), TOP, (0.55 * step(0.16, 0.0, edge - s))[..., None])
    under = cream(angle, s)
    under = under * (1 - (1 - CREAM_SHADOW) * (0.8 * step(0.05, 0.0, s - edge))[..., None])
    canvas = mix(coat, under, is_cream[..., None])
    tone = fur(column, s, rng, 0.42, 0.17, 0.16, 2 * math.pi)
    canvas *= mix(1, tone, 1 - 0.45 * is_cream)[..., None]
    # Shade where a sculpted tuft lies over the body.
    for start, degrees, length, half, _lift, _kind in TUFTS:
        middle = math.radians(degrees) + TUFT_SWIRL * (s - start)
        away = (angle - middle + math.pi) % (2 * math.pi) - math.pi
        reach = away * radius(s[:, 0])[:, None] / half
        t = (s - start) / length
        dark = step(1.4, 0.4, np.abs(reach)) * step(0.15, 0.6, t) * step(1.25, 0.85, t)
        canvas *= 1 - (1 - mix(SHADOW, CREAM_SHADOW, is_cream[..., None])) * (0.4 * dark)[..., None]
    canvas *= (1 + 0.06 * lock(s, angle) * step(0.12, 0.37, s))[..., None]
    return canvas


def paint_tuft(kind, high, wide):
    """The skin of the sculpted locks: the coat of the body at the root, its own colour towards the point."""
    t = ((np.arange(high) + 0.5) / high)[:, None] * np.ones(wide)
    x = np.ones(high)[:, None] * ((np.arange(wide) + 0.5) / wide * 2 - 1)
    root, tip = {
        "orange": (mix(TOP, MIDDLE, 0.5), mix(TOP, MIDDLE, 0.15)),
        "belly": (mix(MIDDLE, BELOW, 0.45), np.array(MIDDLE)),
        "cream": (mix(CREAM_SHADE, CREAM, 0.6), np.array(CREAM)),
    }[kind]
    canvas = mix(root, tip, step(0.1, 0.9, t)[..., None])
    canvas *= (1 + 0.07 * step(0.7, 0.0, np.abs(x)) - 0.10 * step(0.75, 1.0, np.abs(x)) * step(0.1, 0.5, t))[..., None]
    rng = np.random.default_rng(len(kind))
    return canvas * fur(x, t, rng, 0.42, 0.55, 0.08 if kind == "cream" else 0.15)[..., None]


def paint():
    """The whole texture as SIZE x SIZE x 3 bytes."""
    n = SIZE * FINE
    out = np.zeros((n, n, 3))
    out[:] = MIDDLE
    # The body, going on past its two seams so that nothing bleeds in from next door.
    left, right = (round(x * n) for x in BODY_BOX)
    body = paint_body(n, right - left)
    out[:, np.arange(0, round(GUTTER * n))] = body[:, (np.arange(0, round(GUTTER * n)) - left) % (right - left)]
    for kind, (x0, y0, x1, y1) in TUFT_BOX.items():
        edge = round(0.008 * n)
        a, b, c, d = (round(v * n) for v in (x0, y0, x1, y1))
        skin = paint_tuft(kind, d - b, c - a)
        out[b - edge : d + edge, a - edge : c + edge] = np.pad(skin, ((edge, edge), (edge, edge), (0, 0)), "edge")
    small = out.reshape(SIZE, FINE, SIZE, FINE, 3).mean((1, 3))
    return (settle(np.clip(small, 0, 1) * 255) + 0.5).astype(np.uint8)


# ---------------------------------------------------------------- files


def settle(values):
    """Six decimals: choices between two colours then do not hang on the last bit, which differs by processor."""
    return np.round(values, 6)


def pack565(c):
    c = np.clip(np.round(settle(c / 255 * (31, 63, 31))), 0, (31, 63, 31)).astype(int)
    return c[..., 0] << 11 | c[..., 1] << 5 | c[..., 2]


def unpack565(v):
    r, g, b = v >> 11, v >> 5 & 63, v & 31
    return np.stack([r << 3 | r >> 2, g << 2 | g >> 4, b << 3 | b >> 2], -1).astype(float)


def palette(high, low):
    a, b = unpack565(high), unpack565(low)
    return np.stack([a, b, (2 * a + b) / 3, (a + 2 * b) / 3], 1)


def main_axis(away):
    """Per block the way in which its colours differ most. Turned again and again from the same start: a library's
    answer would depend on the processor where two ways are equally good."""
    spread = np.einsum("nki,nkj->nij", away, away)
    axis = np.ones((len(away), 3)) * (0.3, 0.6, 0.1)
    for _ in range(12):
        axis = settle(np.einsum("nij,nj->ni", spread, axis))
        axis = settle(axis / np.maximum(np.abs(axis).max(1, keepdims=True), 1e-3))
    return axis / np.maximum(np.linalg.norm(axis, axis=1, keepdims=True), 1e-3)


def dxt1(pixels):
    """DXT1 blocks: two end colours on the main axis of each 4x4 block, then a few rounds of least squares."""
    high, wide = pixels.shape[:2]
    pixels = np.pad(pixels, ((0, max(4 - high, 0)), (0, max(4 - wide, 0)), (0, 0)), "edge").astype(float)
    high, wide = pixels.shape[:2]
    blocks = pixels.reshape(high // 4, 4, wide // 4, 4, 3).transpose(0, 2, 1, 3, 4).reshape(-1, 16, 3)
    middle = blocks.mean(1, keepdims=True)
    axis = main_axis(blocks - middle)
    along = settle(np.einsum("nki,ni->nk", blocks - middle, axis))
    ends = [middle[:, 0] + axis * along.max(1)[:, None], middle[:, 0] + axis * along.min(1)[:, None]]
    best = np.full(len(blocks), np.inf)
    keep = [np.zeros(len(blocks), int), np.zeros(len(blocks), int), np.zeros((len(blocks), 16), int)]
    for _ in range(5):
        a, b = pack565(ends[0]), pack565(ends[1])
        a, b = np.maximum(a, b), np.minimum(a, b)  # the larger first: four colours, no see-through
        far = settle(((blocks[:, :, None] - palette(a, b)[:, None]) ** 2).sum(-1))
        far[a == b, :, 1:] = np.inf  # equal ends mean the other mode: only the first colour is safe
        pick = far.argmin(2)
        error = settle(far.min(2).sum(1))
        better = error < best
        best = np.where(better, error, best)
        for old, new in zip(keep, (a, b, pick)):
            old[better] = new[better]
        share = np.array([1, 0, 2 / 3, 1 / 3])[pick]
        aa, ab, bb = (share**2).sum(1), (share * (1 - share)).sum(1), ((1 - share) ** 2).sum(1)
        det = aa * bb - ab * ab
        ok = det > 1e-6
        det = np.where(ok, det, 1)[:, None]
        x, y = np.einsum("nk,nki->ni", share, blocks), np.einsum("nk,nki->ni", 1 - share, blocks)
        ends[0] = np.where(ok[:, None], (x * bb[:, None] - y * ab[:, None]) / det, ends[0])
        ends[1] = np.where(ok[:, None], (y * aa[:, None] - x * ab[:, None]) / det, ends[1])
    bits = (keep[2] << (2 * np.arange(16))).sum(1)
    out = np.empty(len(blocks), [("a", "<u2"), ("b", "<u2"), ("bits", "<u4")])
    out["a"], out["b"], out["bits"] = keep[0], keep[1], bits
    return out.tobytes()


def mipmaps(pixels):
    """The picture and its halves down to one pixel, largest first."""
    out = [pixels]
    while out[-1].shape[0] > 1:
        p = out[-1].astype(float)
        n = p.shape[0] // 2
        out.append((p.reshape(n, 2, n, 2, 3).mean((1, 3)) + 0.5).astype(np.uint8))
    return out


VTF_DXT1 = 13
CLAMP = 0x4 | 0x8  # the picture does not repeat


def vtf(pixels):
    """A version 7.2 .vtf: header, a small preview, then the mipmaps from the smallest up."""
    mips = mipmaps(pixels)
    small = next(m for m in mips if m.shape[0] == 16)
    glow = (pixels / 255.0).mean((0, 1))
    head = struct.pack(
        "<4s3I2HI2H4x3f4xfIBI2BH",
        b"VTF\0", 7, 2, 80, SIZE, SIZE, CLAMP, 1, 0, *glow, 1.0, VTF_DXT1, len(mips), VTF_DXT1, 16, 16, 1,
    )  # fmt: skip
    return head.ljust(80, b"\0") + dxt1(small) + b"".join(dxt1(m) for m in reversed(mips))


VMT = """"VertexLitGeneric"
{
	"$basetexture" "models/titan/fox_tail/fox_tail"

	"$phong" "1"
	"$phongexponent" "12"
	"$phongboost" ".3"
	"$phongfresnelranges" "[.25 .5 2]"
	"$lightwarptexture" "models/player/pyro/pyro_lightwarp"
	"$halflambert" "1"

	"$rimlight" "1"
	"$rimlightexponent" "4"
	"$rimlightboost" ".8"

	// Burning
	"$detail" "effects/tiledfire/fireLayeredSlowTiled512"
	"$detailscale" "5"
	"$detailblendfactor" "0"
	"$detailblendmode" "6"

	// Jarate
	"$yellow" "0"

	// Cloak
	"$cloakPassEnabled" "1"

	"Proxies"
	{
		"invis"
		{
		}
		"AnimatedTexture"
		{
			"animatedtexturevar" "$detail"
			"animatedtextureframenumvar" "$detailframe"
			"animatedtextureframerate" "30"
		}
		"BurnLevel"
		{
			"resultVar" "$detailblendfactor"
		}
		"YellowLevel"
		{
			"resultVar" "$yellow"
		}
		"Equals"
		{
			"srcVar1" "$yellow"
			"resultVar" "$color2"
		}
	}
}
"""
