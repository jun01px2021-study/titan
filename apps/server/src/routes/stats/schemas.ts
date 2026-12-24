// Request and response schemas of the leaderboard routes (../stats.ts). The
// response schemas document the wire shapes of @hype/contracts/stats and
// @hype/contracts/stats-regions for OpenAPI; the handlers are typed against
// those contract types.
import { headLookSchema } from "@hype/contracts/bounty-head";
import { flairLoadoutSchema } from "@hype/contracts/flair";
import {
	PLAYER_REGIONS,
	type PlayerRegion,
} from "@hype/contracts/player-regions";
import { MISSION_TIERS } from "@hype/contracts/staff-map-pools";
import { z } from "zod";

import { isKnownCountryCode } from "../../services/stats/countries";
import { ACTIVITY_KEYS } from "../../services/stats/formulas";

const REGION_IDS = PLAYER_REGIONS.map((region) => region.id) as [
	PlayerRegion,
	...PlayerRegion[],
];

/* --------------------------------- request -------------------------------- */

const scopeFields = {
	country: z
		.string()
		.trim()
		.toUpperCase()
		.refine(isKnownCountryCode, "Unknown country code")
		.optional()
		.describe("ISO 3166-1 alpha-2 code: rank only this country's players"),
	region: z
		.enum(REGION_IDS)
		.optional()
		.describe("Player region id: rank only this region's players"),
};

const oneScope = (query: { country?: string; region?: string }) =>
	!(query.country && query.region);
const ONE_SCOPE = {
	message: "Pass region or country, not both",
	path: ["region"],
};

/** `?region=` or `?country=` (at most one; neither = the Global board). */
export const scopeQuery = z.object(scopeFields).refine(oneScope, ONE_SCOPE);

/** The overall board: `?limit=` plus the scope. */
export const overallQuery = z
	.object({
		limit: z.coerce.number().int().min(1).max(100).default(10),
		...scopeFields,
	})
	.refine(oneScope, ONE_SCOPE);

/** The Time played board's `?period=` (this week by default). */
export const PLAYTIME_PERIODS = ["week", "all"] as const;

/** `?period=week|all` of the Time played board. */
export const playtimeQuery = z.object({
	period: z
		.enum(PLAYTIME_PERIODS)
		.default("week")
		.describe("week: the last 7 UTC days including today; all: all time"),
});

const missionFile = z.string().trim().min(1).max(200);

/** `?map=` of the MvM missions. */
export const missionsQuery = z.object({
	map: missionFile
		.optional()
		.describe("Map name; without it every mission with a ranked time"),
});

/** The choices of an MvM mission's board. */
export const missionTimesQuery = z.object({
	extended: z
		.enum(["0", "1"])
		.optional()
		.describe("1: the board of runs with the extended upgrades"),
	mission: missionFile.describe("The mission's popfile name"),
	season: z.coerce
		.number()
		.int()
		.min(1)
		.max(1000)
		.optional()
		.describe("Season number; without it all time"),
	team: z.coerce
		.number()
		.int()
		.min(1)
		.max(100)
		.optional()
		.describe("Players of the run (1: solo); without it any team size"),
	x1000: z
		.enum(["0", "1"])
		.optional()
		.describe(
			"1: the x1000 board; 0: normal difficulty. Without both choices the first board with a time"
		),
});

/* -------------------------------- response -------------------------------- */

/** A guild or faction tag chip next to a player's name. */
const tagChip = z.object({
	color: z.string(),
	name: z.string(),
	tag: z.string(),
});

const playerRef = z.object({
	avatar: z.string(),
	faction: tagChip
		.nullable()
		.optional()
		.describe(
			"The player's faction tag chip; null or absent when in no faction"
		),
	flair: flairLoadoutSchema.nullable().optional(),
	guild: tagChip
		.nullable()
		.optional()
		.describe("The player's guild tag chip; null or absent when in no guild"),
	name: z.string(),
	nameColor: z.string(),
	steamId: z.string(),
});

const numbers = <K extends string>(keys: readonly K[]) =>
	Object.fromEntries(keys.map((key) => [key, z.number()])) as Record<
		K,
		z.ZodNumber
	>;

const regionRef = z.object({ id: z.enum(REGION_IDS), name: z.string() });
const countryRef = z.object({ code: z.string(), name: z.string() });
const rankOf = z.object({ rank: z.number(), total: z.number() });
const topPlayer = z.object({ player: playerRef, score: z.number() });

const scope = z
	.discriminatedUnion("kind", [
		z.object({ kind: z.literal("global"), players: z.number() }),
		z.object({
			kind: z.literal("region"),
			players: z.number(),
			region: regionRef,
		}),
		z.object({
			country: countryRef,
			kind: z.literal("country"),
			players: z.number(),
			region: regionRef.nullable(),
		}),
	])
	.describe("Who the board ranks, with the number of players in it");

