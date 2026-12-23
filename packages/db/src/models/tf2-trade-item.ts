// The items, prices and wants inside a trading post (./tf2-trading), as Mongo
// sub-documents typed by the contracts.

import { WEARS } from "@hype/contracts/tf2-items/skin";
import type { ItemSpec } from "@hype/contracts/tf2-trading/item-spec";
import {
	KILLSTREAK_TIERS,
	QUALITIES,
	TF2_CLASSES,
} from "@hype/contracts/tf2-trading/item-spec";
import type {
	DescribedItem,
	OwnedItem,
} from "@hype/contracts/tf2-trading/items";
import { WANT_KINDS, type Want } from "@hype/contracts/tf2-trading/listing";
import type { Price } from "@hype/contracts/tf2-trading/price";
import { Schema } from "mongoose";

/** Attributes left out of a spec are left out of the document ("any"). */
const itemSpecSchema = new Schema<ItemSpec>(
	{
		australium: { type: Boolean },
		craftable: { type: Boolean },
		craftNumber: { type: Number },
		defindex: { required: true, type: Number },
		effect: { type: Number },
		elevatedStrange: { type: Boolean },
		festivized: { type: Boolean },
		killstreak: { enum: KILLSTREAK_TIERS, type: Number },
		paint: { type: Number },
		quality: { enum: QUALITIES, type: String },
		skin: { type: Number },
		wear: { enum: WEARS, type: Number },
	},
	{ _id: false }
);

const describedItemFields = {
	classes: [{ enum: TF2_CLASSES, type: String }],
	/** Empty while the item has no picture: `required` would refuse that. */
	iconUrl: { default: "", type: String },
	name: { required: true, type: String },
	spec: { required: true, type: itemSpecSchema },
};

export const describedItemSchema = new Schema<DescribedItem>(
	describedItemFields,
	{
		_id: false,
	}
);

export const ownedItemSchema = new Schema<OwnedItem>(
	{
		...describedItemFields,
		assetId: { required: true, type: String },
		tradable: { required: true, type: Boolean },
	},
	{ _id: false }
);

/** Keys and metal in scrap, both whole numbers (see contracts price.ts). */
export const priceSchema = new Schema<Price>(
	{
		keys: { min: 0, required: true, type: Number, validate: Number.isInteger },
		scrap: { min: 0, required: true, type: Number, validate: Number.isInteger },
	},
	{ _id: false }
);

/** One sub-document for both kinds of want; `kind` says which fields are set. */
export const wantSchema = new Schema<Want>(
	{
		item: { type: describedItemSchema },
		kind: { enum: WANT_KINDS, required: true, type: String },
		quantity: { min: 1, type: Number },
		text: { type: String },
	},
	{ _id: false }
);
