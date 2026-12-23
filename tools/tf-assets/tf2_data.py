"""The TF2 item data job (.github/workflows/tf2-data.yml, titantf/titan#1404):
notices a new TF2 build, turns its item files into the site's data files and
publishes them. Runs on a GitHub runner, with no TF2 install and no password.

  python -I tools/tf-assets/tf2_data.py check [--force] [--dry-run]   is there a new build? (go=true/false)
  python -I tools/tf-assets/tf2_data.py files                         the game files to download
  python -I tools/tf-assets/tf2_data.py build --game <tf> --out <folder>
  python -I tools/tf-assets/tf2_data.py pictures --out <folder> [--dry-run]
  python -I tools/tf-assets/tf2_data.py publish --out <folder> [--force]
  python -I tools/tf-assets/tf2_data.py failed                        tells the site which step failed

The game's files and what is made of them stay on the runner: nothing here
prints more than counts and a few names. The shapes of the files are in
packages/contracts/src/tf2-items/skin.ts and packages/tf-stage/src/catalog.ts.
"""

import argparse
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
# python -I leaves the script's own folder off sys.path; the readers live next to it.
sys.path.insert(0, HERE)

import site_client  # noqa: E402
import wiki_pictures  # noqa: E402
from catalog_models import write_compact_json  # noqa: E402
from item_catalog import CLASSES, build, child, effect_names  # noqa: E402
from items import read_schema  # noqa: E402
from live_models import settle_models  # noqa: E402
from proto_defs import read_proto_defs  # noqa: E402
from skin_data import build_skins  # noqa: E402
from taunts_effects import build_taunts, build_unusuals  # noqa: E402
from trade_goods import ENGLISH, ITEMS_GAME, extract, read_game_file  # noqa: E402
from vdf import decode_text, lower_keys, parse_vdf  # noqa: E402

PROTO_DEFS = "scripts/protodefs/proto_defs.vpd"
PROTO_NAMES = "resource/tf_proto_obj_defs_english.txt"
STEAM_INF = "steam.inf"
GAME_FILES = (STEAM_INF, ITEMS_GAME, ENGLISH, PROTO_DEFS, PROTO_NAMES)
UPDATE_CHECK = "https://api.steampowered.com/ISteamApps/UpToDateCheck/v1/?appid=440&version=0"
BUILD_FILE = "build.txt"
CLASS_IDS = tuple(class_id for class_id, _ in CLASSES)
DATA_FILES = (
    *(f"items-{class_id}.json" for class_id in CLASS_IDS),
    "trade-goods.json",
    "effects.json",
    "skins.json",
    "taunts.json",
    "unusuals.json",
)
# Fewer than this means the files were read wrong; the server has the same floors.
FLOORS = {"skins": 100, "taunts": 100, "hat": 300, "taunt": 180, "weapon": 4}


def output(name, value):
    """A result for the workflow's later steps."""
    path = os.environ.get("GITHUB_OUTPUT")
    if path:
        with open(path, "a", encoding="utf-8") as handle:
            handle.write(f"{name}={value}\n")
    print(f"{name}: {value}")


def read_json(out, name):
    with open(os.path.join(out, name), encoding="utf-8") as handle:
        return json.load(handle)


def steam_build():
    """The TF2 build Steam wants game servers to run now."""
    return int(json.loads(site_client.request(UPDATE_CHECK))["response"]["required_version"])


def check(args):
    build_now = steam_build()
    print(f"TF2 build {build_now}")
    go = args.dry_run
    if not go:
        try:
            published = json.loads(site_client.request(f"{site_client.SITE}/api/tf2-data/version"))["build"]
            print(f"published build {published}")
            go = args.force or published != build_now
        except (site_client.HttpError, ConnectionError) as error:
            # The site is being deployed or does not take the data yet; the next run asks again.
            print(f"::notice::the site did not say which build it has, so nothing was done: {error}")
    output("go", "true" if go else "false")


