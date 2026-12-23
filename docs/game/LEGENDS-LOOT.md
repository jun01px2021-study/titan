# Legend loot (#863)

The API rolls and grants all loot (`apps/server/src/services/legends/loot-*.ts`, constants in
`@hype/contracts/legends-loot`). Rows go in `legends_loot`, with one row per player and moment
and the roll's seed, so an audit can replay it. Only damage counts, never the team.

- **Defeat.** When a legend is beaten, everyone with at least `max(1,000, 0.02% of the pool)`
  damage in `legends_damage` is paid by their damage place (#1779, `LEGEND_LOOT_PLACES`).
  Legend I amounts; credits grow by 25% per later legend (II ×1.25, VII ×2.5):

  | Place | Credits | Sure crate | Extra rolls |
  |---|---|---|---|
  | #1 | $500 | Legendary | 3, one of them an Epic item or better |
  | #2 and #3 | $300 | Epic | 2, one of them a Rare item or better |
  | #4 to #10 | $150 | Rare | 2 |
  | everyone else | $10, plus $1 per 5,000 damage, up to $75 | none | 1 |

  Everyone also gets the legend's own trading card. The extra rolls use the table below without
  the card, and without credits and gems for #1 to #10. The final blow pays $100 on top (flat),
  if that player is over the floor.

  Each player is paid once per legend, in their own transaction. A unique index on
  (boss, `defeat`, player) enforces this. The final blow starts the payout in the background
  (`payBossBanners`), and the `legends-loot` job retries anything left. That job also covers
  legends beaten before loot shipped. Each paid player gets a site notification,
  with the drops as pictures (`services/core/notification-rewards.ts`). The Legends page shows the
  same table before the legend falls (`legends-fight-loot.tsx`).
- **Robot.** When a robot dies, `legend.loot` gives one roll at half luck to each present
  player with at least `max(150, 5% of the robot's health)` damage on that robot. The limits:
  - one drop per player per robot (unique boss + `life` + player);
  - at most 3 robot drops per player, legend and UTC day (unique boss + player + `<day>#<n>`).

  These drops are granted through the reward kernel, inside the event's value budget.
- **Luck** comes from the player's damage rank: #1 = 1, #2–3 = 0.75, #4–10 = 0.5, the rest of
  the top tenth = 0.25, everyone else = 0. Luck multiplies each row's weight by
  `1 + 0.5 × luck × tier`, so only the rarer rows grow.
- **Table** for legend I, per mille at luck 0:

  | Drop | Weight |
  |---|---|
  | credits 5.00–25.00 | 300 |
  | gems 30–120 | 220 |
  | trading card | 170 |
  | Uncommon crate | 90 |
  | Rare item | 70 |
  | Rare crate | 50 |
  | Epic item | 45 |
  | Epic crate | 25 |
  | Legendary item | 20 |
  | Legendary crate | 10 |

  Each later legend raises the rarer tiers by 5% per tier step and currency by 25% (legend VII
  pays 2.5× currency). Items are a random droppable Titan item of that rarity. Crates are the
  Stack of Chests chests. An empty pool pays 2.50 × (tier + 1) credits instead.

- **The one-time top-up** (`loot-topup.ts`) pays the players of legends that fell on the old, small
  amounts the difference, once: a `defeat-topup` row per player and legend, then a marker
  (`legend-loot-topup-1779`) in `data_migrations` that stops the job.

| Route | Who | What |
|---|---|---|
| `GET /api/legends/loot/:slot` | anyone | Boss page: the newest 100 drops of that legend (player, moment, rank, damage, drops), `minDamage` and `defeatPlayers`. Cached 30 s. Private players show as "A private player". |
| `GET /api/legends/loot/players/:steamId` | anyone | Profile: the player's newest 100 legend drops. `hidden` (and empty) when their items are private, except to that player. |

Every drop carries `kind` (`credits` \| `gems` \| `card` \| `crate` \| `item`), `name`, `quality`,
`amount` (credits in dollars, or gems), `itemId`, and the rarity colour as `color` (RGB) and
`hex` (RRGGBB) for chat.

## Plugin contract (`titan-legends`)

1. **Robot kill.** Right after `legend.killed`, send
   `legend.loot {legendId, life, hitters: [{steamId, damage}]}`. The event is class `value`,
   server-scoped, at most 3 per server and minute, with up to 64 hitters.
   - `life` names that robot on this server and is never reused (for example
     `<map start>:<spawn count>`).
   - `damage` is what each player dealt to that robot.
   - Send only players who are still on the server.

   The result has:
   - `players[]`, each with `{steamId, rank, damage, drops[], text}`. Print `text` (or build the
     line from `drops[].name` coloured with `drops[].hex`) to that player.
   - `skipped[]`, each with `{steamId, reason}`. The reasons are `ABSENT`, `CAP`, `FLOOR`,
     `GRANTED`, `INACTIVE` and `NO_PROFILE`.
   - `floor` and `capPerDay`.
2. **Legend beaten.** When the legend falls, call `GET /api/game/v1/legend-loot/:legendId`
   about 15 s later, and again if `players` is still empty. It returns
   `{beaten, legendId, name, players[]}` with the same player shape. Print each present
   player's line. The route allows 60 calls per server and minute.
