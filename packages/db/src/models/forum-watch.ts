// Work package: forum (new, no legacy tables)
//
// What a player has read and how loud the forum is for them:
// - ForumRead (#1231): when they last opened a thread, so thread cards count
//   the replies since and the thread offers a jump to the first new one.
// - ForumThreadPref (#1232): a thread they set to Normal or Muted. Watching
//   is a ForumSubscription row (./forum.ts), as before; a pref row also keeps
//   a reply from watching the thread again on its own.
// - ForumCategoryWatch (#1232): a category whose new threads notify them.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

/* -------------------------------------------------------------------------- */
/* ForumRead — one row per (player, thread): the last time they opened it.    */
/* -------------------------------------------------------------------------- */
const forumReadSchema = new Schema(
	{
		readAt: { required: true, type: Date },
		threadId: { ref: "ForumThread", required: true, type: ObjectId },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "forum_reads", versionKey: false }
);
forumReadSchema.index({ userId: 1, threadId: 1 }, { unique: true });

export const ForumReadModel = defineModel("ForumRead", forumReadSchema);
export type ForumRead = InferSchemaType<typeof forumReadSchema>;

/* -------------------------------------------------------------------------- */
/* ForumThreadPref — a thread set to Normal or Muted by one player.           */
/* -------------------------------------------------------------------------- */
export const FORUM_THREAD_PREF_LEVELS = ["normal", "muted"] as const;

const forumThreadPrefSchema = new Schema(
	{
		level: { enum: FORUM_THREAD_PREF_LEVELS, required: true, type: String },
		threadId: { ref: "ForumThread", required: true, type: ObjectId },
		updatedAt: { default: Date.now, type: Date },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "forum_thread_prefs", versionKey: false }
);
// One per (thread, player); also serves "who muted this thread".
forumThreadPrefSchema.index({ threadId: 1, userId: 1 }, { unique: true });

export const ForumThreadPrefModel = defineModel(
	"ForumThreadPref",
	forumThreadPrefSchema
);
export type ForumThreadPref = InferSchemaType<typeof forumThreadPrefSchema>;

/* -------------------------------------------------------------------------- */
/* ForumCategoryWatch — a category whose new threads notify the player.       */
/* -------------------------------------------------------------------------- */
const forumCategoryWatchSchema = new Schema(
	{
		categoryId: { ref: "ForumCategory", required: true, type: ObjectId },
		createdAt: { default: Date.now, type: Date },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "forum_category_watches", versionKey: false }
);
forumCategoryWatchSchema.index({ userId: 1, categoryId: 1 }, { unique: true });
// New thread: the watchers of its categories.
forumCategoryWatchSchema.index({ categoryId: 1 });

export const ForumCategoryWatchModel = defineModel(
	"ForumCategoryWatch",
	forumCategoryWatchSchema
);
export type ForumCategoryWatch = InferSchemaType<
	typeof forumCategoryWatchSchema
>;
