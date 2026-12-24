// Community writers (#232): who has the writer role, and the blog posts they
// write.
//
// BlogDraft: a post by a writer, apart from the blog until staff publish it:
//   draft → review → published (final)
//                  → rejected → review again once the writer sends it again
// Publishing copies the text into a BlogPost (`blogPostId`); the copy is what
// readers see, so nothing the writer does here changes a live post.
import {
	BLOG_CONTENT_MAX,
	BLOG_DRAFT_STATUSES,
	BLOG_PATCH_NUMBER_MAX,
	BLOG_TITLE_MAX,
} from "@hype/contracts/blog-drafts";
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const blogWriterSchema = new Schema(
	{
		createdAt: { default: Date.now, type: Date },
		grantedById: { ref: "User", type: ObjectId },
		steamId: { required: true, type: String },
		userId: { ref: "User", required: true, type: ObjectId, unique: true },
	},
	{ collection: "blog_writers", versionKey: false }
);

export const BlogWriterModel = defineModel("BlogWriter", blogWriterSchema);
export type BlogWriterDoc = InferSchemaType<typeof blogWriterSchema>;

const blogDraftSchema = new Schema(
	{
		authorId: { ref: "User", required: true, type: ObjectId },
		authorSteamId: { required: true, type: String },
		banner: { default: "", maxlength: 2048, type: String },
		/** The post it became. */
		blogPostId: { default: null, ref: "BlogPost", type: ObjectId },
		content: { maxlength: BLOG_CONTENT_MAX, required: true, type: String },
		createdAt: { default: Date.now, type: Date },
		decidedAt: { default: null, type: Date },
		decidedById: { default: null, ref: "User", type: ObjectId },
		patchNumber: {
			default: "",
			maxlength: BLOG_PATCH_NUMBER_MAX,
			type: String,
		},
		/** Why staff turned it down; the writer reads it. */
		rejectReason: { default: null, maxlength: 500, type: String },
		status: {
			default: "draft",
			enum: BLOG_DRAFT_STATUSES,
			required: true,
			type: String,
		},
		submittedAt: { default: null, type: Date },
		title: { maxlength: BLOG_TITLE_MAX, required: true, type: String },
		updatedAt: { default: Date.now, type: Date },
	},
	{ collection: "blog_drafts", versionKey: false }
);
// The writer's own list, and their count of open drafts.
blogDraftSchema.index({ authorId: 1, updatedAt: -1, _id: -1 });
// Waiting for staff, oldest first, and the queue count.
blogDraftSchema.index({ status: 1, submittedAt: 1, _id: 1 });
// Decided, newest first.
blogDraftSchema.index({ status: 1, decidedAt: -1, _id: -1 });

export const BlogDraftModel = defineModel("BlogDraft", blogDraftSchema);
export type BlogDraftDoc = InferSchemaType<typeof blogDraftSchema>;
