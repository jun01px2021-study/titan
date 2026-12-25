"""TF2's weapon skins and war paints (skins.json, the shape skinsFileSchema in
packages/contracts/src/tf2-items/skin.ts), from the game's own files.

  build_skins(schema, tokens, kits, names) -> (skins.json, what to report)

A skin is a paint kit: a definition of kind 9 in proto_defs.vpd, which names
the weapons it goes on; each weapon is a definition of kind 8 with one set of
textures per wear. The item schema has two kinds of items that point at a
paint kit (paintkit_proto_def_index):

  war paints       tools, used on any weapon the kit names
  older skins      weapons with a definition index of their own (15000 and up);
                   `legacy` turns one into its normal weapon and the skin

A kit no item points at is left out: nobody can own it (Valve marks some of
those "(Unused)" in their name). The grade comes from
the item collections. An older skin can have another grade on each weapon;
then its grade is null, as the shape has room for one.

`schema` and `tokens` are as items.read_schema() gives them, `kits` as
proto_defs.read_proto_defs() does, `names` the texts of
tf_proto_obj_defs_english.txt with their keys in lower case.
"""

from item_catalog import child, localize, numbered_items, text
from proto_defs import message
from trade_goods import resolve

KIND_WEAPON, KIND_KIT = 8, 9
KIT_INDEX = "paintkit_proto_def_index"
GRADES = ("civilian", "freelance", "mercenary", "commando", "assassin", "elite")

# Field numbers, from TF2's own tf_proto_def_messages.proto.
HEADER, HEADER_INDEX, HEADER_PREFABS = 1, 1, 3
KIT_NAME, KIT_ITEMS, KIT_TOOL = 2, 5, 6
ITEM_WEAPON, ITEM_DATA, DATA_ALLOWED = 1, 5, 2
WEAPON_DEFINDEX, WEAPON_WEARS = 2, 4
MAX_WEARS = 5


def _index(definition):
    return message(definition[HEADER][0])[HEADER_INDEX][0]


def _reference(data):
    """The definition index a reference to another definition holds (0 when it says none)."""
    return message(data).get(1, [0])[0]


def _weapon_items(kit, kits, depth=0):
    """{field number or (KIT_ITEMS, n): the kit's item for one weapon}, with
    what it takes over from the kits it is based on. Every field after
    KIT_TOOL is one weapon; TF2 adds a field when it adds a weapon."""
    if depth > 8:
        raise ValueError("paint kits are based on each other in a loop")
    found = {}
    for data in message(kit[HEADER][0]).get(HEADER_PREFABS, []):
        base = kits.get(_reference(data))
        if base:
            for field, item in _weapon_items(base, kits, depth + 1).items():
                found.setdefault(field, {}).update(item)
    own = {(KIT_ITEMS, n): data for n, data in enumerate(kit.get(KIT_ITEMS, []))}
    own.update({field: values[0] for field, values in kit.items() if field > KIT_TOOL})
    for field, data in own.items():
        item = message(data)
        known = found.setdefault(field, {})
        if ITEM_WEAPON in item:
            known["weapon"] = _reference(item[ITEM_WEAPON][0])
        allowed = message(item[ITEM_DATA][0]).get(DATA_ALLOWED) if ITEM_DATA in item else None
        if allowed:
            known["allowed"] = allowed[0] != 0
    return found


def _kit_weapons(kit, kits, weapons):
    """[(weapon defindex, how many wears)] of a kit, in the file's order."""
    found = []
    for item in _weapon_items(kit, kits).values():
        weapon = weapons.get(item.get("weapon"))
        if weapon and item.get("allowed", True):
            found.append((weapon[WEAPON_DEFINDEX][0], len(weapon.get(WEAPON_WEARS, []))))
    return found


def _kit_items(schema):
    """({kit: war paint defindex}, {older skin's defindex: kit}, {defindex: item})."""
    prefabs = child(schema, "prefabs") or {}
    tools, legacy, items = {}, {}, {}
    for defindex, raw in numbered_items(schema):
        item = resolve(raw, prefabs)
        kit = text(child(item, "static_attrs"), KIT_INDEX)
        items[int(defindex)] = item
        if kit is None:
            continue
        if text(child(item, "tool"), "type") == "paintkit":
            tools.setdefault(int(kit), int(defindex))
        else:
            legacy[int(defindex)] = int(kit)
    return tools, legacy, items


