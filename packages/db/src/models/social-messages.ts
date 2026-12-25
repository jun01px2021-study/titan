import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

/** A player a message mentions, as in chat (`chat_messages.mentions`). */
const messageMentionSchema = new Schema(
	{
		/** Characters of `text` it takes, "@" included. */
		length: { required: true, type: Number },
		/** Place of the "@" in `text`. */
		start: { required: true, type: Number },
		steamId: { required: true, type: String },
	},
	{ _id: false }
);

/**
 * One private message (#249). `pair` is the two user ids, sorted, so both
 * directions share one conversation; `seq` counts up in it without gaps. It
 * names the other player's account, so an account export leaves it out.
 */
const privateMessageSchema = new Schema(
	{
		createdAt: { default: () => new Date(), type: Date },
		/** Set on every text with an "@", empty when it names nobody. */
		mentions: { default: undefined, type: [messageMentionSchema] },
		pair: { required: true, select: false, type: String },
		/**
		 * When the recipient read it, for the sender's read ticks. Written only
		 * while both players have them on and neither blocked the other
		 * (apps/server services/social/messages/ticks.ts).
		 */
		readAt: { select: false, type: Date },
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
// Deletion of an account that is only mentioned; few messages have one.
privateMessageSchema.index({ "mentions.steamId": 1 }, { sparse: true });

/**
 * One player's side of a conversation: two rows per conversation, one per
 * player, so an inbox and its unread counts are read from one index. The rows
 * are created with the first message.
 */
const conversationSchema = new Schema(
	{
		/**
		 * When one of the two last blocked or unblocked the other. The write is
		 * what tells the open pages of both to ask again who may write.
		 */
		blocksAt: { select: false, type: Date },
		createdAt: { default: () => new Date(), type: Date },
		lastAt: { required: true, type: Date },
		lastMessageId: { required: true, type: Schema.Types.ObjectId },
		partnerId: { ref: "User", required: true, type: Schema.Types.ObjectId },
		/**
		 * When the partner last read this player's messages, under the same rule
		 * as `readAt` of a message. The write is what tells this player's open
		 * page to read the ticks again.
		 */
		partnerReadAt: { select: false, type: Date },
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