def downloaded_build(game):
    """The build the downloaded files are from."""
    with open(os.path.join(game, STEAM_INF), encoding="utf-8") as handle:
        return int(re.search(r"^ServerVersion=([0-9]+)", handle.read(), re.MULTILINE).group(1))


def live_classes():
    return {class_id: site_client.live_file(f"items-{class_id}.json")["items"] for class_id in CLASS_IDS}


def _models_on_site(models):
    found = site_client.on_site([f"models/{model}.glb" for model in models])
    return [model for model in models if f"models/{model}.glb" in found]


def _trade_goods(game):
    raw = [parse_vdf(decode_text(read_game_file(game, path, {}))) for path in (ITEMS_GAME, ENGLISH)]
    return {"items": extract(*raw)}


def too_few(counts):
    return [f"{name}: {counts[name]}, at least {floor} expected" for name, floor in FLOORS.items() if counts[name] < floor]


def build_files(args):
    schema, tokens = read_schema(args.game)
    catalog = build(schema, tokens)
    live = live_classes()
    asked, missing, marked = settle_models(catalog.classes, live, _models_on_site)
    print(f"models: {asked} the live lists do not name, {missing} of them not on the site; no 3D model yet: {len(marked)} items")
    for class_id in CLASS_IDS:
        print(f"items {class_id}: {len(catalog.classes[class_id])} (live {len(live[class_id])})")

    names = lower_keys(parse_vdf(decode_text(read_game_file(args.game, PROTO_NAMES, {}))))
    names = child(child(names, "lang"), "tokens") or {}
    defs = read_proto_defs(read_game_file(args.game, PROTO_DEFS, {}))
    skins, skin_report = build_skins(schema, tokens, defs, names)
    taunts, taunt_total = build_taunts(schema, tokens)
    unusuals, effect_report = build_unusuals(schema, tokens)
    goods = _trade_goods(args.game)
    print("skins:", ", ".join(f"{name} {value}" for name, value in skin_report.items()))
    print(f"taunts: {len(taunts['items'])} of {taunt_total} in the game files")
    print(f"trade goods: {len(goods['items'])}")
    for kind, report in effect_report.items():
        print(f"{kind} effects: {len(unusuals[kind])};", ", ".join(f"{name} {value}" for name, value in report.items()))

    counts = {"skins": len(skins["skins"]), "taunts": len(taunts["items"])}
    counts.update({kind: len(unusuals[kind]) for kind in effect_report})
    problems = too_few(counts)
    if problems:
        raise ValueError("too few entries: " + "; ".join(problems))

    os.makedirs(args.out, exist_ok=True)
    files = {f"items-{class_id}.json": catalog.class_file(class_id) for class_id in CLASS_IDS}
    files.update(
        {
            "trade-goods.json": goods,
            "effects.json": effect_names(tokens),
            "skins.json": skins,
            "taunts.json": taunts,
            "unusuals.json": unusuals,
        }
    )
    for name in DATA_FILES:
        write_compact_json(os.path.join(args.out, name), files[name])
    with open(os.path.join(args.out, BUILD_FILE), "w", encoding="utf-8") as handle:
        handle.write(str(downloaded_build(args.game)))


def _icons_to_find(classes, taunts, live):
    """({icon path: item name} the site has no picture of) among new icons."""
    named = {taunt["picture"]: taunt["name"] for taunt in taunts.values() if taunt["picture"]}
    for items in classes.values():
        named.update({entry["i"]: entry["n"] for entry in items.values() if entry.get("i")})
    for items in live.values():
        for entry in items.values():
            named.pop(entry.get("i"), None)
    found = site_client.on_site([f"icons/{icon}.webp" for icon in named])
    return {icon: name for icon, name in named.items() if f"icons/{icon}.webp" not in found}


def _dry_store(path, _data):
    return site_client.picture_url(path)


