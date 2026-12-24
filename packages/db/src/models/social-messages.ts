import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

/**
 * One private message (#249). `pair` is the two user ids, sorted, so both
 * directions share one conversation; `seq` counts up in it without gaps. It
 * names the other player's account, so an account export leaves it out.
 */
const privateMessageSchema = new Schema(
	{
		createdAt: { default: () => new Date(), type: Date },
		pair: { required: true, select: false, type: String },
		recipientId: { ref: "User", required: true, type: Schema.Types.ObjectId },
		senderId: { ref: "User", required: true, type: Schema.Types.ObjectId },
		seq: { required: true, type: Number },
		text: { required: true, type: String },
	},
	{ collection: "social_messages", versionKey: false }
);
// A conversation read from the newest message back; also what makes a number
// taken twice impossible.
privateMessageSchema.index({ pair: 1, seq: -1 }, { unique: true });
// Account export and deletion.
privateMessageSchema.index({ senderId: 1, _id: -1 });
privateMessageSchema.index({ recipientId: 1, _id: -1 });

/**
 * One player's side of a conversation: two rows per conversation, one per
 * player, so an inbox and its unread counts are read from one index. The rows
 * are created with the first message.
 */
const conversationSchema = new Schema(
	{
		createdAt: { default: () => new Date(), type: Date },
		lastAt: { required: true, type: Date },
		lastMessageId: { required: true, type: Schema.Types.ObjectId },
		partnerId: { ref: "User", required: true, type: Schema.Types.ObjectId },
		/** When this player last read it: while they are at it, no bell. */
		readAt: { default: null, type: Date },
		/** The newest message this player has seen. */
		readSeq: { default: 0, type: Number },
		seq: { default: 0, type: Number },
		/** Messages from the partner with a `seq` above `readSeq`. */
		unread: { default: 0, type: Number },
		userId: { ref: "User", required: true, type: Schema.Types.ObjectId },
	},
	{ collection: "social_conversations", versionKey: false }
);
conversationSchema.index({ userId: 1, partnerId: 1 }, { unique: true });
conversationSchema.index({ userId: 1, lastAt: -1, _id: -1 });
// The unread counter in the menu.
conversationSchema.index({ userId: 1, unread: 1 });
// Account deletion.
conversationSchema.index({ partnerId: 1 });

export const PrivateMessageModel = defineModel(
	"PrivateMessage",
	privateMessageSchema
);
export const ConversationModel = defineModel(
	"Conversation",
	conversationSchema
);

export type PrivateMessageDoc = InferSchemaType<typeof privateMessageSchema>;
export type ConversationDoc = InferSchemaType<typeof conversationSchema>;
