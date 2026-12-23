# Slender Fortress (vendored source)

Slender Fortress Modified Versions by Mentrillum (Kenzzer, KitRifty), GPL-3.0 (`LICENSE`), for the
Slender Fortress mode of the Multi-Mod server (titantf/titan#43).

| Part | Version | Upstream | Files here |
|---|---|---|---|
| Slender Fortress | 1.8.0 Alpha 2.73d, tag `v1.8.0alpha2.73d` (commit 7bc3ade0), the newest release | https://github.com/Mentrillum/Slender-Fortress-Modified-Versions | `sf2.sp`, `sf2/`, `include/sf2.inc`, `include/sf2/` |
| CBaseNPC includes | 1.15.4.126 | https://github.com/TF2-DMB/CBaseNPC | `include/cbasenpc.inc`, `include/cbasenpc/` |
| CollisionHook include | 1.4.0.102 | https://github.com/voided/CollisionHook | `include/collisionhook.inc` |
| More Colors include | 1.9.1 (commit 5fd5e7a) | https://github.com/DoctorMcKay/sourcemod-plugins | `include/morecolors.inc` |

The SF2 files are the release's `addons/sourcemod/scripting`, unchanged except one line taken from
upstream master after the release (286b382, 29 Aug 2025): `sf2/npc.sp` creates the boss with
`new CBaseNPC()`, as the CBaseNPC 1.15 include expects. Ours (titantf/titan#1729): `include/morecolors.inc`
puts `[SF2]` on every chat line but the authors' credits and the round lines to one player
(`CPrintToChatRound`: camping warning, stolen credits, forced in, no pages in grace, ghost mode timeout), and sends it through the message hooks, so
`titan-chattag` writes the titan.tf tag and the players' name loadouts; two lines that used `PrintToChat`
use `CPrintToChat`.

Built by `game/scripts/compile-sf2.sh` (CI and `game/server/setup-addons.sh`), never from
`server/plugins/*.sp` like the other server plugins. The extension builds the includes belong to are
pinned by sha256 in `setup-addons.sh`; the extension, include and gamedata versions move together.

What it needs on the server, all required (the plugin does not load without them):

- extensions: TF2Items (`game/vendor/lock.json`), CBaseNPC and CollisionHook (`setup-addons.sh`),
  DHooks, SDKHooks, SDKTools and ClientPrefs (in SourceMod 1.12);
- plugins: `tf2attributes` (`TITAN_MODE=x1000`, `setup.sh`) and `nativevotes` (`TITAN_HUB_PLUGINS`);
- gamedata `sf2.txt`, `cbasenpc.txt`, `collisionhook.txt`, `tf2.items.txt`, `tf2.attributes.txt`.

SteamWorks and SteamTools are optional (the game description); the `store` includes are not used.

## On the server

A new `sf2.smx` comes with the plugin releases (`plugin-release.sh`, `plugin_github.py`): it replaces the
one in `plugins/disabled/slender/` and loads with the next Slender map.

`setup-addons.sh` builds it on every run with `TITAN_MODE=x1000` and `TITAN_GAMEMODES=1` (the
pinned compiler) into `plugins/disabled/slender/sf2.smx`, which `map-cfg/slender/slender_.cfg` loads
on `slender_` maps. The x1000 servers run the 32-bit `srcds_run`, so the extensions are the 32-bit
builds (CBaseNPC 1.15.4.128, titantf's fork, #1289) of the pinned CBaseNPC and CollisionHook releases, each with its gamedata. The `Slender Fortress`
group of `game/custom/hub/umc_mapcycle.txt` puts one `slender_` map in each map vote; the maps, the
FastDL content and the credits are in `docs/game/SLENDER.md`.

- `gamedata/sf2.txt` is upstream master's of 16 Dec 2026 (the current TF2 update), not yet checked
  against `bin/server_srv.so`; `gamedata/cbasenpc.txt` is the CBaseNPC 1.15.4.126 release's.
- `configs/sf2/` (boss profiles and packs, class stats, special rounds, restricted weapons) and
  `translations/sf2.phrases.txt` are this repo's; the plugin logs an error without `class_stats.cfg`
  and does not load without its phrases.
- `sf2bots` and `sf-botslay`, which `slender_.cfg` loads after it, stay the old archive's.
