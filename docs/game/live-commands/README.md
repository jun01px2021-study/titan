# Live server commands (snapshot, 2026-12-21)

Every `sm_` command of the plugins that the live server listed in `sm plugins list` on
2026-12-21 (titan plugins `3.1.0.136`): 531 commands. This is a hand-made snapshot, not
generated output. For `main`, the generated references are
`apps/fumadocs/content/docs/commands.mdx` (player commands) and
[../../ops/staff-commands.md](../../ops/staff-commands.md) (staff commands), from
`scripts/game/docs-gen.ts`.

- [titan.md](titan.md): the titan plugins, read from the `plugins-v3.1.0.136` tag and
  `game/server/plugins`. Aliases of one handler share a row.
- [third-party.md](third-party.md): stock SourceMod 1.12, Ultimate Mapchooser and the
  third-party plugins, one row per command, with where each was read.

Flags are SourceMod admin flag letters (`a` reservation, `b` generic, `c` kick, `d` ban,
`e` unban, `f` slay, `g` changemap, `h` convars, `i` config, `j` chat, `k` vote, `m` rcon,
`n` cheats, `t` custom6, `z` root).

## Collisions

Two plugins on the live server register each of these names, so both handlers run.
`scripts/game/collisions.ts` does not see them: it reads the titan plugins and the
enabled vendored plugins, not the Hub plugins of `TITAN_HUB_PLUGINS`.

| Command | Plugins |
| --- | --- |
| `sm_help` | Titan Players, Admin Help |
| `sm_settings` | Titan Players, Client Preferences |
| `sm_trail`, `sm_trails` | Titan Items, Trails Chroma |

## Not covered

- No source or documentation found: Titan 2 - Pose, Titan.TF - Models, Noise Maker
  Player, SM Voice Amount, Projectile stop, TF2 Custom Projectiles, [TF2]Be Merasmus!.
- Partly known: Titan.TF - Vote Mute/Silence (only `sm_votemute`), Titan.TF - Resize
  (only the commands in `configs/admin_overrides.cfg`). Titan.TF - Be the Robot and
  Titan.TF - Destroy Buildings are inferred from the plugins they appear to rebuild.
- No `sm_` command: stuck (Erreur 500) registers `stuck` and `unstuck`.
- The titan plugins that were not in the live list (Titan Chat, Economy, Cosmetics, Plus,
  Admin, Battle Pass, Bounty, Challenges, Missions, MvM, HUD, Content) are left out.

`sm cmds <plugin>` on the server gives the exact list of any plugin above.