/** `{ items, rows, scope }` (`rows` is the deprecated alias of `items`). */
const board = <Row extends z.ZodType>(row: Row) =>
	z.object({ items: z.array(row), rows: z.array(row), scope });

const overallRow = z.object({
	...numbers([
		"assists",
		"battlepassKillingCamp",
		"battlepassTourOfDestruction",
		"contractsCompleted",
		"credits",
		"deaths",
		"gems",
		"kdr",
		"kills",
		"level",
		"questsCompleted",
		"rank",
		"roundsWon",
		"score",
	]),
	country: z.object({ code: z.string().nullable(), name: z.string() }),
	globalRank: z
		.number()
		.nullable()
		.optional()
		.describe(
			"Region and country boards: the place on the Global board (null beyond 10,000)"
		),
	player: playerRef,
	rebirths: z
		.number()
		.int()
		.min(1)
		.optional()
		.describe(
			"Rebirths so far (absent without one); `level` counts since the last"
		),
});

const activityRow = z.object({
	...numbers(ACTIVITY_KEYS),
	player: playerRef,
	rank: z.number(),
	score: z.number(),
});

const casinoRow = z.object({
	coinflipLosses: z.number().nullable(),
	coinflipWins: z.number().nullable(),
	jackpotWins: z.number().nullable(),
	lotteriesWon: z.number().nullable(),
	player: playerRef,
	rank: z.number(),
	safesOpened: z.number().nullable(),
});

const dodgeballRow = z.object({
	player: playerRef,
	rank: z.number(),
	s1: z.object({ skillRating: z.number(), topSpeed: z.number() }),
	s2: z.object({
		seasonHigh: z.number(),
		skillRating: z.number(),
		topSpeed: z.number(),
	}),
});

const countryRow = z.object({
	...numbers([
		"assists",
		"averageScore",
		"battlepassKillingCamp",
		"contractsCompleted",
		"credits",
		"deaths",
		"gems",
		"kdr",
		"kills",
		"level",
		"players",
		"questsCompleted",
		"rank",
		"roundsWon",
		"score",
	]),
	code: z.string().nullable(),
	name: z.string(),
	region: z.enum(REGION_IDS).nullable(),
	topPlayer: topPlayer.nullable(),
});

const regionRow = z.object({
	...numbers(["averageScore", "countries", "players", "rank", "score"]),
	id: z.enum(REGION_IDS),
	name: z.string(),
	topPlayer: topPlayer.nullable(),
});

const bountyTargetRow = z.object({
	bounties: z.number().describe("Open bounties on the player"),
	lastPlacedAt: z.string().describe("ISO time of the newest open bounty"),
	look: headLookSchema
		.nullable()
		.describe(
			"The player's head as they last looked on a server; null when no server has seen them"
		),
	player: playerRef,
	rank: z.number(),
	totalCents: z
		.number()
		.describe("Credits (cents) the player's killer collects"),
});

const bountyHunterRow = z.object({
	bounties: z.number().describe("Bounties collected"),
	collectedCents: z.number(),
	heads: z.number().describe("Heads taken"),
	kills: z.number().describe("Kills that paid a bounty"),
	player: playerRef,
	rank: z.number(),
});

const bountyClaimRow = z.object({
	bounties: z.number(),
	cents: z.number(),
	claimedAt: z.string().describe("ISO time of the kill"),
	head: headLookSchema
		.nullable()
		.describe("The head the hunter took; null for a claim without one"),
	hunter: playerRef,
	target: playerRef,
});

export const bountiesResponse = z.object({
	hunters: z.array(bountyHunterRow),
	recent: z.array(bountyClaimRow),
	totals: z.object({
		...numbers([
			"claimedBounties",
			"claimedCents",
			"hunters",
			"openBounties",
			"openCents",
			"targets",
		]),
	}),
	wanted: z.array(bountyTargetRow),
});

export const overallResponse = board(overallRow);
export const casinoResponse = board(casinoRow);
export const dodgeballResponse = board(dodgeballRow);
export const activityResponse = board(activityRow).extend({
	available: z.boolean(),
});
export const countriesResponse = z.object({
	items: z.array(countryRow),
	rows: z.array(countryRow),
});
export const regionsResponse = z.object({ items: z.array(regionRow) });
export const standingResponse = z.object({
	country: countryRef.nullable(),
	ranking: z.object({
		country: rankOf.nullable(),
		overall: rankOf,
		region: rankOf.nullable(),
	}),
	region: regionRef.nullable(),
	score: z.number(),
	steamId: z.string(),
});