def item_grades(schema, tokens):
    """{item name in lower case: its grade} from the item collections."""
    grades = {}
    for rarity, block in (child(schema, "rarities") or {}).items():
        words = (localize(tokens, text(block, "loc_key")) or "").lower().split()
        if words and words[0] in GRADES:
            grades[rarity] = words[0]
    found = {}
    for collection in (child(schema, "item_collections") or {}).values():
        for rarity, names in (child(collection, "items") or {}).items():
            if rarity in grades and isinstance(names, dict):
                found.update({name.lower(): grades[rarity] for name in names})
    return found


def _normal_weapons(legacy, items, weapons):
    """{older skin's defindex: its normal weapon}: the weapon with the same
    name token among those paint kits go on."""
    by_token = {}
    for weapon in weapons.values():
        defindex = weapon[WEAPON_DEFINDEX][0]
        token = text(items.get(defindex), "item_name")
        if token and defindex not in legacy:
            by_token.setdefault(token.lower(), defindex)
    found = {}
    for defindex in legacy:
        normal = by_token.get((text(items[defindex], "item_name") or "").lower())
        if normal is not None:
            found[defindex] = normal
    return found


def older_weapons(schema, defs):
    """{older skin's defindex: its normal weapon}, for paints.py."""
    weapons = {_index(weapon): weapon for weapon in defs.get(KIND_WEAPON, [])}
    _, legacy, items = _kit_items(schema)
    return _normal_weapons(legacy, items, weapons)


def build_skins(schema, tokens, defs, names):
    """(skins.json without pictures, {what: count} for the job's log)."""
    kits = {_index(kit): kit for kit in defs.get(KIND_KIT, [])}
    weapons = {_index(weapon): weapon for weapon in defs.get(KIND_WEAPON, [])}
    tools, legacy, items = _kit_items(schema)
    normal = _normal_weapons(legacy, items, weapons)
    grades = item_grades(schema, tokens)
    by_kit = {}
    for defindex, kit in legacy.items():
        by_kit.setdefault(kit, []).append(defindex)

    skins, left_out, mixed = {}, [], 0
    for index in sorted(kits):
        kit = kits[index]
        tool = tools.get(index) if KIT_TOOL in kit else None
        owned = [tool] if tool is not None else by_kit.get(index, [])
        token = kit.get(KIT_NAME, [b""])[0].decode("utf-8", "replace")
        name = names.get(token.lstrip("#").lower())
        on = [(normal.get(defindex, defindex), wears) for defindex, wears in _kit_weapons(kit, kits, weapons)]
        on = [(defindex, wears) for defindex, wears in on if defindex not in legacy]
        wears = min(MAX_WEARS, max((count for _, count in on), default=0))
        if not (owned and isinstance(name, str) and name and wears):
            left_out.append(index)
            continue
        found = {grades.get((text(items[defindex], "name") or "").lower()) for defindex in owned}
        mixed += len(found) > 1
        skins[str(index)] = {
            "grade": found.pop() if len(found) == 1 else None,
            "name": name,
            "picture": None,
            **({"warPaint": tool} if tool is not None else {}),
            "weapons": sorted({defindex for defindex, _ in on}),
            "wears": list(range(1, wears + 1)),
        }
    mapped = {
        str(defindex): {"skin": kit, "weapon": normal[defindex]}
        for defindex, kit in sorted(legacy.items())
        if defindex in normal and str(kit) in skins
    }
    report = {
        "paint kits": len(kits),
        "skins": len(skins),
        "left out": left_out,
        "named (Unused) but owned": sum("(unused)" in skin["name"].lower() for skin in skins.values()),
        "wears per skin": sorted({len(skin["wears"]) for skin in skins.values()}),
        "war paint tools": len(tools),
        "war paints": sum("warPaint" in skin for skin in skins.values()),
        "older skins": len(legacy),
        "older skins mapped": len(mapped),
        "without a grade": sum(skin["grade"] is None for skin in skins.values()),
        "of those, a grade per weapon": mixed,
    }
    return {"legacy": mapped, "skins": skins, "v": 1}, report
