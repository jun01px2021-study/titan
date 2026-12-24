"""TF2's taunts (taunts.json) and unusual effects by kind (unusuals.json), from
the item schema. The shapes are tauntsFileSchema and unusualsFileSchema in
packages/contracts/src/tf2-items/skin.ts.

The schema lists its particle effects in blocks (attribute_controlled_attached_
particles); three of them are the effects an unusual hat, weapon or taunt can
have. The others (killstreak eyes, community sparkle) are no unusual effects.
"""

import re

from item_catalog import CLASSES, child, localize, numbered_items, ordered_keys, text
from trade_goods import resolve

EFFECT_BLOCKS = {
    "hat": "cosmetic_unusual_effects",
    "taunt": "taunt_unusual_effects",
    "weapon": "weapon_unusual_effects",
}
TEAMS = (("teamcolor_red", "teamcolor_blue"), ("teamcolor_blue", "teamcolor_red"))
# The attributes an item definition gives an effect with.
EFFECT_ATTRIBUTES = ("attach particle effect", "attach particle effect static", "taunt attach particle index")
# What the game calls an effect nobody gave a name.
_PLACEHOLDER = re.compile(r"particle [0-9]+\Z", re.IGNORECASE)
TAUNT_SLOT = "taunt"


def _twin(system):
    """The other team's particle system of a team-coloured effect, or None."""
    for own, other in TEAMS:
        if own in system:
            return system.replace(own, other)
    return None


def _effects(block, tokens):
    """{effect id: name} of one block. A team-coloured effect is two particle
    systems with an id each; an item has the first id and the game swaps the
    system, so only that id is an effect of an item."""
    systems, names = {}, {}
    for key in ordered_keys(block):
        system = (text(block[key], "system") or "").lower()
        name = tokens.get(f"attrib_particle{key}")
        if not (key.isdigit() and system):
            continue
        first = systems.setdefault(system, key)
        first = systems.get(_twin(system), first)
        if isinstance(name, str) and name.strip() and not _PLACEHOLDER.match(name.strip()):
            names.setdefault(first, name.strip())
    return {key: names[key] for key in ordered_keys(names)}


def _item_effects(schema):
    """The effect ids item definitions carry themselves."""
    prefabs = child(schema, "prefabs") or {}
    used = set()
    for _, raw in numbered_items(schema):
        item = resolve(raw, prefabs)
        for name in EFFECT_ATTRIBUTES:
            own = child(child(item, "attributes"), name)
            value = text(own, "value") or text(child(item, "static_attrs"), name)
            if value:
                used.add(str(int(float(value))))
    return used


def _report(block, names, used, tokens):
    twins = {key for key in block if "teamcolor_blue" in (text(block[key], "system") or "").lower()}
    unnamed = [key for key in block if not tokens.get(f"attrib_particle{key}")]
    return {
        "in the game files": len(block),
        "blue halves": len(twins),
        "without a name": len(unnamed),
        "left out but on an item": sorted((set(block) - set(names)) & used),
        "names twice": len(names) - len(set(names.values())),
    }


def build_unusuals(schema, tokens):
    """(unusuals.json, {kind: {what: count}} for the job's log)."""
    blocks = child(schema, "attribute_controlled_attached_particles") or {}
    found = {kind: child(blocks, block) or {} for kind, block in EFFECT_BLOCKS.items()}
    lists = {kind: _effects(block, tokens) for kind, block in found.items()}
    used = _item_effects(schema)
    return {**lists, "v": 1}, {kind: _report(block, lists[kind], used, tokens) for kind, block in found.items()}


def _classes(item):
    """The classes that can use an item; no list means every class."""
    used = child(item, "used_by_classes")
    return [class_id for class_id, _ in CLASSES if used is None or text(used, class_id) not in (None, "", "0")]


def _prop_classes(item, classes):
    """The classes with a prop in a taunt (a banjo, a scooter), by the class's name or its model's."""
    props = child(child(item, "taunt"), "custom_taunt_prop_per_class")
    return [name for name, model in CLASSES if name in classes and (text(props, name) or text(props, model))]


def build_taunts(schema, tokens):
    """(taunts.json with the icons as the schema names them, how many taunts the schema has)."""
    prefabs = child(schema, "prefabs") or {}
    taunts, total = {}, 0
    for defindex, raw in numbered_items(schema):
        item = resolve(raw, prefabs)
        if (text(item, "item_slot") or "").lower() != TAUNT_SLOT:
            continue
        total += 1
        name = localize(tokens, text(item, "item_name"))
        classes = _classes(item)
        if name and classes:
            icon = (text(item, "image_inventory") or "").replace("\\", "/").lower()
            taunts[defindex] = {"classes": classes, "name": name, "picture": icon or None}
            props = _prop_classes(item, classes)
            if props:
                taunts[defindex]["props"] = props
    return {"items": taunts, "v": 1}, total
