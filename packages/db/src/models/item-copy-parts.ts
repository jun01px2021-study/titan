// Small parts of an inventory copy that more than one model stores: the
// inventory and held rows (./items, which exports them too), gift parcels
// (./parcel-parts) and the item history.
import { ITEM_GIFT_KINDS, ITEM_GIFT_VIAS } from "@hype/contracts/item-origin";
import { TITLE_SIZE_MAX, TITLE_SIZE_MIN } from "@hype/contracts/title-size";
import { Schema } from "mongoose";

const { ObjectId } = Schema.Types;

/**
 * How a copy reached its owner when somebody gave it (#1053): a gift (shop
 * Gift button, Secret Santa, birthday gift), a giveaway prize or a staff
 * grant. Written by the item gateway when the copy is given and carried like
 * the serial (ITEM_COPY_FIELDS, BANK_COPY_FIELDS, parcels), so a traded copy
 * keeps it. Absent on every other copy.
 */
export const itemOriginSchema = new Schema(
	{
		at: { required: true, type: Date },
		/** The buyer of a shop gift, the Santa, the birthday sender, the giveaway host, the staff member. */
		giverId: { ref: "User", type: ObjectId },
		kind: { enum: ITEM_GIFT_KINDS, required: true, type: String },
		via: { enum: ITEM_GIFT_VIAS, type: String },
	},
	{ _id: false }
);

/**
 * A copy wrapped with a Gift Wrap (#1351): a present until its owner
 * unwraps it. Set and cleared only by services/inventory/gift-wrap.ts and
 * carried like the origin (ITEM_COPY_FIELDS, BANK_COPY_FIELDS), so a traded
 * present stays a present. Absent on every other copy.
 */
export const itemWrapSchema = new Schema(
	{
		at: { required: true, type: Date },
		/** Who wrapped it: the "Gifted by" name once someone else unwraps it. */
		by: { ref: "User", required: true, type: ObjectId },
	},
	{ _id: false }
);

/**
 * A name tag or title copy recoloured with a Paint Can (#1357): the can's
 * key (`PAINT_CANS` key or "custom", @hype/contracts/item-paint) and the
 * colour spec it painted ("RRGGBB" or a #1343 gradient spec). Set, replaced
 * and cleared only by services/inventory/paint.ts and carried like the origin
 * (ITEM_COPY_FIELDS, BANK_COPY_FIELDS), so a traded copy keeps its paint.
 * Absent on every other copy.
 */
export const itemPaintSchema = new Schema(
	{
		at: { required: true, type: Date },
		key: { required: true, type: String },
		spec: { required: true, type: String },
	},
	{ _id: false }
);

/**
 * A title copy resized with a Title Resizer (#1676): its size above the head
 * in percent of the normal one (@hype/contracts/title-size). Set, replaced
 * and cleared only by services/inventory/title-size.ts and carried like the
 * paint, so a traded title keeps its size. Absent on every other copy.
 */
export const itemTitleSizeSchema = new Schema(
	{
		at: { required: true, type: Date },
		percent: {
			max: TITLE_SIZE_MAX,
			min: TITLE_SIZE_MIN,
			required: true,
			type: Number,
		},
	},
	{ _id: false }
);
