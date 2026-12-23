// What a player filters the feed by (#1707, `GET/PUT /api/social/feed/filter`,
// shape in `@hype/contracts/feed-kinds`). One row per player, kept with the
// account. No row: nothing is filtered.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const feedFilterSchema = new Schema(
	{
		/** "everyone", "following" or "guild". */
		from: { required: true, type: String },
		/** The post kinds switched off: a kind added later shows. */
		off: { default: [], type: [String] },
		/** The lowest rarity of item posts; null: any. */
		rarity: { default: null, type: String },
		updatedAt: { required: true, type: Date },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "social_feed_filters", versionKey: false }
);
feedFilterSchema.index({ userId: 1 }, { unique: true });

export const FeedFilterModel = defineModel("FeedFilter", feedFilterSchema);
export type FeedFilterDoc = InferSchemaType<typeof feedFilterSchema>;
