// SourceBansComm: an old SourceBans mute or gag (titantf/titan#433), copied
// once from the archive (`legacy_bans_comms`) by apps/server services/admin/
// sourcebans-comms.ts. It is history for the public Ban Board and profiles and
// nothing more: it has its own collection, not `bans`, so no code that keeps
// a player out, syncs Discord or counts staff work can ever read one.
//
// Every field here is shown in public. Never add an address, a staff note, or
// who muted the player.
import { PUBLIC_COMM_TYPES } from "@hype/contracts/public-bans";
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const sourceBansCommSchema = new Schema(
	{
		createdAt: { required: true, type: Date },
		/** When it was to end (unset: permanent). */
		expiresAt: { type: Date },
		permanent: { default: false, type: Boolean },
		reason: { default: "", type: String },
		/** When staff took it back early. */
		revokedAt: { type: Date },
		/** SourceBans `bid`, the import key. */
		sbppId: { required: true, type: Number },
		steamId: { required: true, type: String },
		type: { enum: PUBLIC_COMM_TYPES, required: true, type: String },
	},
	{ collection: "sourcebans_comms", versionKey: false }
);
sourceBansCommSchema.index({ sbppId: 1 }, { unique: true });
sourceBansCommSchema.index({ createdAt: -1, _id: -1 });
sourceBansCommSchema.index({ steamId: 1, createdAt: -1 });

export const SourceBansCommModel = defineModel(
	"SourceBansComm",
	sourceBansCommSchema
);
export type SourceBansComm = InferSchemaType<typeof sourceBansCommSchema>;
