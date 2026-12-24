// "Interested" (#1922): one row per player and thing they would play, a
// server, a playlist or a mission (apps/server/src/services/servers/interested).
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const serverInterestSchema = new Schema(
	{
		createdAt: { required: true, type: Date },
		/** It ends by itself then. Reads check it too: the cleanup runs late. */
		expiresAt: { required: true, type: Date },
		steamId: { required: true, type: String },
		/** `interestedKey` (packages/contracts/src/interested.ts). */
		target: { required: true, type: String },
		/** When this player got the notice; null until enough are interested. */
		toldAt: { default: null, type: Date },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "server_interests", timestamps: false }
);
serverInterestSchema.index({ target: 1, userId: 1 }, { unique: true });
serverInterestSchema.index({ target: 1, expiresAt: 1 });
serverInterestSchema.index({ userId: 1 });
// Joining or leaving a server ends all of a player's.
serverInterestSchema.index({ steamId: 1 });
serverInterestSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const ServerInterestModel = defineModel(
	"ServerInterest",
	serverInterestSchema
);
export type ServerInterest = InferSchemaType<typeof serverInterestSchema>;
