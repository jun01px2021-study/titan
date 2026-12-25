"""The pictures of Medic's Lab: warm lamplight on plaster and tiles with
a blue window by night, soft sun through the same window by day."""

import math

import numpy as np

import dovecote
import kit
import mix
import spots
from pictures import EVERY
from scenes import dovecote_surgery as theme

BASE = {
    "night": {"sky": ("#6d6a86", 0.34), "window": ("#8fb0ea", 0.5), "pane": ("#38589a", 0.7)},
    "day": {"sky": ("#fff0dc", 0.95), "window": ("#ffe9c4", 1.1), "pane": ("#cfe8f4", 1.3)},
}
LAMPS = {
    "night": {"lamps": ("#ffbe78", 1.0), "bulbs": ("#ffd9a0", 1.7), "xray": ("#a8e2e0", 1.0)},
    "day": {"lamps": ("#ffd9a8", 0.45), "bulbs": ("#ffe6c0", 1.3), "xray": ("#c8f0ee", 0.9)},
}
# What the medigun's beam lights up.
HEALS = {"night": ("#6fb8ff", 1.0), "day": ("#6fb8ff", 0.8)}
# The light on what the canvas draws.
SOFT_LIGHT = {
    "night": {"sky": ("#a58f86", 0.62), "front": ("#ffd9a8", 0.95), "rim": ("#8fb0ea", 0.35)},
    "day": {"sky": ("#fff0dc", 0.85), "front": ("#fff2dc", 0.95), "rim": ("#fff6e4", 0.4)},
}
HEAL = "#8fcbff"
STILL = {"lamp-b": 0.7}
SOFT = ("lamp-b",)
BAKED = ("act",)
CROPS = {"thumb": ("tile", 0, 0, 960), "backdrop": ("phone", 0, 300, 900)}
CARDS = {"glow": ("lamp-b",)}
# Who sits where in the still pictures: (perch, pose, kind, looks right).
SITTING = (
    ("pipe-a", "sit", 1, True),
    ("pipe-c", "preen", 0, False),
    ("pipe-d", "look", 0, False),
    ("pipe-e", "look", 0, True),
    ("lamp", "alert", 0, True),
    ("sill", "sit", 1, True),
    ("beam", "doze", 1, False),
)
HIGH = 32  # a dove: where there is less over a perch, its head would be cut
AIMS = 10  # the picture of the Medic in the stills
# The flower in the stills, and where its head is from its pot's foot.
BLOOMED, HEAD = dovecote.BLOOMS - 2, (5.1, 50.1)
BLOCK, STEPS = 48, 8  # the cover of a light: its pixels and its steps


