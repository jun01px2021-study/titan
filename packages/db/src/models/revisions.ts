// Work package: social, forum. Edit history (#908): every edit to a post,
// a post comment, a forum thread or a forum reply keeps the version it
// replaced, who edited it and when. Rows are never removed, also when the
// item is deleted (then only staff read them).
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

/** What was edited: an activity post, its comment, a forum thread or reply. */
export const REVISION_TARGETS = ["post", "comment", "thread", "reply"] as const;
export type RevisionTarget = (typeof REVISION_TARGETS)[number];

const revisionSchema = new Schema(
	{
		/** The item's author at the time of the edit. */
		authorId: { required: true, type: Schema.Types.ObjectId },
		/** When this edit was made (the replaced version was current until then). */
		createdAt: { default: Date.now, immutable: true, type: Date },
		/** Who made the edit: the author or a moderator. */
		editorId: { required: true, type: Schema.Types.ObjectId },
		/** Text (markdown) of the replaced version. */
		message: { default: "", type: String },
		/** A moderator, not the author, made the edit. */
		moderator: { default: false, type: Boolean },
		/**
		 * The author fixed it within 2 minutes of posting: kept for staff, not
		 * shown to readers and no "Edited" label.
		 */
		quick: { default: false, type: Boolean },
		targetId: { required: true, type: Schema.Types.ObjectId },
		targetType: { enum: REVISION_TARGETS, required: true, type: String },
		/** Forum threads: the replaced title. */
		title: { type: String },
	},
	{ collection: "content_revisions", versionKey: false }
);
/** One item's history, oldest edit first. */
revisionSchema.index({ targetType: 1, targetId: 1, createdAt: 1 });

export const RevisionModel = defineModel("Revision", revisionSchema);
export type Revision = InferSchemaType<typeof revisionSchema>;
