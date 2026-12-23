// Player hire on the Idle server (#1758): one player pays another by the
// minute to stand as a target.
//
// `HireOffer` is what a player offers or looks for (one each). `HireJob` is a
// deal: asked, then accepted, which takes the whole price from the hirer into
// `heldGems`. The game server reports the seconds worked. A job settles once:
// the conditional flip of `open` runs in the same transaction as the ledger
// rows, and heldGems = paidGems + feeGems + refundedGems from then on.
import {
	HIRE_ENDS,
	HIRE_KINDS,
	HIRE_LIMITS,
	HIRE_STATUSES,
	HIRE_WAITS,
} from "@hype/contracts/hire-rules";
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;
const gems = { default: 0, min: 0, type: Number } as const;

const hireOfferSchema = new Schema(
	{
		/** False once the player took it down. */
		active: { default: true, type: Boolean },
		kind: { enum: HIRE_KINDS, required: true, type: String },
		maxMinutes: { required: true, type: Number },
		minMinutes: { required: true, type: Number },
		note: { default: "", maxlength: HIRE_LIMITS.noteMax, type: String },
		/** Gems for one minute. */
		pricePerMinute: { min: 1, required: true, type: Number },
		steamId: { required: true, type: String },
		userId: { ref: "User", required: true, type: ObjectId, unique: true },
	},
	{ collection: "hire_offers", timestamps: true }
);
hireOfferSchema.index({ active: 1, steamId: 1 });
hireOfferSchema.index({ active: 1, updatedAt: -1 });

export const HireOfferModel = defineModel("HireOffer", hireOfferSchema);
export type HireOffer = InferSchemaType<typeof hireOfferSchema>;

const hireJobSchema = new Schema(
	{
		/** When the gems were taken; worked time can never pass the time since. */
		acceptedAt: { default: null, type: Date },
		answerBy: { required: true, type: Date },
		askerId: { ref: "User", required: true, type: ObjectId },
		/** Both players while gems are held: one job at a time per player. */
		busyIds: { default: [], type: [ObjectId] },
		/** Set by the sweep the first time it saw the wait run out. */
		dueSeenAt: { default: null, type: Date },
		endedAt: { default: null, type: Date },
		endedBy: { default: null, ref: "User", type: ObjectId },
		endedWhy: { default: null, enum: [...HIRE_ENDS, null], type: String },
		feeGems: gems,
		/** The fee the two agreed to, whatever the setting says later. */
		feePercent: { max: 100, min: 0, required: true, type: Number },
		heldGems: gems,
		hirerId: { ref: "User", required: true, type: ObjectId },
		hirerSteamId: { required: true, type: String },
		/** Last word from the game server about this job. */
		lastWorkAt: { default: null, type: Date },
		minutes: { min: 1, required: true, type: Number },
		offerId: { ref: "HireOffer", required: true, type: ObjectId },
		/** Gems are held: true from accept until it is settled. */
		open: { default: false, type: Boolean },
		paidGems: gems,
		pricePerMinute: { min: 1, required: true, type: Number },
		refundedGems: gems,
		serverId: { ref: "GameServer", required: true, type: ObjectId },
		status: { default: "asked", enum: HIRE_STATUSES, type: String },
		targetId: { ref: "User", required: true, type: ObjectId },
		targetSteamId: { required: true, type: String },
		waitUntil: { default: null, type: Date },
		waitWhy: { default: null, enum: [...HIRE_WAITS, null], type: String },
		workedSeconds: { default: 0, min: 0, type: Number },
	},
	{ collection: "hire_jobs", timestamps: true }
);
// One job with gems in it per player, whichever side they are on.
hireJobSchema.index(
	{ busyIds: 1 },
	{ partialFilterExpression: { open: true }, unique: true }
);
// One question at a time per player.
hireJobSchema.index(
	{ askerId: 1 },
	{ partialFilterExpression: { status: "asked" }, unique: true }
);
hireJobSchema.index({ hirerId: 1, createdAt: -1 });
hireJobSchema.index({ targetId: 1, createdAt: -1 });
hireJobSchema.index({ serverId: 1, status: 1 });
hireJobSchema.index({ status: 1, createdAt: -1 });

export const HireJobModel = defineModel("HireJob", hireJobSchema);
export type HireJob = InferSchemaType<typeof hireJobSchema>;

/** The one settings row. */
export const HIRE_SETTINGS_KEY = "hire";

const hireSettingsSchema = new Schema(
	{
		feePercent: {
			max: HIRE_LIMITS.maxFeePercent,
			min: 0,
			required: true,
			type: Number,
		},
		key: { default: HIRE_SETTINGS_KEY, type: String, unique: true },
		updatedBy: { default: null, ref: "User", type: ObjectId },
	},
	{ collection: "hire_settings", timestamps: true }
);

export const HireSettingsModel = defineModel(
	"HireSettings",
	hireSettingsSchema
);
