import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../../lib/model";

const { ObjectId } = Schema.Types;

/**
 * The 2 boosts of a Titan+ member (titantf/titan#429): one row per member and
 * slot, made the first time it is placed. `serverId` null: taken off its
 * server; `placedAt` stays, so the 7 days before it can be placed again keep
 * running. Whether a boost counts is worked out on every read, from the
 * member's Titan+ and the server list.
 */
const serverBoostSchema = new Schema(
	{
		placedAt: { required: true, type: Date },
		serverId: { default: null, ref: "GameServer", type: ObjectId },
		slot: { enum: [1, 2], required: true, type: Number },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "server_boosts", versionKey: false }
);
serverBoostSchema.index({ userId: 1, slot: 1 }, { unique: true });
serverBoostSchema.index({ serverId: 1, placedAt: -1 });

export const ServerBoostModel = defineModel("ServerBoost", serverBoostSchema);
export type ServerBoost = InferSchemaType<typeof serverBoostSchema>;
