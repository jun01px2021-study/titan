// Work package: chat (new, no legacy table)
//
// ChatRead (titantf/titan#2155): how far a player has read a chat channel, one
// row per player and channel. Browsers keep marks of their own; these carry
// what was read on one device to the others.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

/** A mark is dropped this long after it, as the browsers drop theirs. */
export const CHAT_READ_KEEP_DAYS = 30;

const chatReadSchema = new Schema(
	{
		/** "global" or a server "ip:port" (same ids as `ChatMessage.channel`). */
		channel: { required: true, trim: true, type: String },
		readAt: { required: true, type: Date },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "chat_reads", versionKey: false }
);
chatReadSchema.index({ userId: 1, channel: 1 }, { unique: true });
chatReadSchema.index(
	{ readAt: 1 },
	{ expireAfterSeconds: CHAT_READ_KEEP_DAYS * 86_400 }
);

export const ChatReadModel = defineModel("ChatRead", chatReadSchema);
export type ChatRead = InferSchemaType<typeof chatReadSchema>;
