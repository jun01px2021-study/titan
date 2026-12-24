# Game API v1: balance

The weapon lists and subtitles players and staff change on titan.tf (titantf/titan#1706). Written by hand:
the domain has routes and no events. Contract source:
`packages/game-contract/src/domains/balance.ts`; routes:
`apps/server/src/routes/game/domains/balance.ts`.

A server asks once a map for each list it uses, keeps the answer on disk and puts it over its config
file. Without an answer it uses the copy on disk, then the config file.

| route | contract |
|---|---|
| `GET /balance/:list?over=` | `{ list, version, weapons, changed }`, supports `ETag`/304. The lists are `x1000-pvp`, `x1000`, `x1000-mvm`, `x10`, `ff2`, `ma-bans` and `ma-subtitles`. `x1000-pvp` is on top of `x1000` on normal x1000 maps, `x1000-mvm` on Mann vs. Machine maps, and `ff2` on top of `x10` on Freak Fortress maps: a weapon in the list on top does not use the one below. `version` 0: nobody changed the list, `weapons` is empty and the config file is right. From 1 up `weapons` has every weapon of the list. `changed` names the weapons that differ from the version this server reported last; with `over`, the list on top this map, it leaves out the weapons that list replaces. `ma-bans` has the weapons nobody can use on Machine Attacks maps and nothing else, at version 0 too: each has the attribute `banned`, a `name` and a `reason` (one line, at most 191 bytes). `ma-subtitles` has the lines that differ from the files of the Machine Attacks maps, of every map: `keys` has one entry, the map, `/` and the line's name in the file, and `text` is the new text with `\n` as two characters for a line break. Rate limit 60/min. |
| `POST /balance/:list/loaded` | `{ version }` → `{ ok: true }`. The version of the list the calling server put in use. Rate limit 60/min. |
