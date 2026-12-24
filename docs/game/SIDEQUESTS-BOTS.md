# Bots in team contracts (#1960)

On PvP a share of each team's TF2 bots helps with the running [team contract](SIDEQUESTS.md); the rest plays the
map objective. The code is `titan-missions/sidequest-bots.sp`; the walking is `titan/botwalk.inc`, the one the neutral
robots use.

- `titan_sidequests_bots` is the share in percent, rounded up. 0, the default until each kind has passed its test on a
  server, means no bot helps. One living player or bot of a team is always left for the map objective.
- `escort`: a team's bots walk with their Civilian and shoot who comes near; the other team's bots hunt it. The other
  kinds follow one at a time; until then bots ignore them.
- The nearest bots are picked. An Engineer never helps, a Medic only guards, a Sniper or Spy only hunts, and a bot with
  the flag brings it home first. A bot that dies or gets stuck is replaced within a second.
- Bots never earn anything, and with the setting on a contract that only bots won is called off: at least one player who
  is not AFK must have taken part.
- The log says which bot was picked for what (at most 20 lines a contract) and at the end what they did and what it cost.
- `game/tests/contract-bots.sh` checks this on a real server with 20 bots.
