// Work package: forum. Thread insights (#1213): who read a forum thread, one
// row per (thread, reader, UTC day), so a reader counts once a day like post
// insights (./social-insights.ts). ForumView stays the legacy "first view by
// a signed-in player" row behind ForumThread.viewCount; these rows add the
// time axis, signed-out readers and the Followers filter.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const forumThreadInsightSchema = new Schema(
	{
		/** Whole hours between the thread and this row: the x axis of "Views over time". */
		ageH: { min: 0, required: true, type: Number },
		/** The thread's author, for "Your typical thread". */
		authorId: { required: true, type: Schema.Types.ObjectId },
		createdAt: { default: Date.now, immutable: true, type: Date },
		/** UTC day of the row, "YYYY-MM-DD". */
		day: { required: true, type: String },
		/** The reader followed the author at the time (the Followers filter). */
		follower: { default: false, type: Boolean },
		threadId: { required: true, type: Schema.Types.ObjectId },
		/** Signed-in reader; left out for a signed-out one. */
		userId: { type: Schema.Types.ObjectId },
		/**
		 * The reader: the user id, or for a signed-out reader "a:" and a hash
		 * that changes every day (no address is kept).
		 */
		viewer: { required: true, type: String },
	},
	{ collection: "forum_thread_insights", versionKey: false }
);
forumThreadInsightSchema.index(
	{ threadId: 1, viewer: 1, day: 1 },
	{ unique: true }
);
forumThreadInsightSchema.index({ threadId: 1, ageH: 1 });
forumThreadInsightSchema.index({ userId: 1 }, { sparse: true });

export const ForumThreadInsightModel = defineModel(
	"ForumThreadInsight",
	forumThreadInsightSchema
);
export type ForumThreadInsight = InferSchemaType<
	typeof forumThreadInsightSchema
>;
