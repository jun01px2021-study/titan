// What a player tracks on the in-game side panel (#748): one ordered list of
// contracts, quests, challenges and the Team Contract, shared by the website
// (`/api/progression/tracking`) and the game (`tracking` section,
// `tracking.set`). One row per player; no row yet = the list is built from
// the player's pins (see services/game/challenges-contracts/player-tracking).
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const trackedItemSchema = new Schema(
	{
		/** Run id, player quest id, user challenge id, or "team". */
		id: { maxlength: 32, required: true, type: String },
		kind: {
			enum: ["contract", "quest", "challenge", "team"],
			required: true,
			type: String,
		},
	},
	{ _id: false }
);

const playerTrackingSchema = new Schema(
	{
		/** A newly taken contract is tracked (when there is room). */
		autoTrack: { default: true, type: Boolean },
		/** Tracked items in the player's order (side panel order). */
		items: { default: [], type: [trackedItemSchema] },
		updatedAt: { required: true, type: Date },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "player_trackings", versionKey: false }
);
playerTrackingSchema.index({ userId: 1 }, { unique: true });

export const PlayerTrackingModel = defineModel(
	"PlayerTracking",
	playerTrackingSchema
);
export type PlayerTrackingDoc = InferSchemaType<typeof playerTrackingSchema>;