/** `{ items }`: the signed-in player's window of a board (up to 5 above, them, the rest below). */
export const overallAroundResponse = z.object({ items: z.array(overallRow) });

const playtimeRow = z.object({
	player: playerRef
		.nullable()
		.describe("null for a SteamID with no site profile (a legacy row)"),
	rank: z.number(),
	seconds: z.number().describe("Seconds on the game servers in the period"),
	steamId: z.string(),
});

export const playtimeResponse = z.object({
	items: z.array(playtimeRow),
	period: z.enum(PLAYTIME_PERIODS),
});
export const playtimeAroundResponse = z.object({
	items: z.array(playtimeRow),
});

const richestRow = z.object({
	creditsCents: z.number(),
	itemsCents: z.number().describe("Store value of the items owned"),
	player: playerRef,
	rank: z.number(),
	totalCents: z.number().describe("Net worth: credits plus items"),
});

export const richestResponse = z.object({
	computedAt: z.string().describe("ISO time the board was worked out"),
	items: z.array(richestRow),
});

const bestTime = (runs: string) =>
	z.number().nullable().describe(`The fastest time ${runs}; null without one`);

const missionTimeMission = z.object({
	bestSeconds: bestTime("at normal difficulty"),
	extendedBestSeconds: bestTime("with the extended upgrades"),
	extendedX1000BestSeconds: bestTime("at x1000 with the extended upgrades"),
	id: z.string().describe("The mission's popfile name, lower case"),
	map: z.string(),
	name: z.string(),
	runs: z.number().describe("Ranked runs, all groups together"),
	tier: z.enum(MISSION_TIERS),
	waves: z.number().nullable().describe("null when it is not known"),
	x1000BestSeconds: bestTime("at x1000"),
});

export const missionTimesListResponse = z.object({
	items: z.array(missionTimeMission),
	map: z.string().nullable(),
	maps: z
		.array(
			z.object({
				map: z.string(),
				missions: z.number(),
				timed: z.number().describe("Missions with a ranked time"),
			})
		)
		.describe("Every map with missions, the ones with times first"),
});

const missionPlayers = z.array(
	z.object({
		player: playerRef
			.nullable()
			.describe("null for a SteamID with no site profile"),
		steamId: z.string(),
		wavesPlayed: z
			.number()
			.optional()
			.describe("Fewer than the run's waves: they joined midway"),
	})
);

const runWaveFields = {
	seconds: z
		.number()
		.describe("Wave start to wave end, of the try that won it"),
	stars: z
		.number()
		.optional()
		.describe("Absent when the wave was saved without them"),
	wave: z.number(),
};

const missionTimeRow = z.object({
	completedAt: z.string().describe("ISO time the mission was finished"),
	creditGrade: z
		.string()
		.optional()
		.describe("Absent when the run was saved without one"),
	lostTries: z
		.number()
		.describe("Tries of a wave the team lost; they are not in the time"),
	players: missionPlayers.describe("The team at the finish"),
	rank: z.number(),
	seconds: z
		.number()
		.describe("The won waves added up: no breaks, no lost tries"),
	stars: z
		.number()
		.optional()
		.describe("Absent when the run was saved without them"),
	teamSize: z.number(),
	waves: z.number().optional().describe("Waves the mission has"),
	waveTimes: z
		.array(z.object(runWaveFields))
		.describe("The won waves of the run, in order"),
});

export const missionTimesResponse = z.object({
	extended: z
		.boolean()
		.describe("The board shown is the one of runs with the extended upgrades"),
	items: z.array(missionTimeRow),
	mission: missionTimeMission,
	missions: z
		.array(missionTimeMission)
		.describe("Every mission of the same map"),
	older: z
		.array(
			z.object({
				completedAt: z.string(),
				players: missionPlayers,
				seconds: z
					.number()
					.describe("The whole run, breaks and lost tries included"),
				teamSize: z.number(),
			})
		)
		.describe("Runs from before the ranked rules, without a rank"),
	season: z.number().nullable().describe("null for all time"),
	seasons: z.array(z.object({ name: z.string(), number: z.number() })),
	team: z.number().nullable().describe("null for any team size"),
	teams: z
		.array(z.number())
		.describe("Team sizes with ranked runs at this difficulty"),
	waves: z
		.array(
			z.object({
				...runWaveFields,
				completedAt: z.string().describe("ISO time the wave was won"),
				players: missionPlayers,
				teamSize: z.number(),
			})
		)
		.describe("The best time of each wave"),
	x1000: z.boolean().describe("The board shown is the one of x1000 runs"),
});
