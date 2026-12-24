// Work package: commerce. Automatic exchange of gems for credits
// (titantf/titan#243).
//
// - AutoExchange: a player's own rule, one row per player, off until they
//   turn it on. `nextRunAt` is the due time the job works through.
// - AutoExchangeRun: what happened at each due time, once per player and due
//   time (unique). Kept a year; the money itself is in the exchange orders
//   and the ledger.
import {
	AUTO_EXCHANGE_KINDS,
	AUTO_EXCHANGE_RUN_STATES,
	AUTO_EXCHANGE_STATUSES,
} from "@hype/contracts/auto-exchange";
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;
const YEAR_SECONDS = 365 * 86_400;

const autoExchangeSchema = new Schema(
	{
		/** Daily and weekly rules, UTC. */
		hour: { default: 0, max: 23, min: 0, type: Number },
		keep: { min: 0, required: true, type: Number },
		kind: { enum: AUTO_EXCHANGE_KINDS, required: true, type: String },
		lastRunAt: { default: null, type: Date },
		/** null while off or paused. */
		nextRunAt: { default: null, type: Date },
		pausedReason: { default: null, type: String },
		/** Credits (cents) for one gem the player agreed to. */
		rateCents: { min: 1, required: true, type: Number },
		/** Refusals in a row. */
		refusals: { default: 0, min: 0, type: Number },
		status: { enum: AUTO_EXCHANGE_STATUSES, required: true, type: String },
		threshold: { default: 0, min: 0, type: Number },
		userId: { ref: "User", required: true, type: ObjectId, unique: true },
		weekday: { default: 0, max: 6, min: 0, type: Number },
	},
	{ collection: "auto_exchanges", timestamps: true }
);
autoExchangeSchema.index({ status: 1, nextRunAt: 1 });

export const AutoExchangeModel = defineModel(
	"AutoExchange",
	autoExchangeSchema
);
export type AutoExchangeRow = InferSchemaType<typeof autoExchangeSchema>;

const autoExchangeRunSchema = new Schema(
	{
		at: { required: true, type: Date },
		creditsCents: { default: 0, min: 0, type: Number },
		dueAt: { required: true, type: Date },
		gems: { default: 0, min: 0, type: Number },
		/** Why nothing was converted. */
		message: { default: null, type: String },
		orderId: { default: null, ref: "ExchangeOrder", type: ObjectId },
		/** The error code of a refusal. */
		reason: { default: null, type: String },
		state: { enum: AUTO_EXCHANGE_RUN_STATES, required: true, type: String },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "auto_exchange_runs", versionKey: false }
);
autoExchangeRunSchema.index({ userId: 1, dueAt: -1 }, { unique: true });
autoExchangeRunSchema.index({ at: 1 }, { expireAfterSeconds: YEAR_SECONDS });

export const AutoExchangeRunModel = defineModel(
	"AutoExchangeRun",
	autoExchangeRunSchema
);
export type AutoExchangeRunRow = InferSchemaType<typeof autoExchangeRunSchema>;
