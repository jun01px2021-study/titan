// Domain contract: farm perks (`!farmshop` on the Idle server, #1754).
//
// Perks help a player farm strange kills on the Idle server: a higher rate of
// fire, endless ammo, god mode, critical hits, speed and a teleport to the
// targets. A perk costs gems by the minute and runs down only while the
// player is on that server and not AFK. Titan+ includes all of them.
// - `GET /players/:steamId64/farm/perks` reads the time left (private);
// - `farm.perks.buy` buys minutes of one perk, or of all together;
// - `farm.perks.set` keeps which perks are on and the rate of fire;
// - the counter `farmtime:<key>` takes the seconds used off the account, and
//   gives farm time to an AFK player who stands as a target;
// - the counter `farmkill:target` counts kills of our own Steam account, which
//   stands there as a target (#1950), and `GET /farm/targets/top` is their top 10.
// Kills on that server still pay nothing (#1728), and farm time can not be
// traded or cashed out. After changing this file run `bun run game:gen-sp`
// and `bun run game:gen-docs`.
import { z } from "zod";

import { defineCounterPrefix, defineEvent } from "../registry";

/** Perk ids; the place in the list is the perk's bit in `mask`. */
export const FARM_PERKS = [
	"fire_rate",
	"ammo",
	"god",
	"crit",
	"speed",
	"teleport",
] as const;
export type FarmPerk = (typeof FARM_PERKS)[number];

/** What time can be bought for: all perks at once, or one of them. */
export const FARM_POOLS = ["all", ...FARM_PERKS] as const;
export type FarmPool = (typeof FARM_POOLS)[number];

/** Every perk on. */
export const FARM_ALL_PERKS = 2 ** FARM_PERKS.length - 1;

export const FARM_PERK_RULES = {
	/** Farm time a target can earn in one UTC day, in seconds. */
	earnPerDay: 3600,
	/** Farm time for one full `targetSeconds`. */
	earnSeconds: 60,
	/** Gems for a minute of one perk (1 scrap). */
	gemsPerMinute: 100,
	/** Gems for a minute of all perks: twice the price of one. */
	gemsPerMinuteAll: 200,
	/** Most minutes in one purchase. */
	maxMinutes: 600,
	rateMax: 10,
	rateMin: 2,
	/** Time on the target spot that earns `earnSeconds`. */
	targetSeconds: 600,
} as const;

/** Farm perks as the plugin shows them (flat: ripext reads it by key). */
export const FarmPerkState = z.object({
	/** Seconds of farm time earned as a target today (UTC). */
	earnedToday: z.number().int(),
	gems: z.number().int(),
	/** Bit mask of the perks that are switched on, in `FARM_PERKS` order. */
	mask: z.number().int(),
	/** Active Titan+: every perk is free and has no end. */
	plus: z.boolean(),
	/** Seconds left, `all` first, then each perk in order. */
	pools: z.array(z.object({ id: z.string(), seconds: z.number().int() })),
	/** Rate of fire and reload, times the normal speed. */
	rate: z.number().int(),
	/** Kills of our own target, all time. */
	targetKills: z.number().int(),
	/** Seconds as a target since the last reward. */
	targetSeconds: z.number().int(),
});
export type FarmPerkState = z.infer<typeof FarmPerkState>;

/** Players in the top 10 of kills of our own target. */
export const FARM_TARGET_TOP_SIZE = 10;

/** `GET /farm/targets/top`: most kills of our own target, all time. */
export const FarmTargetTopResponse = z.object({
	items: z.array(z.object({ kills: z.number().int(), name: z.string() })),
});
export type FarmTargetTopResponse = z.infer<typeof FarmTargetTopResponse>;

const PLAYER_LIMITS = { perPlayerPerMinute: 30, perServerPerMinute: 600 };

export const FarmPerksBuyPayload = z.object({
	minutes: z.number().int().min(1).max(FARM_PERK_RULES.maxMinutes),
	perk: z.enum(FARM_POOLS),
});
export const FarmPerksBuyResult = z.object({
	costGems: z.number().int(),
	state: FarmPerkState,
});
export type FarmPerksBuyResult = z.infer<typeof FarmPerksBuyResult>;

export const farmPerksBuy = defineEvent({
	class: "value",
	description:
		"Buy minutes of a farm perk with gems (100 a minute, 200 for all perks together; ledger reason farm.perks) and switch it on. Only from an idle server: NOT_IDLE_SERVER. PLUS_INCLUDED while Titan+ is active, INSUFFICIENT_FUNDS without the gems.",
	domain: "farm",
	emitters: ["achievement_strange"],
	immediate: true,
	limits: PLAYER_LIMITS,
	payload: FarmPerksBuyPayload,
	result: FarmPerksBuyResult,
	type: "farm.perks.buy",
});

export const FarmPerksSetPayload = z.object({
	mask: z.number().int().min(0).max(FARM_ALL_PERKS),
	rate: z
		.number()
		.int()
		.min(FARM_PERK_RULES.rateMin)
		.max(FARM_PERK_RULES.rateMax),
});
export const FarmPerksSetResult = z.object({});

export const farmPerksSet = defineEvent({
	class: "settings",
	description:
		"Keep which farm perks the player has switched on (bit mask) and the rate of fire. The newest choice wins; an older one that arrives late changes nothing.",
	domain: "farm",
	emitters: ["achievement_strange"],
	limits: PLAYER_LIMITS,
	payload: FarmPerksSetPayload,
	result: FarmPerksSetResult,
	type: "farm.perks.set",
});

export const farmkillCounterPrefix = defineCounterPrefix({
	cap: { burst: 60, perDay: 400_000, perMinute: 600 },
	description:
		"Kills of our own Steam account, which stands as a target on an idle server, `farmkill:target`: added to the player's total for `!farmshop` and its top 10. Pays nothing. Ignored on every other server.",
	domain: "farm",
	examples: ["farmkill:target"],
	prefix: "farmkill",
});

export const farmtimeCounterPrefix = defineCounterPrefix({
	cap: { burst: 30, perDay: 86_400, perMinute: 60 },
	description:
		"Seconds of farm perks used on an idle server: `farmtime:all` or `farmtime:<perk>` comes off the time left (never below 0; nothing with active Titan+). `farmtime:target` is time an AFK player stood on the target spot: every 10 minutes give 1 minute of all perks, at most 60 a UTC day (notice `farm.perkTime`). Ignored on every other server.",
	domain: "farm",
	examples: ["farmtime:all", "farmtime:fire_rate", "farmtime:target"],
	prefix: "farmtime",
});

/** Notice sent when a target earned farm time: `{ seconds, state }`. */
export const FARM_PERK_TIME_NOTICE = "farm.perkTime";
