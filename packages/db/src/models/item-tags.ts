// What a tool item left on one copy that is the owner's own: the kills of a
// Strange copy (#316, bottom of this file), and
// what a Naming Tag and a Description Tag wrote on a copy (#1358,
// @hype/contracts/item-tags): the owner's text and when. Set, replaced and
// cleared only by services/inventory/item-tags.ts and carried like the paint
// (ITEM_COPY_FIELDS, BANK_COPY_FIELDS, parcels), so a traded copy keeps both.
// Absent on every other copy.
import { ITEM_TAGS } from "@hype/contracts/item-tags";
import { Schema } from "mongoose";

/** Mongoose counts UTF-16 units; the service checks the real characters. */
const itemTagSchema = (maxCharacters: number) =>
	new Schema(
		{
			at: { required: true, type: Date },
			text: { maxlength: maxCharacters * 2, required: true, type: String },
		},
		{ _id: false }
	);

/**
 * A Strange copy (#316, @hype/contracts/strange): since when, and its kills.
 * Set by services/inventory/strange.ts, counted by
 * services/game/maps/strange-kills.ts.
 */
const strangeSchema = new Schema(
	{
		at: { required: true, type: Date },
		kills: { default: 0, min: 0, required: true, type: Number },
	},
	{ _id: false }
);

/** Their names, for the lists of what stays with a copy (./items.ts). */
export const OWN_FIELDS = [
	"customName",
	"customText",
	"noResale",
	"strange",
] as const;

/** The marks as fields of an inventory row, a held row and a parcel item. */
export const itemTagFields = {
	customName: {
		default: undefined,
		type: itemTagSchema(ITEM_TAGS.name.maxLength),
	},
	customText: {
		default: undefined,
		type: itemTagSchema(ITEM_TAGS.description.maxLength),
	},
	/** From a repeat set crate: the shop does not buy it (#2038). */
	noResale: { type: Boolean },
	strange: { default: undefined, type: strangeSchema },
};

/** The Strange copies of a player, read for every batch of kills (#316). */
export function strangePlugin(schema: Schema): void {
	schema.index(
		{ userId: 1 },
		{
			name: "userId_1_strange",
			partialFilterExpression: { "strange.at": { $exists: true } },
		}
	);
}
