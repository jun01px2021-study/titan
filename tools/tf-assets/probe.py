"""Prints how TF2's item files are built (key names, counts, a few names), for
writing the readers in this folder. Temporary, for #1404."""

import collections
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from game_files import NEEDED, PROTO_DEFS, PROTO_NAMES  # noqa: E402
from item_catalog import numbered_items  # noqa: E402
from items import read_schema  # noqa: E402
from proto_defs import message, read_proto_defs  # noqa: E402
from trade_goods import read_game_file, resolve  # noqa: E402
from vdf import decode_text, lower_keys, parse_vdf  # noqa: E402


def shape(node, depth=3):
    if not isinstance(node, dict):
        return "text"
    if depth == 0:
        return f"{{{len(node)}}}"
    return {key: shape(value, depth - 1) for key, value in list(node.items())[:14]}


def tail(value):
    return value.decode("utf-8", "replace") if isinstance(value, bytes) else value


game = sys.argv[1]
opened = {}
for path in NEEDED:
    loose = os.path.exists(os.path.join(game, *path.split("/")))
    print(path, "loose" if loose else "archive", len(read_game_file(game, path, opened)))
schema, tokens = read_schema(game)
print("blocks", {key: len(value) for key, value in schema.items()})
for name, block in schema["attribute_controlled_attached_particles"].items():
    named = [(key, tokens.get(f"attrib_particle{key}")) for key in block]
    print("effects", name, len(block), "named", sum(bool(n) for _, n in named), named[:3], named[-2:])
    print("   entry keys", collections.Counter(k for v in block.values() for k in v).most_common(12))
    print("   no name", [key for key, n in named if not n][:12])
print("particle tokens", sum(key.startswith("attrib_particle") for key in tokens))
print("rarities", shape(schema.get("rarities"), 2))
collections_block = schema["item_collections"]
print("collections", len(collections_block), list(collections_block)[:4], shape(next(iter(collections_block.values()))))
print("collection shapes", collections.Counter(tuple(sorted(c.get("items", {}))) for c in collections_block.values()).most_common(12))
prefabs = schema["prefabs"]
tools, skinned, taunts = [], [], []
for key, raw in numbered_items(schema):
    item = resolve(raw, prefabs)
    kit = item.get("static_attrs", {}).get("paintkit_proto_def_index") or item.get("attributes", {}).get("paintkit_proto_def_index")
    if (item.get("tool") or {}).get("type") == "paintkit":
        tools.append((key, raw, item, kit))
    elif kit is not None:
        skinned.append((key, raw, item, kit))
    if item.get("item_slot") == "taunt":
        taunts.append((key, item))
for label, found in (("tools", tools), ("skinned", skinned)):
    print(label, len(found), "with a kit id", sum(bool(f[3]) for f in found), "ids", len({str(f[3]) for f in found}))
    for key, raw, item, kit in found[:2] + found[-2:]:
        print("  ", key, raw.get("name"), "|", raw.get("prefab"), "|", item.get("item_name"), item.get("item_class"), kit)
        print("     raw", shape(raw, 2), "static", item.get("static_attrs"), "rarity", item.get("item_rarity"))
print("skinned classes", collections.Counter(f[2].get("item_class") for f in skinned))
print("taunts", len(taunts), "with classes", collections.Counter(len(t.get("used_by_classes") or {}) for _, t in taunts))
print("taunt", [(k, t.get("item_name"), t.get("image_inventory")) for k, t in taunts[:2]])
defs = read_proto_defs(read_game_file(game, PROTO_DEFS, opened))
print("proto kinds", {kind: len(found) for kind, found in defs.items()})
for kit in defs[9][:3] + defs[9][-2:]:
    header = message(kit[1][0])
    print("kit", tail(header[1][0]), tail(header.get(2, [b""])[0]), "header", list(header), "token", tail(kit.get(2, [b""])[0]), "fields", {k: len(v) for k, v in kit.items()})
    first = message(kit[5][0]) if 5 in kit else message(next(v for k, v in kit.items() if k > 6)[0])
    print("   item", list(first), "template", message(first[1][0]), "data", {k: len(v) for k, v in message(first[5][0]).items()} if 5 in first else None)
print("kits prefab only", sum(bool(message(k[1][0]).get(5, [0])[0]) for k in defs[9]), "without items", sum(not any(f >= 5 and f != 6 for f in k) for k in defs[9]))
print("item defs", [(message(d[1][0])[1][0], tail(message(d[1][0]).get(2, [b""])[0]), d.get(2), len(d.get(4, []))) for d in defs[8]])
raw_names = parse_vdf(decode_text(read_game_file(game, PROTO_NAMES, opened)))
names = lower_keys(raw_names)["lang"]["tokens"]
nines = [(k, v) for k, v in names.items() if k.startswith("9_")]
print("proto names", len(names), "of kits", len(nines), nines[:3], nines[-2:])
print("kit tokens in tf_english", [(k, v) for k, v in tokens.items() if "paintkit" in k][:8])
