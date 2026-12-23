// Work package: social. Drafts of posts (#240): what a player wrote and did
// not post yet, saved to their account. Only the writer reads them. Posting
// or deleting one removes the row, and so does deleting the account.
import { REPLY_AUDIENCES } from "@hype/contracts/social";
import { POST_AUDIENCES } from "@hype/contracts/social-limits";
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const postDraftSchema = new Schema(
	{
		/** A UUID made by the browser, so a repeated save is the same draft. */
		_id: { required: true, type: String },
		/** Replies wait for the writer's approval. */
		approveReplies: { default: false, type: Boolean },
		/** Everyone, the writer's guild, or both. */
		audience: { default: "public", enum: POST_AUDIENCES, type: String },
		/** The link whose preview the writer closed. */
		cardOff: { default: null, type: String },
		/** Whose guestbook it is for; null: an ordinary post. */
		guestbookOfId: { default: null, ref: "User", type: ObjectId },
		/** Addresses of the attached pictures. */
		pictures: { default: [], type: [String] },
		replyAudience: { default: "anyone", enum: REPLY_AUDIENCES, type: String },
		text: { default: "", type: String },
		updatedAt: { default: Date.now, type: Date },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "social_post_drafts", versionKey: false }
);
// A writer's drafts, last saved first.
postDraftSchema.index({ userId: 1, updatedAt: -1, _id: -1 });

export const PostDraftModel = defineModel("PostDraft", postDraftSchema);
export type PostDraftRow = InferSchemaType<typeof postDraftSchema>;
