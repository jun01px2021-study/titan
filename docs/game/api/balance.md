# Game API v1: balance

The weapon lists staff change on titan.tf (titantf/titan#1706). Written by hand:
the domain has routes and no events. Contract source:
`packages/game-contract/src/domains/balance.ts`; routes:
`apps/server/src/routes/game/domains/balance.ts`.

A server asks once a map, keeps the answer on disk and puts it over its config
file. Without an answer it uses the copy on disk, then the config file.

| route | contract |
|---|---|
| `GET /balance/:list` | `{ list, version, weapons, changed }`, supports `ETag`/304. `x1000` is the only list. `version` 0: nobody changed the list, `weapons` is empty and the config file is right. From 1 up `weapons` has every weapon of the list. `changed` names the weapons that differ from the version this server reported last. Rate limit 60/min. |
| `POST /balance/:list/loaded` | `{ version }` → `{ ok: true }`. The version of the list the calling server put in use. Rate limit 60/min. |
