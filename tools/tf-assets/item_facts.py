"""What the Loadout's item picker filters by (titantf/titan#1910), read from
items_game.txt: how many classes an item is for, if it has styles, if a weapon
can be Festive, if it is stock or a reskin, the season it came out for and if
it came in a crate or case. CatalogEntry in packages/tf-stage/src/catalog.ts
names the fields; item_catalog.py puts them on every entry.

Two things people ask for are not in Valve's file, so they are not here:
which hats TF2 gives as Unusual, and what a player already has.
"""

import re

ALL_CLASSES = 9
WEAPON_SLOTS = frozenset(("primary", "secondary", "melee", "pda", "pda2", "building"))

# The season in a file name: "hwn2023_...", "xms2013_...", "dec25_...". Valve
# and the Workshop put it at the start of the file or folder name.
_SEASONS = (
    ("halloween", re.compile(r"(?:^|/)(?:hwn|hw20\d\d|sf14|halloween)")),
    ("smissmas", re.compile(r"(?:^|/)(?:xms|xmas|dec(?:20)?\d\d|smissmas|winter20\d\d)")),
    ("summer", re.compile(r"(?:^|/)(?:sum(?:mer)?(?:20)?\d\d|jul\d\d)")),
)

# Attributes that say nothing about how a weapon plays.
_LOOK_ONLY = frozenset(
    (
        "always tradable",
        "cannot trade",
        "crit kill will gib",
        "has team color paintkit",
        "is_festivized",
        "is australium item",
        "item style override",
        "kill eater",
        "loot rarity",
        "turn to gold",
    )
)
# Weapon classes that play as another one does.
_PLAYS_AS = {"saxxy": None, "tf_weapon_bat_fish": "tf_weapon_bat"}


def _block(node, key):
    value = node.get(key) if isinstance(node, dict) else None
    return value if isinstance(value, dict) else {}


def _texts(node):
    """Every text in a block, at any depth."""
    if isinstance(node, str):
        yield node
    elif isinstance(node, dict):
        for value in node.values():
            yield from _texts(value)


def season(item):
    """The season an item came out for, or None."""
    if "halloween" in (item.get("holiday_restriction") or ""):
        return "halloween"
    if "halloween2013_community" in _block(item, "tags"):
        return "halloween"
    paths = [item.get("model_player"), item.get("image_inventory"), *_texts(_block(item, "model_player_per_class"))]
    clean = [path.replace("\\", "/").lower() for path in paths if isinstance(path, str)]
    for name, pattern in _SEASONS:
        if any(pattern.search(path) for path in clean):
            return name
    return None


def _described(attributes):
    """The attributes TF2 writes on the item's card, by name."""
    return frozenset(
        attribute["name"].lower()
        for attribute in attributes.values()
        if isinstance(attribute, dict) and attribute.get("name") and attribute.get("description_string")
    )


def _stats(item, described):
    """How a weapon differs from stock: the lines of its card that change play."""
    found = []
    for group in ("attributes", "static_attrs"):
        for name, value in _block(item, group).items():
            if name in described and name not in _LOOK_ONLY:
                found.append((name, value.get("value") if isinstance(value, dict) else value))
    return tuple(sorted(map(str, found)))


def _plays(item, described):
    kind = item.get("item_class")
    return _PLAYS_AS.get(kind, kind), _stats(item, described)


def weapon_kinds(items, attributes):
    """{defindex: "stock" or "reskin"}; an unlock is not in it. A reskin has the
    weapon class and the card of one that came before it."""
    described = _described(attributes)
    weapons = {key: item for key, item in items.items() if (item.get("item_slot") or "") in WEAPON_SLOTS}
    kinds = {}
    seen = set()
    for key, item in weapons.items():
        if item.get("baseitem") == "1":
            kinds[key] = "stock"
            seen.add(_plays(item, described))
    stock_names = {(item.get("item_name"), item.get("item_class")) for key, item in weapons.items() if key in kinds}
    for key, item in weapons.items():
        if key in kinds:
            continue
        plays = _plays(item, described)
        if (item.get("item_name"), item.get("item_class")) in stock_names and item.get("item_quality") == "unique" and int(key) < 1000:
            kinds[key] = "stock"
        elif item.get("item_class") == "saxxy" or plays in seen:
            kinds[key] = "reskin"
        seen.add(plays)
    return kinds


def crate_names(schema):
    """The names (lower case) of every item a crate or case can hold: the loot
    lists crates point at, the lists those name, and the case collections."""
    lists = {name.lower(): value for name, value in _block(schema, "client_loot_lists").items()}
    collections = {name.lower(): _block(value, "items") for name, value in _block(schema, "item_collections").items()}
    found = set()
    waiting = [name.lower() for name in _block(schema, "revolving_loot_lists")]
    done = set()
    while waiting:
        name = waiting.pop()
        if name in done:
            continue
        done.add(name)
        for content in (lists.get(name), collections.get(name)):
            for key, value in (content or {}).items():
                if key == "loot_list_collection" and isinstance(value, str):
                    waiting.append(value.lower())
                elif isinstance(value, dict):
                    # One grade of a collection: its items one level down.
                    found.update(item.lower() for item in value)
                elif key.lower() in lists:
                    waiting.append(key.lower())
                else:
                    found.add(key.lower())
    return found


class Facts:
    """The facts of one schema. `items` is {defindex: item with its prefabs}."""

    def __init__(self, schema, items):
        self.kinds = weapon_kinds(items, _block(schema, "attributes"))
        self.crated = crate_names(schema)

    def of(self, defindex, item, classes):
        """The fields one item adds to its catalog entries."""
        facts = {}
        if classes < ALL_CLASSES:
            facts["c"] = classes
        if len(_block(_block(item, "visuals"), "styles")) > 1:
            facts["y"] = 1
        if "can_be_festivized" in _block(item, "tags"):
            facts["f"] = 1
        if defindex in self.kinds:
            facts["k"] = self.kinds[defindex]
        when = season(item)
        if when:
            facts["e"] = when
        if (item.get("name") or "").lower() in self.crated:
            facts["d"] = 1
        return facts
