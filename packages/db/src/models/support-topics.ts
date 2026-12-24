// Work package: support (public topics, #166)
//
// The public copy of a support ticket: the messages its owner chose to show
// everyone. It is a record of its own, so the pages, the search and the
// sitemap that anyone can open read this collection and never the tickets,
// and nothing written later (a reply, a file, a staff note) can appear in
// public by itself. It holds no staff member's name or id.
//
// Two yeses make a topic public: its owner's (`shared`) and that staff did not
// take it back (`hidden`). They are kept apart, so staff showing a topic again
// never undoes an owner who made it private meanwhile, and the other way
// round. Read what everyone may see with `PUBLIC_TOPIC` only: a row without
// those exact values is private.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const supportTopicPostSchema = new Schema(
	{
		message: { required: true, type: String }, // markdown
		/** The ticket's reply it was copied from; null: the ticket's own text. */
		replyId: { default: null, type: ObjectId },
		sentAt: { required: true, type: Date },
		staff: { default: false, type: Boolean },
	},
	{ _id: false }
);

const supportTopicSchema = new Schema(
	{
		category: { required: true, type: String },
		/** Staff made it private; only they can allow it again. */
		hidden: { default: false, type: Boolean },
		/** Staff closed it for new comments. */
		locked: { default: false, type: Boolean },
		/** The ticket's number, which is also the topic's address. */
		number: { required: true, type: Number },
		posts: { default: [], type: [supportTopicPostSchema] },
		/**
		 * Its owner wants it public. No default on purpose: whoever writes a
		 * topic has to say so.
		 */
		shared: { required: true, type: Boolean },
		ticketId: { ref: "SupportTicket", required: true, type: ObjectId },
		title: { required: true, type: String },
		/** Whose ticket it is; an account deletion removes the topic by it. */
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "support_topics", timestamps: true, versionKey: false }
);
supportTopicSchema.index({ number: 1 }, { unique: true });
supportTopicSchema.index({ ticketId: 1 }, { unique: true });
supportTopicSchema.index({ userId: 1 });
supportTopicSchema.index({ shared: 1, hidden: 1, createdAt: -1, _id: -1 });

/** The filter of everything anyone may read. */
export const PUBLIC_TOPIC = { hidden: false, shared: true } as const;

export const SupportTopicModel = defineModel(
	"SupportTopic",
	supportTopicSchema
);
export type SupportTopic = InferSchemaType<typeof supportTopicSchema>;
