// What a Naming Tag and a Description Tag wrote on a copy (#1358,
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

/** Their names, for the lists of what stays with a copy (./items.ts). */
export const OWN_FIELDS = ["customName", "customText"] as const;

/** The two marks as fields of an inventory row, a held row and a parcel item. */
export const itemTagFields = {
	customName: {
		default: undefined,
		type: itemTagSchema(ITEM_TAGS.name.maxLength),
	},
	customText: {
		default: undefined,
		type: itemTagSchema(ITEM_TAGS.description.maxLength),
	},
};
