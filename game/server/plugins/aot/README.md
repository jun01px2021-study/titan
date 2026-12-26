# Attack on Teufort

Servers with `TITAN_GAMEMODES=mvm` run [Attack on Teufort](https://github.com/AttackonTeufort/AOT) (GPL-3.0) from the
release in `pin.env`. Its missions and settings are the release's own; `aot.smx` is built from the source in the same zip
with one change.

| File | What it changes |
|---|---|
| `reach-steps.patch` | The search for a way from the robots to their goal takes 30 areas of the map each frame, not 400 every half second. One call took 6 to 12 ms of a 15 ms frame (titantf/titan#2204). |

AOT's own code has the same change on `master`. When `pin.env` moves to a release that has it, delete the patch and
`game/scripts/compile-aot.sh`, and let `setup-addons.sh` install the zip's `aot.smx` again.
