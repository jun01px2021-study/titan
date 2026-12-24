// Game domain models: group contracts (titantf/titan#196), daily contracts that
// everyone on a server, a team or a party fills together. The definition is a
// `Quest` with a `scope`; these models keep what was done.
//
// - GameGroupQuestDelta: points waiting to be added to a run (one per event);
// - GameGroupQuestRun: one shared counter, unique by `key`:
//   `server:<questId>:<serverId>:<day>`, `team:<questId>:<serverId>:<red|blue>:<day>`
//   or `party:<questId>:<partyId>`;
// - GameGroupQuestPart: what one player added to a run, and what came of it;
// - GameGroupQuestPayout: at most one per quest, UTC day and player.
//
// `day` is the UTC day (days since 1970). Everything but the deltas, which are
// deleted as they are added, is removed 14 days after the run ended.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { Mixed, ObjectId } = Schema.Types;

const KEPT_SECONDS = 14 * 86_400;

const gameGroupQuestDeltaSchema = new Schema(
	{
		delta: { min: 1, required: true, type: Number },
		endsAt: { required: true, type: Date },
		runKey: { required: true, type: String },
	},
	{ collection: "game_group_quest_deltas", timestamps: false }
);
gameGroupQuestDeltaSchema.index({ runKey: 1, _id: 1 });

export const GameGroupQuestDeltaModel = defineModel(
	"GameGroupQuestDelta",
	gameGroupQuestDeltaSchema
);

/** Written only by the fold and the payout, never by an event (no conflicts). */
const gameGroupQuestRunSchema = new Schema(
	{
		completedAt: { default: null, type: Date },
		description: { default: "", type: String },
		/** Server and team: 00:00 UTC. Party: when the party leaves the board. */
		endsAt: { required: true, type: Date },
		/** Terms at the first points: a later edit changes the next run. */
		goal: { min: 1, required: true, type: Number },
		key: { required: true, type: String, unique: true },
		minPart: { min: 1, required: true, type: Number },
		/** A reward of its own (#1699), else the usual one for `reward`. */
		pay: { default: null, type: Mixed },
		progress: { default: 0, type: Number },
		questId: { ref: "Quest", required: true, type: ObjectId },
		/** `Quest.reward` (10 = HARD). */
		reward: { default: 0, type: Number },
		/** Every member was paid or told apart; the job skips it from then on. */
		settledAt: { default: null, type: Date },
		status: {
			default: "active",
			enum: ["active", "complete"],
			type: String,
		},
	},
	{ collection: "game_group_quest_runs", timestamps: false }
);
gameGroupQuestRunSchema.index({ status: 1, settledAt: 1, completedAt: 1 });
gameGroupQuestRunSchema.index(
	{ endsAt: 1 },
	{ expireAfterSeconds: KEPT_SECONDS }
);
export type GameGroupQuestRun = InferSchemaType<typeof gameGroupQuestRunSchema>;

export const GameGroupQuestRunModel = defineModel(
	"GameGroupQuestRun",
	gameGroupQuestRunSchema
);

const gameGroupQuestPartSchema = new Schema(
	{
		endsAt: { required: true, type: Date },
		/** What came of it once the run was full (null: not yet). */
		outcome: {
			default: null,
			enum: [null, "paid", "below", "already", "banned", "deleted"],
			type: String,
		},
		points: { default: 0, type: Number },
		questId: { ref: "Quest", required: true, type: ObjectId },
		runKey: { required: true, type: String },
		settledAt: { default: null, type: Date },
		steamId: { required: true, type: String },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "game_group_quest_parts", timestamps: false }
);
gameGroupQuestPartSchema.index({ runKey: 1, steamId: 1 }, { unique: true });
gameGroupQuestPartSchema.index({ steamId: 1, endsAt: 1 });
gameGroupQuestPartSchema.index(
	{ endsAt: 1 },
	{ expireAfterSeconds: KEPT_SECONDS }
);

export const GameGroupQuestPartModel = defineModel(
	"GameGroupQuestPart",
	gameGroupQuestPartSchema
);

const gameGroupQuestPayoutSchema = new Schema(
	{
		day: { required: true, type: Number },
		paidAt: { required: true, type: Date },
		questId: { ref: "Quest", required: true, type: ObjectId },
		runKey: { required: true, type: String },
		steamId: { required: true, type: String },
	},
	{ collection: "game_group_quest_payouts", timestamps: false }
);
gameGroupQuestPayoutSchema.index(
	{ steamId: 1, day: 1, questId: 1 },
	{ unique: true }
);
gameGroupQuestPayoutSchema.index(
	{ paidAt: 1 },
	{ expireAfterSeconds: KEPT_SECONDS }
);

export const GameGroupQuestPayoutModel = defineModel(
	"GameGroupQuestPayout",
	gameGroupQuestPayoutSchema
);
