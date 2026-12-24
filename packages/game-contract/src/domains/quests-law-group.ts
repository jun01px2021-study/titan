// Group contracts (titantf/titan#196): daily contracts that everyone on a
// server, a team or a party fills together. Part of the quests-law domain
// (./quests-law.ts); players see them as "Group contracts".
//
// - counter `groupquest:<questId>` (scope team: `groupquest:<questId>:<red|blue>`):
//   the player's points. The API decides which server and party they belong to;
// - server section `groupQuests`: the contracts and how far this server and its
//   two teams are today;
// - snapshot section `groupQuests` (private): the player's own part, what they
//   get, and how far their party is.
//
// After changing this file run `bun run game:gen-sp` and `bun run game:gen-docs`.
import { z } from "zod";

import { ObjectIdString, UnixSeconds } from "../common";
import { LawFilterSchema } from "../law";
import {
	defineCounterPrefix,
	defineSection,
	defineServerSection,
} from "../registry";

/** Who fills a group contract together. */
export const GROUP_SCOPES = ["server", "team", "party"] as const;
export type GroupScope = (typeof GROUP_SCOPES)[number];

export const GROUP_TEAMS = ["red", "blue"] as const;
export type GroupTeam = (typeof GROUP_TEAMS)[number];

const DAY_MS = 86_400_000;

export const GROUP_QUESTS = {
	/** Group contracts open at once, all scopes together. */
	maxActive: 12,
	/**
	 * Share of the goal a player must add to be paid, so nobody is paid for only
	 * being there. Fewer players share a party, so its share is larger.
	 */
	minShare: { party: 0.1, server: 0.02, team: 0.03 },
} as const;

/** Points a player must add to a group contract to be paid (at least 1). */
export const groupMinPart = (scope: GroupScope, goal: number): number =>
	Math.max(1, Math.ceil(goal * GROUP_QUESTS.minShare[scope]));

/** The UTC day server and team contracts count for (days since 1970). */
export const groupDay = (at: Date): number => Math.floor(at.getTime() / DAY_MS);

/** When the server and team contracts of a day start again from zero. */
export const groupDayEnd = (day: number): Date => new Date((day + 1) * DAY_MS);

export const groupQuestCounterPrefix = defineCounterPrefix({
	description:
		"Group contract points (`groupquest:<questId>`, scope team `groupquest:<questId>:<red|blue>`), the ids from the server section `groupQuests`. They add to the shared counter of the calling server, of its team, or of the player's party, and to the player's own part. Clamped by the module class like `quest:`. The API completes the contract once and pays every member who added the minimum part (notice `groupquests.completed`). Points for a contract that is full, closed, or of a player without a party are ignored.",
	domain: "quests-law",
	examples: [
		"groupquest:6717a1b2c3d4e5f601234567",
		"groupquest:6717a1b2c3d4e5f601234567:red",
	],
	ownedId: true,
	prefix: "groupquest",
});

const Points = z.number().int().min(0);

export const GroupQuestSchema = z.object({
	/** Law module code. */
	code: z.string(),
	description: z.string(),
	filter: LawFilterSchema,
	goal: z.number().int().min(1),
	hard: z.boolean(),
	id: ObjectIdString,
	/** Points a player must add to be paid. */
	minPart: z.number().int().min(1),
	/** This server's points today (scope server), else 0. */
	progress: Points,
	/** BLU's and RED's points today (scope team), else 0. */
	progressBlue: Points,
	progressRed: Points,
	scope: z.enum(GROUP_SCOPES),
});
export type GroupQuest = z.infer<typeof GroupQuestSchema>;

export const GroupQuestsServerSectionSchema = z.object({
	/** UTC day the points are of (days since 1970). */
	day: Points,
	items: z.array(GroupQuestSchema).max(GROUP_QUESTS.maxActive),
});
export type GroupQuestsServerSection = z.infer<
	typeof GroupQuestsServerSectionSchema
>;

export const groupQuestsServerSection = defineServerSection({
	description:
		"Group contracts (at most 12) with their normalised law filter, goal, minimum part, and how far this server (scope server) and its two teams (scope team) are today. Server and team contracts start again at 00:00 UTC.",
	domain: "quests-law",
	name: "groupQuests",
	schema: GroupQuestsServerSectionSchema,
});

export const GroupQuestPartSchema = z.object({
	id: ObjectIdString,
	/** The player's own points: on this server today, or in the party's run. */
	mine: Points,
	/** The same for each team (scope team), else 0. */
	mineBlue: Points,
	mineRed: Points,
	/** The player was paid for this contract today. */
	paid: z.boolean(),
	/** The party's points (scope party), else 0. */
	party: Points,
	reward: z.object({ battlepassXp: Points, gems: Points, xp: Points }),
});

export const GroupQuestsSectionSchema = z.object({
	/** UTC day the points are of (days since 1970). */
	day: Points,
	items: z.array(GroupQuestPartSchema).max(GROUP_QUESTS.maxActive),
	/** When the player's party ends; 0: in no party. */
	partyEndsAt: UnixSeconds,
});
export type GroupQuestsSection = z.infer<typeof GroupQuestsSectionSchema>;

export const groupQuestsSection = defineSection({
	description:
		"The player's own part of the group contracts of the calling server, its teams and their party, what each pays them, and how far their party is.",
	domain: "quests-law",
	name: "groupQuests",
	schema: GroupQuestsSectionSchema,
	visibility: "private",
});
