// The articles, topics and votes of the old Help Center (titantf/titan#841).
// Its pages are docs pages now (apps/fumadocs/content/docs), and nothing on the
// site reads or writes these three collections any more. The stored rows are
// kept: the legacy import and the account data policy still know them.
//
// Legacy `help_category`, `help_article`, `help_feedback` (mapped in
// `supportLegacyTableMap` in ./support).
import { type InferSchemaType, Schema } from "mongoose";

import { legacyField, legacyPlugin } from "../lib/legacy";
import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

/* -------------------------------------------------------------------------- */
/* Help center: legacy `help_category`, `help_article`, `help_feedback`.       */
/* -------------------------------------------------------------------------- */
const helpCategorySchema = new Schema(
	{
		...legacyField, // id
		description: { default: "", type: String }, // description
		name: { required: true, trim: true, type: String }, // name
		priority: { default: 0, type: Number }, // priority (ASC)
		slug: { trim: true, type: String }, // key of a topic the site wrote itself
	},
	{ collection: "help_categories", timestamps: true }
);
helpCategorySchema.plugin(legacyPlugin);
helpCategorySchema.index({ priority: 1, _id: 1 });

export const HelpCategoryModel = defineModel(
	"HelpCategory",
	helpCategorySchema
);
export type HelpCategory = InferSchemaType<typeof helpCategorySchema>;

/** Legacy `help_article.pending`: 0 published, 1 pending review, 2 rejected/deleted. */
export const HELP_ARTICLE_STATUSES = [
	"published",
	"pending",
	"rejected",
] as const;
export type HelpArticleStatus = (typeof HELP_ARTICLE_STATUSES)[number];

const helpArticleSchema = new Schema(
	{
		...legacyField, // id
		authorId: { ref: "User", required: true, type: ObjectId }, // steamid → user
		categoryId: { default: null, ref: "HelpCategory", type: ObjectId }, // category (0 = general → null)
		content: { default: "", type: String }, // content (markdown, legacy escapes removed on import)
		editedAt: { default: Date.now, type: Date }, // date (created or last edited)
		featured: { default: false, type: Boolean }, // featured
		icon: { default: "", trim: true, type: String }, // icon (legacy CSS classes; display hint only)
		number: { required: true, type: Number }, // id (display / URL)
		status: {
			default: "pending",
			enum: HELP_ARTICLE_STATUSES,
			type: String,
		}, // pending
		slug: { trim: true, type: String }, // key of an article the site wrote itself
		steamId: { type: String }, // steamid, denormalized
		title: { required: true, trim: true, type: String }, // title
		views: { default: 0, type: Number }, // views
	},
	{ collection: "help_articles", timestamps: true }
);
helpArticleSchema.plugin(legacyPlugin);
helpArticleSchema.index({ number: 1 }, { unique: true });
helpArticleSchema.index({ categoryId: 1, status: 1, editedAt: -1 });
helpArticleSchema.index({ authorId: 1, status: 1, editedAt: -1 });
helpArticleSchema.index({ featured: 1, status: 1, views: -1 });
helpArticleSchema.index({ status: 1, editedAt: -1 });

export const HelpArticleModel = defineModel("HelpArticle", helpArticleSchema);
export type HelpArticle = InferSchemaType<typeof helpArticleSchema>;

const helpFeedbackSchema = new Schema(
	{
		...legacyField, // id
		articleId: { ref: "HelpArticle", required: true, type: ObjectId }, // article
		response: { enum: [0, 1, 2], required: true, type: Number }, // response: 0 bad, 1 good, 2 fair
		steamId: { type: String }, // steamid, denormalized
		userId: { ref: "User", required: true, type: ObjectId }, // steamid → user
	},
	{ collection: "help_feedback", timestamps: true } // updatedAt ← date
);
helpFeedbackSchema.plugin(legacyPlugin);
helpFeedbackSchema.index({ articleId: 1, userId: 1 }, { unique: true });
helpFeedbackSchema.index({ articleId: 1, response: 1 });

export const HelpFeedbackModel = defineModel(
	"HelpFeedback",
	helpFeedbackSchema
);
export type HelpFeedback = InferSchemaType<typeof helpFeedbackSchema>;
