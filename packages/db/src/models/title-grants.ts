// Work package: titles as items (#945).
//
// TitleGrant: the ledger of titles the site hands out by key (a role, a
// subscription, a season result). One row per time a player got the title;
// `removedAt` is set when the site takes it back, and a later grant is a new
// row. The copy itself is an inventory row made through the item gateway;
// `serial` points at it. Written only by apps/server/src/services/titles/grants.ts
// and, once per board title, by history-backfill.ts next to it. All grants of a
// board title share the serial of its one item (#843).
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const titleGrantSchema = new Schema(
	{
		grantedAt: { required: true, type: Date },
		/** Registry key of the title (`@hype/contracts/title-keys`). */
		key: { required: true, type: String },
		/** Set when the site took the title back; null while the player holds it. */
		removedAt: { default: null, type: Date },
		/** The serial of the copy the grant handed out (null if it had none). */
		serial: { default: null, min: 1, type: Number },
		/** What gave it: "role-sync", "staff", "season"... */
		source: { required: true, type: String },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "title_grants", versionKey: false }
);
// One open grant per title and player, so two concurrent grants can never
// both hand out a copy. Closed rows stay as the record.
titleGrantSchema.index(
	{ key: 1, userId: 1 },
	{
		name: "title_grants_active_unique",
		partialFilterExpression: { removedAt: { $type: "null" } },
		unique: true,
	}
);
// A player's titles, open ones first.
titleGrantSchema.index({ userId: 1, removedAt: 1 });
// The holders of one title (role sync, season handover).
titleGrantSchema.index({ key: 1, removedAt: 1 });

export const TitleGrantModel = defineModel("TitleGrant", titleGrantSchema);
export type TitleGrant = InferSchemaType<typeof titleGrantSchema>;
