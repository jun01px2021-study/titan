// Win runs (titantf/titan#213), `@hype/contracts/win-run`: one row per run. A
// game counts once per run by its key, and a run pays in the transaction that
// ends it. Only apps/server/src/services/game/win-run writes here.
import { WIN_RUN_ENDS, WIN_RUN_GAMES } from "@hype/contracts/win-run";
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const gameSchema = new Schema(
	{
		at: { required: true, type: Date },
		/** `round:<event id>` or `mission:<session id>`. */
		key: { required: true, type: String },
		kind: { enum: WIN_RUN_GAMES, required: true, type: String },
		map: { required: true, type: String },
		won: { required: true, type: Boolean },
	},
	{ _id: false }
);

const paidSchema = new Schema(
	{
		/** Tier of the chest, null without one. */
		chest: { default: null, type: String },
		gems: { min: 0, required: true, type: Number },
		xp: { min: 0, required: true, type: Number },
	},
	{ _id: false }
);

const winRunDocSchema = new Schema(
	{
		/** True until the run is over. */
		active: { default: true, required: true, type: Boolean },
		end: { default: null, enum: WIN_RUN_ENDS, type: String },
		endedAt: { default: null, type: Date },
		games: { default: [], type: [gameSchema] },
		losses: { default: 0, min: 0, type: Number },
		/** 1, 2, 3 ... among the runs that count for the week it began in. */
		number: { min: 1, required: true, type: Number },
		paid: { default: null, type: paidSchema },
		startedAt: { default: Date.now, immutable: true, type: Date },
		steamId: { required: true, type: String },
		userId: { ref: "User", required: true, type: ObjectId },
		/** The UTC week it began in, its Monday: "2026-12-21". */
		week: { required: true, type: String },
		wins: { default: 0, min: 0, type: Number },
	},
	{ collection: "win_runs", versionKey: false }
);
// One run at a time, also for two starts at the same moment.
winRunDocSchema.index(
	{ steamId: 1 },
	{ partialFilterExpression: { active: true }, unique: true }
);
// The weekly limit, also for two starts at the same moment.
winRunDocSchema.index({ userId: 1, week: 1, number: 1 }, { unique: true });
winRunDocSchema.index({ userId: 1, endedAt: -1 });

export const WinRunModel = defineModel("WinRun", winRunDocSchema);
export type WinRun = InferSchemaType<typeof winRunDocSchema>;
