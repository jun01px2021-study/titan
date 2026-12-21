// Work package: social. Player blocks (#216): `blockerId` blocked
// `blockedId` (both site user ids). The blocker stops seeing the blocked
// player's posts, comments and chat lines, and the blocked player can no
// longer follow, reply to, mention, gift or send trade offers to the blocker.
// Unblocking deletes the row.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const blockSchema = new Schema(
	{
		blockedId: { required: true, type: Schema.Types.ObjectId },
		blockerId: { required: true, type: Schema.Types.ObjectId },
		createdAt: { default: Date.now, immutable: true, type: Date },
	},
	{ collection: "social_blocks", versionKey: false }
);
// My block list, newest first (settings, the ids every read hides).
blockSchema.index({ blockerId: 1, createdAt: -1, _id: -1 });
blockSchema.index({ blockerId: 1, blockedId: 1 }, { unique: true });
// Who blocked me (refusing a follow, reply, mention or offer to them).
blockSchema.index({ blockedId: 1, blockerId: 1 });

export const BlockModel = defineModel("Block", blockSchema);
export type Block = InferSchemaType<typeof blockSchema>;
