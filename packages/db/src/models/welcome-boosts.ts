// The welcome boost (titantf/titan#1716): extra XP for a new player or for one
// who is back after a long break. One row per Steam account, so nobody ever
// has two at once; the next boost takes the row of the last one. The rules are
// in apps/server/src/services/welcome-boost.
import { WELCOME_BOOST_KINDS } from "@hype/contracts/welcome-boost";
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const welcomeBoostSchema = new Schema(
	{
		/** Active play counted towards the starting credits, until they are paid. */
		activeSeconds: { default: 0, min: 0, type: Number },
		/** Extra credits for playing in percent; 0 for a returning player. */
		creditPct: { default: 0, min: 0, type: Number },
		endsAt: { required: true, type: Date },
		/** Given by the launch step, not by a join after it. */
		fromLaunch: { default: false, type: Boolean },
		kind: { enum: WELCOME_BOOST_KINDS, required: true, type: String },
		/** The last game before the break; null for a new player, or when no date is known. */
		lastPlayedAt: { default: null, type: Date },
		/** Extra XP in percent, as the settings had it when it was given. */
		pct: { min: 0, required: true, type: Number },
		/** The starting credits of a new player in cents; 0: none. */
		startCents: { default: 0, min: 0, type: Number },
		/** Set by the transaction that pays them, and never again. */
		startPaidAt: { default: null, type: Date },
		startsAt: { required: true, type: Date },
		steamId: { required: true, type: String },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "welcome_boosts", versionKey: false }
);
welcomeBoostSchema.index({ steamId: 1 }, { unique: true });
// Read on every XP award.
welcomeBoostSchema.index({ userId: 1, endsAt: 1 });

export const WelcomeBoostModel = defineModel(
	"WelcomeBoost",
	welcomeBoostSchema
);
export type WelcomeBoost = InferSchemaType<typeof welcomeBoostSchema>;