def full(under, light):
    """The light as a picture of the lit room itself, with a cover of few
    steps: the same on the page, but a WebP of a third of the weight."""
    height, width = under.shape[:2]
    lit = mix.put(under, light)
    need = ((lit - under) / np.maximum(1 - under, 0.02)).max(-1)
    rows, columns = -(-height // BLOCK), -(-width // BLOCK)
    big = np.pad(need, ((0, rows * BLOCK - height), (0, columns * BLOCK - width)), "edge")
    big = np.pad(big.reshape(rows, BLOCK, columns, BLOCK).max((1, 3)), 1, "edge")
    big = np.max([big[y : y + rows, x : x + columns] for y in range(3) for x in range(3)], 0)
    cover = mix.resize(big, (columns * BLOCK, rows * BLOCK))[:height, :width, None]
    cover = np.clip(np.ceil((cover * 1.05 + 0.02) * STEPS) / STEPS, 0, 1)
    return np.concatenate([np.clip(under + (lit - under) / cover, 0, 1), cover], -1).astype(np.float32)


def layers(art, view, mode):
    """The dark room, its lamps, the light of the beam, what hangs near; the
    Medic, the doves, the flower and the beam itself only in the stills."""
    plain = view.light("room", BASE[mode])
    lamps = view.light("room", LAMPS[mode])
    heals = view.light("room", {theme.act_of(view.name)["light"]: HEALS[mode]})
    hill = mix.screen(plain)
    ones = np.ones((*hill.shape[:2], 1), np.float32)
    out = {
        "hill": np.concatenate([hill, ones], -1),
        "lamp-a": full(hill, view.added("room", plain, lamps)),
        "lamp-b": view.added("room", plain + lamps, heals),
        "act": act(art, view, mode),
    }
    # The herbs hang outside some of the views.
    if "front" in view.names:
        out["near"] = view.shown("front", view.light("front", {**BASE[mode], **LAMPS[mode]}))
    return out


# --- the act, as living-dovecote-cast.ts draws it --------------------------------


SHEETS = {
    "doves": ((dovecote.DOVE, dovecote.DOVE), dovecote.POSES, dovecote.KINDS * 2),
    "bloom": (dovecote.BLOOM, dovecote.BLOOMS, 1),
    "medic": (dovecote.MEDIC, 6, 2),
}


def cell(art, name, column, row, mode):
    view, ((wide, tall), across, _) = art.view(name), SHEETS[name]
    share = view.width / (wide * across)
    page = view.shown(name, view.light(name, SOFT_LIGHT[mode]))
    left, top = round(column * wide * share), round(row * tall * share)
    return page[top : top + round(tall * share), left : left + round(wide * share)]


def stamp(size, picture, foot, at, scale, turned=False):
    """A cell with its `foot` (right of its middle, over its lower edge) at a
    place of the picture."""
    tall, wide = picture.shape[:2]
    made = mix.fit(picture[:, ::-1] if turned else picture, (max(1, round(wide * scale)), max(1, round(tall * scale))))
    return mix.place(size, made, (at[0] - (wide / 2 + foot[0]) * scale, at[1] - (tall - foot[1]) * scale))


def shadow(size, at, wide):
    rows, columns = np.mgrid[0 : size[1], 0 : size[0]].astype(np.float32)
    far = np.hypot((columns - at[0]) / wide, (rows - at[1]) / (wide * 0.22))
    out = np.zeros((size[1], size[0], 4), np.float32)
    out[..., :3] = mix.srgb(mix.rgb("#1a0f0a"))
    out[..., 3] = 0.6 * np.clip(1 - far, 0, 1) ** 0.7
    return out


def stream(size, muzzle, flower, unit):
    """The beam: out of the muzzle, then in a bow into the flower."""
    from PIL import Image, ImageDraw, ImageFilter

    out = np.zeros((size[1], size[0], 4), np.float32)
    bend = (muzzle[0] - 26 * unit, muzzle[1] - 2 * unit)
    line = []
    for number in range(41):
        s = number / 40
        line.append(tuple(a * (1 - s) ** 2 + 2 * b * s * (1 - s) + c * s * s for a, b, c in zip(muzzle, bend, flower)))
    for wide, soft, much, colour in ((15, 5, 0.4, "#3f8fe8"), (7, 1.6, 0.6, HEAL), (2.4, 0.5, 0.9, "#eef8ff")):
        drawn = Image.new("L", size, 0)
        ImageDraw.Draw(drawn).line(line, fill=255, width=max(1, round(wide * unit)), joint="curve")
        cover = np.asarray(drawn.filter(ImageFilter.GaussianBlur(float(soft * unit))), np.float32)[..., None] / 255
        layer = np.concatenate([np.broadcast_to(mix.srgb(mix.rgb(colour)), (*cover.shape[:2], 3)), cover * much], -1)
        out = mix.put(out, layer.astype(np.float32))
    return out


def act(art, view, mode):
    size, places = tuple(view.size), theme.act_of(view.name)
    page = np.zeros((size[1], size[0], 4), np.float32)

    def on(place):
        return spots.on(theme, view, theme.at(*place))

    for perch, pose, kind, right in SITTING:
        x, y, unit = on(theme.PERCHES[perch])
        if y < HIGH * unit:
            continue
        picture = cell(art, "doves", list(dovecote.SITS).index(pose), kind * 2, mode)
        page = mix.put(page, stamp(size, picture, (0, dovecote.FOOT), (x, y), unit / dovecote.DOVE_UNIT, not right))
    x, y, unit = on(places["medic"])
    man = stamp(size, cell(art, "medic", AIMS % 6, AIMS // 6, mode), dovecote.MEDIC_AT, (x, y), unit / dovecote.MEDIC_UNIT)
    if places["cut"]:
        man[round(on(places["cut"])[1]) :] = 0
    else:
        page = mix.put(page, shadow(size, (x, y - 3 * unit), 46 * unit))
    page = mix.put(page, man)
    right, up = dovecote.MUZZLES[AIMS]
    muzzle = (x + right * unit, y - up * unit)
    x, y, unit = on(places["pot"])
    page = mix.put(page, shadow(size, (x, y), 17 * unit))
    page = mix.put(page, stamp(size, cell(art, "bloom", BLOOMED, 0, mode), dovecote.POT_AT, (x, y), unit / dovecote.BLOOM_UNIT))
    return mix.put(page, stream(size, muzzle, (x + HEAD[0] * unit, y - HEAD[1] * unit), unit), 1 if mode == "night" else 0.85)


# --- the small pictures ------------------------------------------------------------


def plate(size, mode):
    """The nameplate: glazed tiles in lamplight, a brass rail under them."""
    width, height = size
    night = mode == "night"
    tones = ("#16342d", "#275247", "#d9a44e") if night else ("#a9cdbf", "#d3e6da", "#c08a3a")
    dark, light, brass = (mix.rgb(tone) for tone in tones)
    rows, columns = np.mgrid[0:height, 0:width].astype(np.float32)
    tall, wide = height * 0.42, height * 0.46
    row = np.floor(rows / tall)
    across = columns + (row % 2) * wide / 2
    down, right = rows % tall, across % wide
    number = row * 37 + np.floor(across / wide)
    tone = (np.sin(number * 12.9898) * 43758.5453) % 1
    much = np.clip(0.35 + tone * 0.35 + (0.5 - down / tall) * 0.3 + mix.noise(size, 60, 30, 5) * 0.12, 0, 1)[..., None]
    page = dark * (1 - much) + light * much
    edge = np.minimum(np.minimum(down, tall - down), np.minimum(right, wide - right))
    page = page * (1 - 0.45 * np.exp(-((edge / 2.4) ** 2)))[..., None]
    shine = np.exp(-(((down - 7) / 2.4) ** 2)) * (edge > 5)
    page = page + (shine * (0.1 if night else 0.3))[..., None] * light
    warm = np.exp(-((np.hypot((columns / width - 0.86) * 2.2, rows / height * 0.8) / 0.6) ** 2))[..., None]
    page = page + warm * mix.rgb("#ffb766") * (0.32 if night else 0.2)
    rail = np.clip((rows - height * 0.9) / 2, 0, 1)[..., None]
    round_ = np.sin(np.clip((rows / height - 0.9) / 0.1, 0, 1) * math.pi)[..., None]
    page = page * (1 - rail) + brass * (0.25 + 0.8 * round_) * rail
    return mix.screen(page.astype(np.float32), 1.2)


def art(art):
    kit.write(art)
    ring = art.view("frame")
    lamps = {"sky": ("#f0e6d8", 0.75), "front": ("#fff0da", 1.0), "rim": ("#ffd9a8", 0.4), "heal": (HEAL, 0.35)}
    art.save(ring.shown("frame", ring.light("frame", lamps)), "frame", 90, (264, 264))
    art.save(kit.shine(ring, "frame", "heal", HEAL, 6, 0.9), "frame-heal", 80, (264, 264))
    face = art.view("face")
    both = face.shown("face", face.light("face", SOFT_LIGHT["day"]))
    side = both.shape[0]
    # The tail goes on past the picture: it fades there.
    fade = np.ones((1, side, 4), np.float32)
    fade[0, :, 3] = np.clip(np.arange(side) / (side * 0.24), 0, 1)
    for name, left in (("sits", side // 2), ("looks", side * 5 // 2)):
        art.save(both[:, left : left + side] * fade, f"face-{name}", 84, (176, 176))
    for mode in kit.MODES:
        name = f"plate-{mode}"
        art.save(plate((960, 240), mode), name, 86, EVERY[name])
        for sheet, ((wide, tall), across, down) in SHEETS.items():
            view = art.view(sheet)
            art.save(view.shown(sheet, view.light(sheet, SOFT_LIGHT[mode])), f"{sheet}-{mode}", 82, (wide * across, tall * down))
