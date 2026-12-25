// Balance Workshop (titantf/titan#1706): every saved version of the weapon
// lists the servers load, and which version each server runs. The lists start
// as the config files in the repo (packages/contracts/src/balance).
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const attribute = new Schema(
	{
		name: { required: true, type: String },
		value: { required: true, type: String },
	},
	{ _id: false }
);

/** A weapon that differs from the file, with all its attributes. */
const change = new Schema(
	{
		attributes: { default: [], type: [attribute] },
		id: { required: true, type: String },
		/** Why it is banned; only in a ban list. */
		reason: { maxlength: 300, type: String },
	},
	{ _id: false, id: false }
);

/* -------------------------------------------------------------------------- */
/* BalanceVersion - never changed once saved; the highest number is live.      */
/* -------------------------------------------------------------------------- */
const balanceVersionSchema = new Schema(
	{
		changes: { default: [], type: [change] },
		createdAt: { default: Date.now, required: true, type: Date },
		createdBy: { ref: "User", type: ObjectId },
		list: { required: true, type: String },
		/**
		 * Versions saved close together share one update (#2035): the version
		 * before the first of them. Null: saved before that was so.
		 */
		newsFrom: { default: null, min: 0, type: Number },
		/** Their update; taken back when they change nothing in the end. */
		newsId: { default: null, ref: "UpdateEntry", type: ObjectId },
		note: { default: "", maxlength: 300, type: String },
		number: { min: 1, required: true, type: Number },
		/** The version a roll back went to (0: the file). */
		restored: { default: null, type: Number },
		source: {
			enum: ["edit", "rollback", "vote"],
			required: true,
			type: String,
		},
	},
	{ collection: "balance_versions", versionKey: false }
);
// Also what refuses the second of two versions saved at the same moment.
balanceVersionSchema.index({ list: 1, number: -1 }, { unique: true });

export const BalanceVersionModel = defineModel(
	"BalanceVersion",
	balanceVersionSchema
);
export type BalanceVersionRow = InferSchemaType<typeof balanceVersionSchema>;

/* -------------------------------------------------------------------------- */
/* BalanceLoad - the version a server said it loaded, one row a server a list. */
/* -------------------------------------------------------------------------- */
const balanceLoadSchema = new Schema(
	{
		list: { required: true, type: String },
		loadedAt: { required: true, type: Date },
		serverId: { ref: "GameServer", required: true, type: ObjectId },
		version: { min: 0, required: true, type: Number },
	},
	{ collection: "balance_loads", versionKey: false }
);
balanceLoadSchema.index({ list: 1, serverId: 1 }, { unique: true });

export const BalanceLoadModel = defineModel("BalanceLoad", balanceLoadSchema);
export type BalanceLoadRow = InferSchemaType<typeof balanceLoadSchema>;
