/**
 * Per-play rewards of the arcade games (titantf/titan#989): small career XP
 * for normal play, which also counts as season XP, plus a little battle-pass
 * XP, all through the game reward kernel. The server decides every amount
 * from the play it just validated; the client never sends one. Each game has
 * its own daily XP cap (UTC day) and the battle-pass XP has one cap shared by
 * every game. Gambling games (coinflips, jackpot, lottery, safe) pay none.
 *
 * Reference points: a server kill is 30 XP and a won round 500 XP, a quest
 * 250 XP and 5 or 10 battle-pass XP, a Farm harvest 50 to 780 XP. A full day
 * of arcade play (all seven caps) is worth about seven won rounds.
 */
import { z } from "zod";

export const ARCADE_PLAY_GAMES = [
	"farm",
	"fortune",
	"climb",
	"chests",
	"mine",
	"fishing",
	"sleigh",
] as const;
export type ArcadePlayGame = (typeof ARCADE_PLAY_GAMES)[number];

/** XP per action (before boosts) and the daily XP cap of each game. */
export const ARCADE_PLAY_RULES = {
	chests: {
		actions: { open: 10 },
		dailyXp: 500,
		label: "Chests",
	},
	climb: {
		/** XP per floor of a finished, replay-checked run, up to `maxRun`. */
		actions: { floor: 5 },
		dailyXp: 500,
		label: "The Climb",
		maxRun: 150,
	},
	farm: {
		/** `wave`: XP per wave held in a finished, replayed Farm defence run. */
		actions: {
			checkIn: 25,
			friendWater: 10,
			harvest: 25,
			plant: 10,
			water: 5,
			wave: 5,
		},
		dailyXp: 500,
		label: "Titan Farm",
	},
	fishing: {
		/** `first`: the first landed of its kind. `sell`: XP per catch sold. */
		actions: { first: 25, sell: 5 },
		dailyXp: 500,
		label: "The Old Pond",
	},
	fortune: {
		actions: {
			attack: 15,
			build: 15,
			checkIn: 25,
			raid: 15,
			repair: 10,
			spin: 5,
		},
		dailyXp: 500,
		label: "Fort Fortune",
	},
	mine: {
		/** `smelt`: XP per gold bar. */
		actions: { smelt: 5 },
		dailyXp: 500,
		label: "Australium Mine",
	},
	sleigh: {
		/** XP per delivery of a replayed run, up to `maxRun`. December only. */
		actions: { delivery: 3 },
		dailyXp: 500,
		label: "Smissmas Sleigh Run",
		maxRun: 150,
	},
} as const;

/** The actions of one game; of every game when G is the union (each game on
 * its own, so the union is not narrowed to the actions all games share). */
export type ArcadePlayAction<G extends ArcadePlayGame = ArcadePlayGame> =
	G extends ArcadePlayGame
		? keyof (typeof ARCADE_PLAY_RULES)[G]["actions"] & string
		: never;

/** Battle-pass XP per rewarded play, and the daily cap over every game. */
export const ARCADE_PLAY_BATTLEPASS = { dailyMax: 10, perPlay: 1 } as const;

/** What one play paid, shown in the game right after it. */
export const arcadePlayRewardSchema = z.object({
	action: z.string(),
	/** Battle-pass XP added (0 at the daily cap or without a campaign). */
	battlepassXp: z.number().int().min(0),
	/** True when the daily cap cut this play's XP. */
	capped: z.boolean(),
	/** Gems of the "Play the Arcade" daily task, paid by the first play of its 24 hours. */
	dailyGems: z.number().int().min(0),
	game: z.enum(ARCADE_PLAY_GAMES),
	/** Career levels reached by this play. */
	levelUps: z.array(z.number().int()),
	/** Career XP added (after boosts and the rebirth boost). */
	xp: z.number().int().min(0),
	/** This game's daily XP cap. */
	xpCap: z.number().int().min(0),
	/** Base XP this game paid today, this play included. */
	xpToday: z.number().int().min(0),
});
export type ArcadePlayReward = z.infer<typeof arcadePlayRewardSchema>;

/** The optional field every rewarded arcade answer carries. */
export const arcadePlayField = arcadePlayRewardSchema.nullable().optional();
