// Medals as items (#769).
//
// MedalGrant: the ledger of medal items the site handed out, one row per
// player and medal, ever. A medal is never taken back, so the unique key
// makes every grant idempotent: a second grant of the same medal fails on
// the index and the copy is not made twice. The copy itself is an inventory
// row made through the item gateway; `serial` points at it. Written only by
// apps/server/src/services/medals/items.ts.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const medalGrantSchema = new Schema(
	{
		grantedAt: { required: true, type: Date },
		/** The medal id (`@hype/contracts/medal-items`). */
		medal: { required: true, type: String },
		/** The serial of the copy the grant made (null until it is made). */
		serial: { default: null, min: 1, type: Number },
		/** What gave it: "sync" (as it was earned, or caught up) or "backfill". */
		source: { required: true, type: String },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "medal_grants", versionKey: false }
);
// One grant per player and medal: the idempotency key.
medalGrantSchema.index(
	{ medal: 1, userId: 1 },
	{ name: "medal_grants_user_medal_unique", unique: true }
);
// A player's medals.
medalGrantSchema.index({ userId: 1 });

export const MedalGrantModel = defineModel("MedalGrant", medalGrantSchema);
export type MedalGrant = InferSchemaType<typeof medalGrantSchema>;
