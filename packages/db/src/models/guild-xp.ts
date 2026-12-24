// Work package: guilds (guild XP and the guild level, #245)
//
//   guild_xp            - the ledger: one row per thing a member did that added
//                         guild XP (a contract, a challenge, a supply drop...),
//                         written in the transaction of the game event. `key`
//                         is unique, so a repeated event adds nothing. A row
//                         is `pending` until the guild XP job adds it to
//                         Guild.xp: 24 players of one guild then never write
//                         the same guild row from their events
//   guild_level_rewards - the battle pass XP a member was paid for a guild
//                         level: one row per player and level for good, so
//                         changing guilds never pays a level twice
//
// The rows of `guild_xp` go when their guild is disbanded; what was paid stays.
import { GUILD_XP_SOURCES } from "@hype/contracts/guilds-xp-rules";
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const guildXpSchema = new Schema(
	{
		/** Guild XP added, after the daily cap. */
		amount: { min: 1, required: true, type: Number },
		/** When the job added it to the guild; unset while `pending`. */
		appliedAt: { type: Date },
		/** When it was earned. */
		at: { required: true, type: Date },
		guildId: { ref: "Guild", required: true, type: ObjectId },
		/** What it was for, "contract:<run id>": once per thing. */
		key: { required: true, type: String, unique: true },
		/** true until the job added it; then removed. */
		pending: { type: Boolean },
		source: { enum: GUILD_XP_SOURCES, required: true, type: String },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "guild_xp", timestamps: false }
);
/** A guild's rows, newest first (its history, and the delete on disband). */
guildXpSchema.index(
	Object.fromEntries([
		["guildId", 1],
		["at", -1],
	])
);
/** The job: rows not added yet, by guild. */
guildXpSchema.index(
	Object.fromEntries([
		["pending", 1],
		["guildId", 1],
	]),
	{ partialFilterExpression: { pending: true } }
);

export const GuildXpModel = defineModel("GuildXp", guildXpSchema);
export type GuildXp = InferSchemaType<typeof guildXpSchema>;

const guildLevelRewardSchema = new Schema(
	{
		guildId: { ref: "Guild", required: true, type: ObjectId },
		level: { required: true, type: Number },
		paidAt: { required: true, type: Date },
		passXp: { required: true, type: Number },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "guild_level_rewards", timestamps: false }
);
/** Each level pays a player once, in whatever guild. */
guildLevelRewardSchema.index(
	Object.fromEntries([
		["userId", 1],
		["level", 1],
	]),
	{ unique: true }
);

export const GuildLevelRewardModel = defineModel(
	"GuildLevelReward",
	guildLevelRewardSchema
);
export type GuildLevelReward = InferSchemaType<typeof guildLevelRewardSchema>;
