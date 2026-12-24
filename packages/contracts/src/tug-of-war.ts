/**
 * Black vs White (#380), a tug of war scored by XP: `/black-vs-white` and
 * `/api/tug-of-war/*`. The numbers live in ./tug-of-war-rules (zod free, for
 * client bundles).
 */
import { z } from "zod";

import { staffReasonSchema } from "./admin";
import { isoDateTimeSchema } from "./dates";
import { TUG_LIMITS, TUG_SIDES } from "./tug-of-war-rules";

const objectIdString = z.string().regex(/^[a-f0-9]{24}$/i, "Invalid id");
const count = z.number().int().min(0);

export const tugSideSchema = z.enum(TUG_SIDES);

const tugTeamSchema = z.object({
	/** Players who earned enough XP to count. */
	active: count,
	/** Everyone who picked the side. */
	players: count,
	/** XP per active player: what the rope follows. */
	score: count,
	/** XP of the active players. */
	xp: count,
});
export type TugTeam = z.infer<typeof tugTeamSchema>;

export const tugEventSchema = z.object({
	/** XP earned until then is in the score. */
	countedTo: z.string(),
	endedAt: z.string().nullable(),
	endsAt: z.string(),
	id: z.string(),
	name: z.string(),
	/** "counting": the time is up and the last XP is being added. */
	phase: z.enum(["live", "counting", "ended"]),
	/** -1 is Black's end of the rope, 1 is White's. */
	position: z.number().min(-1).max(1),
	pullXp: z.number(),
	/** The limited-time campaign contract of the winning side. */
	reward: z
		.object({
			contracts: z.array(z.string()),
			days: z.number(),
			/** Null until it starts. */
			expiresAt: z.string().nullable(),
			name: z.string(),
		})
		.nullable(),
	startsAt: z.string(),
	teams: z.object({ black: tugTeamSchema, white: tugTeamSchema }),
	/** Null until it ended, and when nobody played. */
	winner: z.enum(["black", "white", "draw"]).nullable(),
});
export type TugEventView = z.infer<typeof tugEventSchema>;

/** GET /api/tug-of-war */
export const tugStateSchema = z.object({
	/** The event on now, or the last one while its reward runs. */
	event: tugEventSchema.nullable(),
	/** Earlier events, the newest first. */
	past: z.array(tugEventSchema),
	/** The signed-in player in `event`; null signed out or without an event. */
	viewer: z
		.object({
			active: z.boolean(),
			/** Got the reward contract. */
			rewarded: z.boolean(),
			side: tugSideSchema.nullable(),
			xp: count,
		})
		.nullable(),
});
export type TugState = z.infer<typeof tugStateSchema>;

/** POST /api/tug-of-war/side: once per event, it cannot be changed. */
export const tugPickSchema = z.object({
	eventId: objectIdString,
	side: tugSideSchema,
});
export type TugPickInput = z.input<typeof tugPickSchema>;

/** POST /api/tug-of-war/admin/start: the event starts at once. */
export const tugStartSchema = z.object({
	endsAt: isoDateTimeSchema,
	name: z.string().trim().min(TUG_LIMITS.name.min).max(TUG_LIMITS.name.max),
	pullXp: z
		.number()
		.int()
		.min(TUG_LIMITS.pullXp.min)
		.max(TUG_LIMITS.pullXp.max),
	rewardDays: z
		.number()
		.int()
		.min(TUG_LIMITS.rewardDays.min)
		.max(TUG_LIMITS.rewardDays.max),
	/** A campaign contract nobody has yet. */
	rewardSetId: objectIdString,
});
export type TugStartInput = z.input<typeof tugStartSchema>;
export type TugStart = z.output<typeof tugStartSchema>;

/** POST /api/tug-of-war/admin/end and /admin/cancel */
export const tugStopSchema = staffReasonSchema.extend({
	eventId: objectIdString,
});
export type TugStopInput = z.input<typeof tugStopSchema>;

export const tugAdminEventSchema = tugEventSchema.extend({
	/** Players of the winning side who have the contract. */
	rewarded: count,
	/** Why the winners wait for their contract, or null. */
	rewardProblem: z.string().nullable(),
	status: z.enum(["live", "ended", "cancelled"]),
	/** Players who should get the contract; 0 until the event ended. */
	winners: count,
});
export type TugAdminEvent = z.infer<typeof tugAdminEventSchema>;

/** GET /api/tug-of-war/admin, and the answer of every staff action. */
export const tugAdminSchema = z.object({
	events: z.array(tugAdminEventSchema),
	/** Campaign contracts that can be the reward. */
	packs: z.array(
		z.object({
			contracts: count,
			/** Players could start it with an event code; that code stops working. */
			hasCode: z.boolean(),
			id: z.string(),
			name: z.string(),
		})
	),
});
export type TugAdmin = z.infer<typeof tugAdminSchema>;
