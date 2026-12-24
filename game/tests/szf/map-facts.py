"""What a Super Zombie Fortress map file asks for (titantf/titan#1927), printed as Markdown list lines.

  map-facts.py <map.bsp> [folder with the plugin's source]

With the source, it names the map's szf_ entity names that this build of the plugin does not know. Reads only.
"""
import hashlib, os, re, sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "../missions/ma-talk"))
import bspio

COMMAND = re.compile(r"\bcommand,([^,]+)", re.I)  # an output that runs a console command: <target>,Command,<text>,...


def known(source):
    """every "szf_..." text in the plugin's source"""
    found = set()
    for folder, _, names in os.walk(source):
        for name in names:
            if name.endswith((".sp", ".inc")):
                with open(os.path.join(folder, name), encoding="utf-8", errors="replace") as f:
                    found.update(x.lower() for x in re.findall(r'"(szf_\w+)', f.read(), re.I))
    return found


def main():
    path = sys.argv[1]
    with open(path, "rb") as f:
        data = f.read()
    print(f"- File `{os.path.basename(path)}`, {len(data) / 1e6:.1f} MB, sha256 `{hashlib.sha256(data).hexdigest()}`")
    counts, names, commands = {}, set(), set()
    for entity in bspio.entities(data):
        for key, value in entity:
            if key.lower() == "classname":
                counts[value] = counts.get(value, 0) + 1
            elif key.lower() == "targetname" and value.lower().startswith("szf_"):
                names.add(value.lower())
            else:
                commands.update(x.strip() for x in COMMAND.findall(value.replace("\x1b", ",")))
    wanted = ("team_control_point", "info_player_teamspawn", "team_round_timer", "func_respawnroom", "trigger_capture_area")
    print("- Entities: " + ", ".join(f"{counts.get(x, 0)} {x}" for x in wanted))
    print("- Names for the plugin: " + (", ".join(f"`{x}`" for x in sorted(names)) or "none"))
    print("- Console commands of the map: " + (", ".join(f"`{x}`" for x in sorted(commands)) or "none"))
    if len(sys.argv) > 2:
        texts = known(sys.argv[2])
        new = sorted(x for x in names if not any(x.startswith(t) for t in texts))
        print("- Names this build of the plugin does not know: " + (", ".join(f"`{x}`" for x in new) or "none"))


if __name__ == "__main__":
    main()
