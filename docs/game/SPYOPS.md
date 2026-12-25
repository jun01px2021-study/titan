# Spy operations (titantf/titan#379)

A story event for normal maps, plugin `titan-spyops`: talk to three contacts, find a bomb and stop it before the other
team does. Only staff start it, with one command. While it is off the plugin hooks nothing and changes nothing.

## The story

Operation Hollow Crate. A hoarder called the Squirrel has bought thousands of crates on credit. Tonight he blows up the
depot with everybody else's, so that his are the only ones left and he can name the price. RED and BLU both want to be
the crew that stops him.

## How it goes

RED and BLU race. Each team goes through the same steps on its own, while the normal round goes on around them.

| Step | Where | What happens |
| --- | --- | --- |
| 1. Briefing | Agent Thimble, the handler | says who the Squirrel is and that Ledger saw the bomb |
| 2. The clue | Ledger, the night clerk | marks the bomb for the team |
| Optional, after 1 | Patch, the clockmaker | says which wire to cut: the team defuses twice as fast |
| 3. The bomb | a ring on the ground | stand in it to fill the bar of the team |

- **Talking.** Stand within 110 units of a contact. The contact says three lines, one every two seconds, and the whole
  team reads them in chat. If the listener dies or leaves, the talk goes on where it stopped when a teammate comes. No
  menu opens and nobody is held in place.
- **Finding.** Each team sees markers only for what it needs next. The bomb lies there from the start and beeps, so who
  passes it can hear it, but a team can work on it only after the clue.
- **Defusing.** The rules are those of the `defuse` team contract (`titan-missions/sidequest-defuse-rules.sp`): 15 to 25
  seconds of work by team size, more people are faster, an enemy in the ring pauses it, an empty ring slips back.
  Without Patch's advice it goes at half speed. Bots block, but do not defuse. A cloaked Spy does neither.

## How it ends

| End | When | Rewards |
| --- | --- | --- |
| Won | a team fills its bar first | the helpers of that team |
| Lost | the clock ends (6 minutes). The bomb goes off, and hurts nobody | none |
| Called off | staff stop it, the round or the map ends, or no people for a minute | none |

## Rewards

A won operation pays what a won `defuse` team contract pays, through the same two events (`teamcontracts.start` and
`teamcontracts.complete`): 1,000 XP before boosts and a 25% chance of an item. The server decides it, and its limit of
paid contracts for each player and hour counts here too. The site lists the run as "Defuse the bomb".

- Paid is who helped for two seconds with a contact or at the bomb, or shot an enemy off it, and is on the winning team
  at the end. People who are AFK and bots are not paid.
- Never twice: a run is closed once, no team contract runs at the same time (`titan_sidequests` is held at 0 and put back
  after), and only one won operation a map pays.
- It needs 4 people, with at least one on each team. `sm_spyops test` runs with one person and pays nothing.

## Maps and servers

Decided: no map of its own. The contacts and the bomb get places from the shared spot finder (`titan/spots`), far apart
and where players can walk, so they are somewhere else each time.

- Maps: `koth_`, `cp_`, `pl_`, `plr_`, `ctf_` and `sd_`, without stages. Good ones are `koth_harvest_final`,
  `koth_viaduct`, `cp_badlands` and `pl_badwater`.
- Not on Mann vs. Machine, Idle and Sandbox servers, arena, a server with a zombie mode, or one whose game mode has rules
  of its own.
- Not while another event that staff started runs, such as tank battles.

## Is it a scheduled event?

Not yet. Staff start it when enough people play. A schedule can come later, when a few operations with real players have
shown that the clock and the distances are right.

## Staff

| Command (flag `i`) | What it does |
| --- | --- |
| `sm_spyops start` | an operation with rewards |
| `sm_spyops test` | the same without rewards, for one person or more |
| `sm_spyops stop` | calls it off, nobody is paid |
| `sm_spyops` | says how far both teams are, or why it cannot start here |

Settings: `titan_spyops_time` (360 seconds) and `titan_spyops_min_players` (4), see [CONVARS.md](CONVARS.md). The rules
are in `titan-spyops/rules-pure.sp`, the texts of the contacts in `titan-spyops/contacts.sp`.

## What it costs

- Off: one command and two settings.
- On: one timer twice a second, five event hooks and four props (three contacts and the bomb), plus the small script
  entity of the spot finder. All go at every end, at the end of the map and when the plugin unloads.

## Later, if players like it

- More operations with other contacts and places, and a schedule on the site.
- Voices for the contacts, and a contact who lies.
