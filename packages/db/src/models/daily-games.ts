// Daily Games (`/arcade/daily`, #1812): each player's pocket of daily coins
// and week card, and one document per play. Rules live in
// @hype/contracts/daily-games; writes go through services/daily-games.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

/** Coins, stamps and today's games of one player. */
const dailyGamesAccountSchema = new Schema(
	{
		/** Daily coins in the pocket (at most 3). */
		coins: { default: 0, type: Number },
		/** Claimed days in a row, for show. */
		daysInRow: { default: 0, type: Number },
		/** UTC day of the last claim, `YYYY-MM-DD`. */
		lastClaimDay: { default: null, type: String },
		/** UTC day `playedGames` belongs to, `YYYY-MM-DD`. */
		playedDay: { default: null, type: String },
		/** Games started on `playedDay`: each game once a day. */
		playedGames: { default: () => [], type: [String] },
		/** UTC days on the current week card, oldest first (at most 7). */
		stamps: { default: () => [], type: [String] },
		steamId: { required: true, type: String },
		userId: { required: true, type: Schema.Types.ObjectId },
		/** Version: every write matches and bumps it. */
		v: { default: 0, type: Number },
		/** Week cards finished. */
		weeksCompleted: { default: 0, type: Number },
	},
	{ collection: "daily_games_accounts", timestamps: true, versionKey: false }
);
dailyGamesAccountSchema.index({ userId: 1 }, { unique: true });

export const DailyGamesAccountModel = defineModel(
	"DailyGamesAccount",
	dailyGamesAccountSchema
);
export type DailyGamesAccount = InferSchemaType<typeof dailyGamesAccountSchema>;

/** One choice: only the field of the play's own game is set. */
const moveSchema = new Schema(
	{
		crate: { type: Number },
		guess: { type: String },
		locker: { type: Number },
	},
	{ _id: false }
);

/** The item as it was when it was paid. */
const rewardItemSchema = new Schema(
	{
		/** The inventory row it became. */
		copyId: { type: String },
		id: { required: true, type: String },
		image: { default: "", type: String },
		name: { required: true, type: String },
		quality: { default: "", type: String },
		type: { default: "", type: String },
	},
	{ _id: false, id: false }
);

const rewardSchema = new Schema(
	{
		/** Gems or XP. */
		amount: { type: Number },
		item: { type: rewardItemSchema },
		/** `gems`, `xp` or `item`. */
		kind: { required: true, type: String },
	},
	{ _id: false }
);

/** One play: one daily coin, one game, paid once with its last choice. */
const dailyGamePlaySchema = new Schema(
	{
		/** UTC day the coin was spent, `YYYY-MM-DD`. */
		day: { required: true, type: String },
		finishedAt: { default: null, type: Date },
		/** `supply-drop`, `payload-push` or `locker-match`. */
		game: { required: true, type: String },
		moves: { default: () => [], type: [moveSchema] },
		/** False once the last choice is in and the play is paid. */
		open: { default: true, type: Boolean },
		/** The result on the game's own scale, set when it is over. */
		outcome: { default: null, type: Number },
		/** What was paid out. */
		rewards: { default: () => [], type: [rewardSchema] },
		/**
		 * 32 random bytes the board and the rewards are dealt from. Never sent to
		 * anyone: a query gets it only when it asks for "+seed".
		 */
		seed: { required: true, select: false, type: String },
		startedAt: { default: Date.now, immutable: true, type: Date },
		steamId: { required: true, type: String },
		userId: { required: true, type: Schema.Types.ObjectId },
	},
	{ collection: "daily_game_plays", versionKey: false }
);
// Each game once a day; also serves "my plays of today".
dailyGamePlaySchema.index({ userId: 1, day: 1, game: 1 }, { unique: true });
// One open play per player.
dailyGamePlaySchema.index(
	{ userId: 1 },
	{
		name: "open_play_unique",
		partialFilterExpression: { open: true },
		unique: true,
	}
);

export const DailyGamePlayModel = defineModel(
	"DailyGamePlay",
	dailyGamePlaySchema
);
export type DailyGamePlay = InferSchemaType<typeof dailyGamePlaySchema>;
