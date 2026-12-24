"""The scenes of the profile themes, one file each: cameras, lamps and what
stands there. How their light is mixed is in arts/."""

import importlib

# The page and banner layers are drawn 1.08 times as wide as they are shown,
# so they can shift (living-scene.tsx has the same sizes).
SIZES = {
    "page": ((2073, 1296), 1.08),
    "banner": ((1728, 432), 1.08),
    "phone": ((900, 1600), 1.0),
    "tile": ((960, 600), 1.0),
}


def load(slug):
    return importlib.import_module(f"scenes.{slug.replace('-', '_')}")


def art(slug):
    """How a scene's pictures are mixed: arts/<slug>.py."""
    return importlib.import_module(f"arts.{slug.replace('-', '_')}")


def view(theme, name, layers=()):
    """A view with its size and overscan filled in. It shows every layer but
    the ones only other views ask for (a bat drawn alone on its own sheet)."""
    size, over = SIZES.get(name, ((512, 512), 1.0))
    elsewhere = {layer for other in theme.VIEWS.values() for layer in other.get("layers", ())}
    shown = [layer for layer in layers if layer not in elsewhere]
    return {"size": size, "over": over, "layers": shown, **theme.VIEWS[name]}


def packs(slug):
    """The packs a scene reads, by name."""
    return load(slug).PACKS
