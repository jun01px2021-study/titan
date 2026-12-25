// What the Daily Games routes accept and answer (types.ts holds the same
// shapes for code that does not need zod). The bodies are strict: a choice
// and nothing else.
import { z } from "zod";

import { LOCKER_COUNT, LOCKER_KINDS } from "./locker-match";
import { CRATE_COUNT, HAULS } from "./supply-drop";
import { GAME_IDS } from "./types";

const index = (count: number) =>
	z
		.number()
		.int()
		.min(0)
		.max(count - 1);

/** `POST /api/arcade/daily/plays` */
export const dailyGamesStartSchema = z.strictObject({ game: z.enum(GAME_IDS) });

/** The turn the player saw (types.ts, `GameMoveBody`). */
const turn = z.number().int().min(0).max(100);

/** `POST /api/arcade/daily/plays/:id/moves` */
export const dailyGamesMoveSchema = z.union([
	z.strictObject({ crate: index(CRATE_COUNT), turn }),
	z.strictObject({ guess: z.enum(["higher", "lower"]), turn }),
	z.strictObject({ locker: index(LOCKER_COUNT), turn }),
]);

const rewardSchema = z.discriminatedUnion("kind", [
	z.object({ amount: z.number(), kind: z.literal("gems") }),
	z.object({ amount: z.number(), kind: z.literal("xp") }),
	z.object({
		item: z.object({
			copyId: z
				.string()
				.optional()
				.describe("The player's own copy, once it is paid"),
			id: z.string(),
			image: z.string(),
			name: z.string(),
			quality: z.string(),
			type: z.string(),
		}),
		kind: z.literal("item"),
	}),
]);

const resultSchema = z.object({
	outcome: z.number(),
	rewards: z.array(rewardSchema),
});

const playBase = {
	done: z.boolean(),
	id: z.string(),
	result: resultSchema.nullable(),
	turn: z.number(),
};

export const dailyGamesPlaySchema = z.discriminatedUnion("game", [
	z.object({
		...playBase,
		board: z.object({
			crates: z.array(z.enum(HAULS).nullable()),
			picked: z.number().nullable(),
		}),
		game: z.literal("supply-drop"),
	}),
	z.object({
		...playBase,
		board: z.object({
			checkpoints: z.number(),
			position: z.number(),
			signs: z.array(z.number()),
			stopped: z.boolean(),
		}),
		game: z.literal("payload-push"),
	}),
	z.object({
		...playBase,
		board: z.object({
			lockers: z.array(z.enum(LOCKER_KINDS).nullable()),
			matched: z.array(z.boolean()),
			miss: z.tuple([z.number(), z.number()]).nullable(),
			open: z.number().nullable(),
			pairs: z.number(),
			triesLeft: z.number(),
		}),
		game: z.literal("locker-match"),
	}),
]);

export const dailyGamesStateSchema = z.object({
	balances: z.object({ gems: z.number(), xp: z.number() }),
	claimedToday: z.boolean(),
	coins: z.number(),
	daysInRow: z.number(),
	games: z.array(
		z.object({
			id: z.enum(GAME_IDS),
			playedToday: resultSchema.nullable(),
		})
	),
	maxCoins: z.number(),
	missedDays: z.number(),
	nextResetAt: z.string(),
	openPlay: dailyGamesPlaySchema.nullable(),
	week: z.object({
		bonus: z.array(rewardSchema),
		bonusCosmeticOneIn: z.number(),
		completed: z.number(),
		size: z.number(),
		stamps: z.array(z.string()),
	}),
});

/** `GET /api/arcade/daily` */
export const dailyGamesResponseSchema = z.object({
	state: dailyGamesStateSchema.nullable(),
	weeklyBonus: z.array(rewardSchema),
});

/** `POST /api/arcade/daily/claim` */
export const dailyGamesClaimSchema = z.object({
	state: dailyGamesStateSchema,
	weeklyBonus: z.array(rewardSchema).nullable(),
});

/** Both play routes: the play and the player's new state. */
export const dailyGamesPlayResponseSchema = z.object({
	play: dailyGamesPlaySchema,
	state: dailyGamesStateSchema,
});
