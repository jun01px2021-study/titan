# Tank battles (titantf/titan#159)

A game mode where every player is a small tank, plugin `titan-tanks`. Only staff start it, with one command. While it is
off the plugin hooks nothing and changes nothing.

## The idea

The issue asked for a mode where players fight as or in tanks. This is "as": the player is the tank. A vehicle to get
into needs driving physics and a second set of controls that TF2 does not have, and it would stand in the way on stock
maps. A player who is a tank uses TF2's own movement, hits, kills and respawns, so the maps, bots and scores work.

## Rules

| | A tank |
| --- | --- |
| Health | 600 for every class. Health packs and lockers repair it as they heal a player |
| Speed | 200 units a second for every class (a Heavy walks 230). It does not jump |
| Weapon | one cannon on the attack key. A direct hit does 120 before TF2's distance rules, the blast less |
| Loading | 2.5 seconds after each shell. Hold the key to fire as soon as it is loaded |
| Shell | TF2's rocket at 1400 units a second, so it can be seen and dodged |
| Hits | falls do nothing, blasts do not push it, and its own shell hurts it half |

About five direct hits wreck a tank, so a duel lasts some 12 seconds and cover matters. All classes are equal: weapons,
buildings, disguises and taunts are off. Everybody plays in third person, because a tank is longer than a player.

## Who wins

The map's own goal and clocks stay as they are. In addition, the first team that wrecks 30 enemy tanks in a round wins
it. So the point still pulls both teams together, and a round with an even fight around it ends too.

- Only a kill by an enemy is a wreck. TF2 gives a suicide or a fall soon after a hit to the player who hit last.
- Wrecks start at 0 in every round. Tanks come back with the normal respawn waves.
- When the round is won, everybody is his class again until the next round starts.

## Maps and servers

The command starts the mode only where it can work, and says why not otherwise.

- Maps: `koth_`, `cp_`, `pl_`, `plr_`, `ctf_` and `sd_`. Best are open maps with wide ways and few stairs, such as
  `koth_viaduct`, `koth_harvest_final` and `cp_badlands`. Ways that need a jump are closed to a tank.
- Not on Mann vs. Machine, Idle and Sandbox servers, arena, a server with a zombie mode, or any server whose game mode
  has rules of its own, such as x1000 or dodgeball.
- Not while another event that staff started runs, such as a spy operation.
- 6 to 24 players. Bots play too: they fire at the nearest enemy they see.

## How a tank is made

The player stays a normal player with a normal hull. His body is not drawn, and four entities show the tank:

1. a small prop that is not drawn, held in the middle of the player (the same way as the prop skins);
2. TF2's MvM Tank model at 45%, fixed to it, in the colour of the team. That is as high as a player, but longer;
3. and 4. its two tracks, which turn as fast as he drives.

`titan-tanks/look.sp` is the only owner of these four, and `titan-tanks/cannon.sp` of the shells. They go on death, on
leaving, when he spawns again after a change of class or team, at the end of a round, at the end of the map, at the stop
and when the plugin unloads. A full server of 32 tanks has 128 such entities. When the server has no room for four more,
the player stays visible as his class and plays on, and the plugin tries again.

Because the hull is the player's, the nose of the tank can go into a wall, and a shell can pass its outer corners.

## Staff

| Command (flag `i`) | What it does |
| --- | --- |
| `sm_tanks start` | everybody is a tank now, also in the middle of a round |
| `sm_tanks stop` | everybody is his class again, with its weapons and the same part of his health |
| `sm_tanks` | says what runs, or why it cannot run here |

It also ends at the end of the map, when the plugin unloads and after 5 minutes without real players. Buildings are
removed at the start.

Settings: `titan_tanks_health` (600), `titan_tanks_reload` (2.5 seconds) and `titan_tanks_wrecks` (30, 0 for the map's
goal only), see [CONVARS.md](CONVARS.md). The other numbers are at the top of `titan-tanks/globals.sp` and `cannon.sp`.

## XP, quests and LAW

The plugin pays nothing. A wreck is a normal kill and a win a normal round win, so what exists pays and counts them once.
The kill is made with a rocket and no weapon, so it counts for no Strange weapon.

## What it costs

- Off: one command and three settings.
- On: one timer four times a second and three hooks on each tank.

## The test on a running server

`game/tests/tank-battle.sh` plays the mode with bots on a real TF2 server, on a GitHub runner that is thrown away
(`.github/workflows/tank-battle.yml`, when these files change or by hand). It checks the start, resupply, respawn, leaving,
the stop, a whole battle of 9 against 9 to 12 wrecks, the next round, the end without real players, a map change and an
unload, and that each class then has its health, speed, weapons, body and camera back.

Bots cannot show a person's attack key, the text and sounds for people, how a tank looks on a screen, or that a player's
own hats are drawn again. A win by the map's goal is not played either.

## Later, if players like it

- Light, medium and heavy tanks by class, and a turret that turns apart from the body.
- Shells with a different effect, and repair spots.
- A map made for tanks, and a place in the end-of-map vote.