def pictures(args):
    skins, taunts = read_json(args.out, "skins.json"), read_json(args.out, "taunts.json")
    files = {class_id: read_json(args.out, f"items-{class_id}.json") for class_id in CLASS_IDS}
    classes = {class_id: file["items"] for class_id, file in files.items()}
    weapon_names = {defindex: entry["n"] for items in classes.values() for defindex, entry in items.items()}
    icons = _icons_to_find(classes, taunts["items"], live_classes())
    wanted = wiki_pictures.wanted_skins(skins["skins"], weapon_names)
    wanted.update({f"icons/{icon}": wiki_pictures.icon_files(name) for icon, name in icons.items()})

    if args.dry_run:
        have, store = {}, _dry_store
    else:
        publisher = site_client.Publisher()
        have = publisher.stored(list(wanted))

        def store(path, data):
            return publisher.store(path, wiki_pictures.web_picture(data))

    urls = wiki_pictures.collect(wanted, have, site_client.fetch_or_none, store)
    for kind in ("skins", "icons"):
        asked = [path for path in wanted if path.startswith(f"{kind}/")]
        absent = [path for path in asked if path not in urls]
        print(f"{kind}: {len(asked)} pictures wanted, {len(asked) - len(absent)} found; not on the Wiki: {absent[:12]}")
    wiki_pictures.set_skin_pictures(skins["skins"], urls)
    for taunt in taunts["items"].values():
        if taunt["picture"] in icons:
            taunt["picture"] = urls.get(f"icons/{taunt['picture']}")
    for items in classes.values():
        for entry in items.values():
            entry_url = urls.get(f"icons/{entry.get('i')}")
            if entry_url:
                entry["i"] = entry_url
    write_compact_json(os.path.join(args.out, "skins.json"), skins)
    write_compact_json(os.path.join(args.out, "taunts.json"), taunts)
    for class_id, file in files.items():
        write_compact_json(os.path.join(args.out, f"items-{class_id}.json"), file)
    for name, entries in (("skins", skins["skins"]), ("taunts", taunts["items"])):
        print(f"{name} with a picture: {sum(entry['picture'] is not None for entry in entries.values())} of {len(entries)}")


def publish(args):
    with open(os.path.join(args.out, BUILD_FILE), encoding="utf-8") as handle:
        body = {"build": int(handle.read()), "files": {name: read_json(args.out, name) for name in DATA_FILES}}
    if args.force:
        body["force"] = True
    try:
        answer = site_client.Publisher().post("publish", body)
    except site_client.HttpError as error:
        if error.status != 422:
            raise
        # The server refused the data and told staff itself.
        output("refused", "true")
        for reason in json.loads(error.body).get("refused", [])[:20]:
            print(f"::error::refused: {reason}")
        return 1
    for problem in answer.get("leftOut", [])[:20]:
        print(f"::warning::left out: {problem}")
    print(f"published build {body['build']}: {answer.get('counts')}")
    return 0


def failed(_args):
    """Tells the site which step failed (STEPS is the workflow's steps as JSON)."""
    steps = json.loads(os.environ.get("STEPS") or "{}")
    step = next((name for name, state in steps.items() if state.get("outcome") == "failure"), "setup")
    run_url = "{GITHUB_SERVER_URL}/{GITHUB_REPOSITORY}/actions/runs/{GITHUB_RUN_ID}".format_map(os.environ)
    message = f"The TF2 item data job failed at the step '{step}'. The site keeps the last good data."
    site_client.Publisher().post("failed", {"step": step, "message": message, "runUrl": run_url})


def files(_args):
    print("".join(f"tf/{name}\n" for name in GAME_FILES), end="")


COMMANDS = {"check": check, "files": files, "build": build_files, "pictures": pictures, "publish": publish, "failed": failed}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("command", choices=COMMANDS)
    parser.add_argument("--game")
    parser.add_argument("--out")
    parser.add_argument("--force", action="store_true", help="also when the site has this build already")
    parser.add_argument("--dry-run", action="store_true", help="publish and store nothing")
    args = parser.parse_args(argv)
    return COMMANDS[args.command](args) or 0


if __name__ == "__main__":
    sys.exit(main())
