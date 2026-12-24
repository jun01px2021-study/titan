// Black vs White (#380), a tug of war scored by XP. A TugEvent is one event
// staff started; a TugPlayer is a player who picked a side in it.
//
// XP is never written here while it is earned. A job reads the XP ledger
// (`xp_entries`) in windows of time and moves `foldedTo` in the same
// transaction as the sums, so every entry counts once
// (apps/server/src/services/tug-of-war/fold.ts).
import { type InferSchemaType, Schema, type Types } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const tugTeamSchema = new Schema(
	{
		/** Players with enough XP to count. */
		active: { default: 0, min: 0, type: Number },
		/** XP of the active players. */
		xp: { default: 0, min: 0, type: Number },
	},
	{ _id: false }
);

const tugEventSchema = new Schema(
	{
		black: { default: () => ({}), required: true, type: tugTeamSchema },
		/** The last line about the score in the game chat. */
		chatAt: { default: null, type: Date },
		endedAt: { default: null, type: Date },
		/** XP from then on never counts. */
		endsAt: { required: true, type: Date },
		/** XP before then is in the sums. */
		foldedTo: { required: true, type: Date },
		name: { required: true, trim: true, type: String },
		/** The lead in XP per active player that ends the event at once. */
		pullXp: { min: 1, required: true, type: Number },
		rewardDays: { min: 1, required: true, type: Number },
		/** The campaign contract of the winning side, switched off until then. */
		rewardSetId: { ref: "ChallengeSet", required: true, type: ObjectId },
		/** Every winner has the contract, or there is nobody to give it to. */
		rewardsPaidAt: { default: null, type: Date },
		startedBy: { ref: "User", type: ObjectId },
		startsAt: { required: true, type: Date },
		status: {
			default: "live",
			enum: ["live", "ended", "cancelled"],
			required: true,
			type: String,
		},
		white: { default: () => ({}), required: true, type: tugTeamSchema },
		/** null until it ended, and when nobody played. */
		winner: {
			default: null,
			enum: ["black", "white", "draw", null],
			type: String,
		},
	},
	{ collection: "tug_events", timestamps: true }
);
// One event at a time.
tugEventSchema.index(
	{ status: 1 },
	{ partialFilterExpression: { status: "live" }, unique: true }
);
tugEventSchema.index({ startsAt: -1 });

export const TugEventModel = defineModel("TugEvent", tugEventSchema);
export type TugEvent = InferSchemaType<typeof tugEventSchema> & {
	_id: Types.ObjectId;
};

const tugPlayerSchema = new Schema(
	{
		eventId: { ref: "TugEvent", required: true, type: ObjectId },
		/** Only XP earned from then on counts. */
		pickedAt: { required: true, type: Date },
		/** Got the campaign contract of the winning side. */
		rewardedAt: { default: null, type: Date },
		side: { enum: ["black", "white"], required: true, type: String },
		steamId: { required: true, type: String },
		userId: { ref: "User", required: true, type: ObjectId },
		xp: { default: 0, min: 0, type: Number },
	},
	{ collection: "tug_players", timestamps: true }
);
// A side is picked once.
tugPlayerSchema.index({ eventId: 1, userId: 1 }, { unique: true });
tugPlayerSchema.index({ eventId: 1, side: 1, xp: 1 });

export const TugPlayerModel = defineModel("TugPlayer", tugPlayerSchema);
export type TugPlayer = InferSchemaType<typeof tugPlayerSchema> & {
	_id: Types.ObjectId;
};
