// Work package: social. The order a ranked feed (For You, Trending) was
// opened with: likes and comments move while someone scrolls, so the pages of
// one visit read from the order its first page stored. Only post ids are
// kept; every page checks again what its reader may see.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const feedRankingSchema = new Schema(
	{
		createdAt: { default: Date.now, type: Date },
		expiresAt: { required: true, type: Date },
		/** The filter it was read with, as an address has it; none: no filter. */
		filter: { type: String },
		/** Posts, best first. */
		postIds: { default: [], type: [ObjectId] },
		scope: { enum: ["foryou", "trending"], required: true, type: String },
		/** Whose it is; left out for the Trending that everyone shares. */
		userId: { ref: "User", type: ObjectId },
	},
	{ collection: "social_feed_rankings", versionKey: false }
);
feedRankingSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
/** The latest shared Trending order. */
feedRankingSchema.index({ userId: 1, scope: 1, createdAt: -1 });

export const FeedRankingModel = defineModel("FeedRanking", feedRankingSchema);
export type FeedRanking = InferSchemaType<typeof feedRankingSchema>;
