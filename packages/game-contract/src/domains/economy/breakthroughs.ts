// Economy domain: breakthroughs (#150), XP for a streak in one life or one
// session on a server. This table is the one place for the goals, the XP and
// the daily limits: the API pays from it and the game reads it from the
// `boosts` server section. Re-exported by domains/economy.ts.
import { z } from "zod";
import { defineEvent } from "../../registry";

export const BREAKTHROUGH_IDS = [
	"lastSurvivor",
	"galacticDestroyer",
	"mastermind",
	"masterOfPrecision",
	"phantomSiege",
] as const;
export type BreakthroughId = (typeof BREAKTHROUGH_IDS)[number];

export const BreakthroughSchema = z.object({
	/** What the streak needs: active seconds, kills, assists, damage, or wins in a row. */
	goal: z.number().int().min(1),
	id: z.enum(BREAKTHROUGH_IDS),
	/** The same in Mann vs. Machine, where robots count and come in crowds. */
	mvmGoal: z.number().int().min(1),
	name: z.string(),
	/** Times a player is paid for it in one UTC day, over all servers. */
	perDay: z.number().int().min(1),
	/** XP it pays, without boosts (a rebirth still raises it). */
	xp: z.number().int().min(1),
});
export type Breakthrough = z.infer<typeof BreakthroughSchema>;

/**
 * The breakthroughs. `lastSurvivor` counts active seconds of one session,
 * `phantomSiege` rounds or waves won in a row, the others one life.
 * Mirrored as the defaults of titan-economy/pure.sp; the docs table on
 * getting-started/levels follows these numbers.
 */
export const BREAKTHROUGHS: readonly Breakthrough[] = [
	{
		goal: 1800,
		id: "lastSurvivor",
		mvmGoal: 1800,
		name: "Last Survivor",
		perDay: 2,
		xp: 3000,
	},
	{
		goal: 10,
		id: "galacticDestroyer",
		mvmGoal: 100,
		name: "Galactic Destroyer",
		perDay: 3,
		xp: 2000,
	},
	{
		goal: 5,
		id: "mastermind",
		mvmGoal: 50,
		name: "Mastermind",
		perDay: 3,
		xp: 1500,
	},
	{
		goal: 3000,
		id: "masterOfPrecision",
		mvmGoal: 30_000,
		name: "Master of Precision",
		perDay: 3,
		xp: 1500,
	},
	{
		goal: 3,
		id: "phantomSiege",
		mvmGoal: 3,
		name: "Phantom Siege",
		perDay: 3,
		xp: 2000,
	},
];

/** Notice of a paid breakthrough, shown in chat and on the HUD. Payload `BreakthroughNotice`. */
export const ECONOMY_BREAKTHROUGH_NOTICE = "economy.breakthrough";

export const BreakthroughNotice = z.object({
	id: z.enum(BREAKTHROUGH_IDS),
	name: z.string(),
	/** XP added to the score. */
	xp: z.number().int().min(0),
});
export type BreakthroughNotice = z.infer<typeof BreakthroughNotice>;

export const BreakthroughPayload = z.object({ id: z.enum(BREAKTHROUGH_IDS) });
export type BreakthroughPayload = z.infer<typeof BreakthroughPayload>;

export const BreakthroughResult = z.object({
	id: z.enum(BREAKTHROUGH_IDS),
	/** XP added to the score. */
	xp: z.number().int().min(0),
});
export type BreakthroughResult = z.infer<typeof BreakthroughResult>;

export const economyBreakthrough = defineEvent({
	class: "value",
	description:
		"A real, active player reached a breakthrough: a streak in one life (kills, assists, damage), in one session (active time on the server), or rounds or waves won in a row. The plugin counts, the server sets the XP from `boosts.breakthroughs` and pays it without boosts. Rejected `BREAKTHROUGH_CAP` over the daily limit (UTC), `SESSION_TOO_SHORT` or `BREAKTHROUGH_DONE` for `lastSurvivor` before its time or a second time in one session, `NO_REWARDS_HERE` on `dev` servers, `IDLE_SERVER` on idle servers. Applied: the result and the `economy.breakthrough` notice.",
	domain: "economy",
	emitters: ["titan-economy"],
	limits: { perPlayerPerMinute: 10 },
	payload: BreakthroughPayload,
	result: BreakthroughResult,
	type: "economy.breakthrough",
});
