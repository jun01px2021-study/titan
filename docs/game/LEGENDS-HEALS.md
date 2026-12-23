# Legends heals (#1002)

How a legend of [Defeat the 7 Legends](LEGENDS.md) heals during the community fight, and the
heals the community stops (the "Heals" part of LEGENDS.md, kept apart for its length).

After Renown's community boss; numbers per legend in `@hype/contracts/legends-heal`, all shares
of the legend's bar so a roster change of max health keeps the balance. A heal never lifts the
bar above full and a beaten legend never heals. Each heal is a negative `legends_deltas` row
(kind `heal`, code = its source, so the ledger has it) and a `legends_heals` row with a unique
key, in one transaction:

- Regen: 0.2% of the bar an hour (I and II), 0.22% (III), 0.24% (IV), 0.26% (V), 0.28% (VI),
  0.3% (VII), with a named source (Repair crew, Field medics, Scrap furnace, Nanite swarm,
  Overclocked core, Backup generator, Supply drop). It runs only while the legend is the
  rotation's target (about 3 h 26 min a day while all seven stand, longer once some are
  defeated, so about 0.7% to 1% a day at full speed with seven), times
  1 in armour, 0.75 in the weak point phase and 0.5 in the last stand. The `legends-fold`
  job (every 10 min) counts it from the boss's `regenAt` clock and lands it at most once an
  hour (and at the end of the turn): one heal line per legend and hour at most.
- Missed order (`healOnMiss`): 1% of the bar, as before, now a heal line too.
- Sabotage: on 30% of the days (a fixed draw per legend and day) the second order of the day
  is a sabotage order, announced when the day's orders open. If it is missed, regen runs
  twice as fast (heal source `sabotage`) until a later order is filled.
- Healer escort: once per legend, when it reaches the weak point phase (I to IV) or the last
  stand (V to VII), a Medic escort (its own name per legend) joins with 1% of the bar as its
  health. It heals 0.25% of the bar an hour of the legend's turn. While it lives, 25% of the
  damage folded hits the escort first; the fold that kills it adds 1% of the bar as bonus
  damage. In game (`titan-legends/escort.sp`): the game read gives each legend `escort`
  (`{name, hp, maxHp}`, null once it is dead). On a robot server, while the legend's robot is
  up and the escort's hp is above 0, one normal robot of its side (a Medic first; no giant,
  buster, bomb carrier or engineer) becomes a Medic robot by the escort's name with 1,500
  health. It follows the legend and holds its medigun on it, healing the robot 0.5% of its
  health a second (TF2's own heals stay blocked on legends). Chat: a line when it joins and
  "Legends | <name> is down!" when its robot is killed or its hp reaches 0. It goes when its
  hp reaches 0 or the legend falls, one escort robot per legend life. Normal servers get the
  chat lines only. The SourceMod log has `escort spawned <legend> (<name>)` and
  `escort killed <legend> (<name>): <why>` (`escort joined` on normal servers).
- Counterattack: after an order day with less than 2% of the bar in community damage (from
  the ledger; only days the legend was awake from the start), it heals 1.5%, once per day.
- Second wind: once per legend, when the bar left drops below 10% it heals back to 20%,
  unless that day's robot order was already filled (then it is spent with no heal).
- Every heal is a line in the Discord events feed and the site feed
  ("Legend I · Jun healed 2,000 HP: missed order (Get 5,000 assists)"), the last 20 per legend
  are in the public read (`fight.heals`, newest first, with `fight.escort` and
  `fight.sabotage`), and the game read has `heals` (the last 30 minutes, oldest first, at
  most 20: `id`, `legend`, `amount`, `at`, `text`), printed once in chat by
  `titan-legends/heal.sp`.
- Healing prevented (`apps/server/src/services/legends/heal-prevented.ts`): a heal the
  community stops before it lands is a ledger row of kind `healPrevented` (a positive amount,
  no player, code = what stopped it), written in the transaction that stopped it under a unique
  key (`$setOnInsert`, so a rerun never counts it twice). It never moves the bar and is never
  damage. A filled order counts its `healOnMiss` (1%, code = the order's code); a second wind
  stopped by its robot order counts the heal it would have done (back to 20%, `second_wind`);
  a counterattack held off by a busy day (a full awake day at or over the 2% line) counts its
  1.5% (`counterattack`); a killed healer escort counts its heal over the rest of the turn it
  fell in, or one whole turn when it fell outside its legend's turn (`escort_kill`; the turns
  after that are not counted). The legend's total is `totals.healPrevented` of
  `GET /api/legends/stats/:slot`, shown as "Healing prevented N HP" over the fight's news.
- Balance: on a day where the community does nothing, a legend heals at most about 1% (regen)
  plus 3% (three missed orders) plus 1.5% (counterattack), and the counterattack never fires
  on a day with 2% or more of damage. Three filled orders alone take 6% a day, so a community
  that fills its orders out-damages every heal but a live escort, and each legend can still be
  beaten by the end of February 2027. The numbers live in one table to retune.
