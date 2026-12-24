# Game layer architecture: risks and open points (§17)

Section 17 of [ARCHITECTURE.md](ARCHITECTURE.md); the section numbers (§) point there.

- **Change streams** need the replica set, which exists in dev and prod. If they are
  disabled, staleness is bounded by the `hot` values, the 20 s rev poll (handler-touched
  sections) and the 10 min ETag revalidation (website changes).
- **Latency for "imm" actions.** A purchase, consume or casino round costs one round-trip
  (target p95 < 300 ms) and is applied within 60 s or not at all. Plugins show a
  "processing…" hint and must never apply the effect before `applied`.
- **Cross-package foundation changes.** The design touches files owned by other packages:
  `GameServer` and `serverFromToken`/`rotateServerToken` (servers), `Profile` LWW maps and
  the settings route (core), `lib/http.ts` and the Better Auth session `scope` (core/auth),
  `createDb` and `lib/tx.ts` (db). They are additive and done once by the foundation, with
  the owning package's tests still green; domains never edit them.
- **Mongoose ALS internals.** `ambientSession()` reads Mongoose's transaction ALS store; a
  Mongoose upgrade must keep the pinned unit test green.
- **Legacy data backfill.** The generic migration (`packages/migrate`) imports every table
  named by a `*LegacyTableMap` of `@hype/db` and keeps unmapped columns under
  `legacyExtra.<column>`. Game tables with their own map: `bounty` (`gameCasinoLegacyTableMap`),
  `law_spawn` (`gameEconomyLegacyTableMap`), `welcome` and `file`
  (`gameServerAdminLegacyTableMap`), `job_reward` (`gameChallengesContractsLegacyTableMap`).
  The game columns of website-owned tables (`quest`, `job`, `job_task`,
  `challenge_community`, `challenge`) are turned into the game models by the idempotent
  backfill `bun run --cwd apps/server game:backfill` (`scripts/game-backfill.ts`, which runs
  `services/game/quests-law/import.ts` and `services/game/challenges-contracts/import.ts`):
  `GameQuestDef` + `Quest.filter`, `Contract` text + `GameContractMeta`, `ContractTask`
  template law data + `filter`, `GameCommunityLaw`, `Challenge.filter`, and the team
  mission pool (`GameMissionDef`, below). Run it after every migration run, before cutover
  (`--dry-run` only counts the rows it would read); it reports unknown legacy parameter
  tokens and rows whose `law_module` is missing. It is never run from the plugin.
  **Team missions and the `mission` name clash:** the game's team mission table is also
  called `mission` (`name`, `points`, `score`, `law_module`, `enabled`, `gamemode`, `map`,
  `law_parameters`), while the inferred website schema maps `mission` to MvM completions
  (`statsLegacyTableMap` → `mvm_mission_completions`). The two shapes share no column, so a
  dump holding the team table lands there with every column under `legacyExtra` and no
  `steamId`. `importMissionDefs` recognises exactly those rows (`legacyExtra.law_module` +
  `legacyExtra.name`, no `steamId`), upserts `GameMissionDef` with key `legacy-<id>` (law
  code from `LawModule.legacyId`, `filter` from `law_parameters`, pool selectors `gamemode`
  and `map` copied verbatim, `enabled` kept), and deletes the misplaced copy so it does not
  pollute MvM statistics. Real completions are never touched, and with an MvM-completion
  dump the step finds nothing. Rows with an unknown `law_module` stay in place for a re-run.
  The migration reports these rows as invalid completions (no `steamId`/`time`); that is
  expected. In-flight `job_run_task` rows are not carried over (open contract runs restart).
- **Third-party plugins** that write MySQL themselves (calladmin, and SBPP until it is
  retired) are out of scope for the inventory; the weddings plugin is replaced by titan-chat's
  built-in weddings (#764, `Marriage` in Mongo). They still share SourceMod's single DB
  thread, which is why `titan-api` uses synchronous SQLite (§4.1).
- **Budgets need tuning.** The default budgets (§9.2) are deliberately conservative; the
  first weeks after cutover need a review of `GameServerBudget` against real traffic so that
  legitimate busy evenings do not suspend official servers.
- **Bans while degraded** (§7.5): a banned player with no cached `bans` section can join
  during an API outage until the background retry gets the answer (then kicked); each
  skipped check is logged (`banCheckSkipped`) for review. Fail closed (10 to 13 Dec 2026)
  kicked every player whenever the answer was missing, including on a dev-trust server.
- **Cutover.** Run `titan-api` and the new plugins on one staging server against the API
  while the legacy `core.smx` runs elsewhere. Then switch servers one by one (each server
  needs its own token, a fresh `titan_local.sq3` and the right trust tier). Legacy
  `core.sp`/`titan-core.sp` are removed after the last server switches; SBPP is retired at
  the same time.
- **In-game sign-in (MOTD, §9.5, #481): incidents.** It has no switch of its own any more
  (#1377): it is on for every official server whose key has the capability `sso`. To stop
  it for one server, revoke its key or lower its trust; to stop it everywhere, do that for
  each official server. New tickets and new landings then stop, but scoped sessions already
  made live on for up to 2 h from creation, so also delete those sessions in the app
  database. There is no admin page or route for this yet:

  ```js
  db.session.deleteMany({ scope: "game-motd" })
  ```

  Full web sessions are not touched. The affected players can sign in again with Steam.
- **In-game sign-in: the game server vouches for the player.** A ticket is made on the word
  of an official server's key (capability `sso`). That key can also report any player as
  present on its server, so a stolen official server key can sign in as any linked account
  that is not staff and not banned. The session it gets is scoped, lasts at most 2 h and
  has role `user`. Mitigations: keep official server keys in safe custody, and on suspicion
  revoke the key at once (runbook below) or lower the server's trust so it loses `sso`.
  A rotate without `revoke: true` keeps the stolen key working for 15 minutes
  (`TOKEN_GRACE_SECONDS` in `services/servers/tokens.ts`; measured: last accepted at
  874.5 s), so after a theft always use `revoke: true`. A ticket is bound to the key
  that made it, and every landing re-reads the server in MongoDB: after a revoke, a
  suspension, a disable or the loss of `sso`, tickets already handed out are refused at
  their next landing, from any API process (`motd-revoke.test.ts`). `motd-token` is a
  POST and resolves the key fresh. `motd-link` is a GET and may use the cached key
  (`SERVER_TOKEN_CACHE_MS`), so another API process can still hand out links for up to
  5 s (measured 5.1 s), but they carry the revoked key and never sign in.
- **In-game sign-in: after a server key theft.** In this order:
  1. Rotate the key with revoke: `POST /api/servers/admin/registry/:id/token` with
     `{ "revoke": true }` (admin role, logged to the staff log). The old key is refused at
     once.
  2. If sign-ins may have happened with it, delete the limited sessions:
     `db.session.deleteMany({ scope: "game-motd" })`.
  3. Put the new key on the game server.

  Suspending is not a step here. `POST /api/game/v1/admin/servers/:id/suspend` with a
  `reason` (admin role, logged to the staff log, #731) pauses a server that misbehaves,
  but the stolen key works again after `/unsuspend`.
