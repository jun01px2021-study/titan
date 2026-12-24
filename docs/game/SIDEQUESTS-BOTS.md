# Bots in team contracts (#1960)

On PvP a share of each team's TF2 bots helps with the running [team contract](SIDEQUESTS.md); the rest plays the
map objective. `titan-missions/sidequest-bots.sp` picks and walks them, `sidequest-bot-jobs.sp` says what they do in each
kind; the walking is `titan/botwalk.inc`, the one the neutral robots use.

- `titan_sidequests_bots` is the share in percent, rounded up. 0, the default until a kind has passed its test on a
  server, means no bot helps. One living player or bot of a team is always left for the map objective.
- `titan_sidequests_bots_kinds` lists the kinds that are on. In the others bots play the map as before.
- The nearest bots are picked. An Engineer never helps, a Medic only helps its own side, a Sniper or Spy only goes against
  the other, and a bot with the flag brings it home first. A bot that dies or gets stuck is replaced within a second.
- Bots never earn anything, and with the setting on a contract that only bots won is called off: at least one player who
  is not AFK must have taken part.
- The log says which bot was picked for what (at most 20 lines a contract) and at the end what they did and what it cost.
- `game/tests/contract-bots.sh` checks this on a real server with 20 bots: the escort alone, then each other kind once.

| Contract | A team's bots for their own side | Against the other team |
| --- | --- | --- |
| `escort`, `protect` | walk with their Civilian, stay by their Engineers | hunt the other team's |
| `king`, `target`, `wanted`, `laststand` | guard their marked player | hunt the other team's |
| `hotzone`, `crate`, `capture`, `defuse` | stand in the zone and hold it | shoot who comes |
| `extract` | guard the way out from beside it, as a bot inside would block players | shoot who comes |
| `defend` | hold their spot | attack the other team's spot |
| `cart` | push the cart | shoot who pushes |
| `heist` | fetch the case and bring it home, guard who carries it | hunt the carrier |
| `supply` | guard the case, which only players pick up, and who carries it | hunt the carrier |
| `goldrush`, `ducks` | walk to the nearest bar or duck | shoot who comes |
| `medic` | stand at their Medic to revive it, then guard it | attack at the other team's Medic |
| `line` | walk over the line once a life, or hold it | shoot who comes |
| `fort` | stay by their fort | shoot the other fort |
| `pumpkin` | shoot the nearest pumpkin bomb | |
| `destroy` | | hunt the class that counts |
| `crits`, `wager` | | hunt the nearest enemy |

The quiz and the other quick kinds are a player's own task, so no bot takes part. The MvM kinds are out: bots only help on
PvP.
