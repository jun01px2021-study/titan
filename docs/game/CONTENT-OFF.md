# Outdated Titan content on a server

A player whose Titan Launcher content is outdated is told so when they join, and is not shown
Titan's custom content until they update (titantf/titan#1442). Nobody is kicked or kept waiting.

1. Titan Launcher reports the packs that are on, with their versions (`PUT /api/core/launcher-packs`).
2. titan-server asks `GET /api/game/v1/players/:id/launcher?map=<map>` in the background. The answer
   names the outdated packs **that map uses** (`services/content/pack-use.ts`): a `maps-*` pack when it
   holds the map, a `mode-*` pack on the maps of its mode, any other pack always. It is `null`
   without a live launcher sign-in or a report of the last 30 days: then nothing happens at all.
3. Outdated: custom content is off at once. The chat line comes 10 to 15 seconds after the player
   entered, after a second look, because the launcher reports an update up to a minute late.
4. The server looks again every minute. Not outdated any more: content is on again.

`titan-server/packwarn.sp` decides, `titan-server/contentoff.sp` and `titan-api/content_off.sp` carry it
out. Log lines start with `[Packs]` and hold no names or Steam ids.

## What one player can be spared

| Content | Off for that player | How |
| --- | --- | --- |
| Trails, pets, robot, title and respawn effects, snow | yes | the plugins read `contentOff` from titan-api, as for Low Performance Mode (`include/titan/lowperf.inc`) |
| Fireworks and confetti (New Year, MvM victory, the consumable) | no | they use only TF2's own effects and sounds, so they look right with any content; Low Performance Mode still turns them off |
| Emotes over a head | yes, except the AFK sign | `titan-effects/visibility.sp` |
| Custom sounds | yes | a sound hook leaves the player out |
| Sounds played at a place in the world (ambient) | no | the engine sends them to everyone |
| Skins | no | a skin hides the class model under it for everyone. A player whose game does not have our skin files (no download from the server, and no current Titan Core pack) sees the class model instead (`titan-cosmetics/skin_viewers.sp`) |
| Custom models of buildings, bosses, projectiles and pickups | no | an enemy or a shot you can't see is worse than an old model |
| Maps and their own files | no | the download list is the same for everyone |

A "no" must be safe with old files: **give a changed map, model, material or sound a new file name.**
