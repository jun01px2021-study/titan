"""The new class lists against what the live site has, so a list never asks
for a model that is not there (the converter runs on a PC, by hand; the lists
come from a job that runs by itself).

A model the live lists do not name is looked up on the site. When it is not
there, an item the site already had keeps its live models, and a new item is
marked `nm` ("no 3D model yet") without its model: it can be picked, and the
loadout builder says so. An item that only misses its Festive lights is not
marked: it is drawn without them. The next run looks again.
"""

from catalog_models import entry_models

MODEL_KEYS = ("m", "l", "x", "st")


def _models(classes):
    return {model for items in classes.values() for entry in items.values() for model in entry_models(entry)}


def _keep_live(entry, live):
    for key in MODEL_KEYS:
        entry.pop(key, None)
        if key in live:
            entry[key] = live[key]


def _without(entry, missing):
    """Takes the missing models out of an entry. Answers whether that marked it."""
    if entry.get("l") in missing:
        del entry["l"]
        if not set(entry_models(entry)) & missing:
            return False
    for key in ("m", "x"):
        if entry.get(key) in missing:
            del entry[key]
    styles = entry.get("st", {})
    for style in styles.values():
        if style.get("m") in missing:
            # tf-stage reads "" as no model; without the key it wears the item's own.
            style["m"] = ""
    entry["nm"] = 1
    return True


def settle_models(classes, live, on_site):
    """Changes `classes` ({class: {defindex: entry}}) in place. `live` is the
    same from the site; on_site(models) answers those the site has. Answers
    (models looked up, models missing, defindexes marked nm)."""
    unknown = _models(classes) - _models(live)
    missing = unknown - set(on_site(sorted(unknown)))
    marked = set()
    for class_id, items in classes.items():
        for defindex, entry in items.items():
            if not set(entry_models(entry)) & missing:
                continue
            known = live.get(class_id, {}).get(defindex)
            if known and "nm" not in known:
                _keep_live(entry, known)
            elif _without(entry, missing):
                marked.add(defindex)
    return len(unknown), len(missing), sorted(marked, key=int)
