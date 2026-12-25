// Shadow bans (#261): one row per ban, kept as the player's history.
//
// It is in force until `expiresAt` or until staff lift it (`liftedAt`), so
// nothing has to run when it ends. A collection of its own and not a kind of
// `bans`: that one is read by public pages, emails and the sign-in lock, and
// nobody but staff may see these. Limits live in `@hype/contracts/shadow-bans`.
// Written only by apps/server/src/services/admin/shadow-bans.ts, read by staff
// (./shadow-ban-views.ts there) and by the game servers' `shadowBan` section
// (apps/server/src/services/game/server-admin/shadow-ban.ts).
import { SHADOW_BAN_LIMITS } from "@hype/contracts/shadow-bans";
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const shadowBanSchema = new Schema(
	{
		createdAt: { required: true, type: Date },
		expiresAt: { required: true, type: Date },
		issuedById: { ref: "User", required: true, type: ObjectId },
		liftedAt: { default: null, type: Date },
		liftedById: { default: null, ref: "User", type: ObjectId },
		liftReason: {
			default: null,
			maxlength: SHADOW_BAN_LIMITS.maxLiftReason,
			type: String,
		},
		reason: {
			maxlength: SHADOW_BAN_LIMITS.maxReason,
			required: true,
			type: String,
		},
		steamId: { required: true, type: String },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "shadow_bans" }
);
shadowBanSchema.index({ userId: 1, createdAt: -1 });
// The game servers look a player up by SteamID64.
shadowBanSchema.index({ steamId: 1, createdAt: -1 });

export const ShadowBanModel = defineModel("ShadowBan", shadowBanSchema);
export type ShadowBanDoc = InferSchemaType<typeof shadowBanSchema>;
