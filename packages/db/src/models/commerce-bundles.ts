// Work package: commerce. Shop bundles (#314, #1850): items sold together for
// less than one by one. Limits and shapes: @hype/contracts/shop-bundles.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

/* -------------------------------------------------------------------------- */
/* ShopBundle: one bundle. A theme's bundle is made from the theme list, the   */
/* others by staff.                                                            */
/* -------------------------------------------------------------------------- */
const shopBundleSchema = new Schema(
	{
		/** Off: not in the shop, and nobody can buy it. */
		active: { default: true, type: Boolean },
		description: { default: "", type: String },
		items: [
			{
				_id: false,
				itemId: { ref: "StoreItem", required: true, type: ObjectId },
				quantity: { default: 1, min: 1, type: Number },
			},
		],
		name: { required: true, type: String },
		/** Credits (cents) for all of it. */
		price: { min: 1, required: true, type: Number },
		/** Its page, `/shop/bundles/<slug>`. Never changes. */
		slug: { required: true, type: String, unique: true },
		/** Id of the profile theme whose set this is, else null. */
		theme: { default: null, type: String },
	},
	{ collection: "shop_bundles", timestamps: true }
);
// The bundles an item is in (the links on the item's page).
shopBundleSchema.index({ "items.itemId": 1 });

export const ShopBundleModel = defineModel("ShopBundle", shopBundleSchema);
export type ShopBundle = InferSchemaType<typeof shopBundleSchema>;

/* -------------------------------------------------------------------------- */
/* ThemePieceGrant: one theme copy from before its pieces were items (#1850).  */
/* Whoever holds the copy gets the five pieces, once: unique by serial.        */
/* -------------------------------------------------------------------------- */
const themePieceGrantSchema = new Schema(
	{
		/** When the pieces were given; null while the copy is listed, held or offered. */
		givenAt: { default: null, type: Date },
		/** The copy: InventoryItem.serial. */
		serial: { min: 1, required: true, type: Number, unique: true },
		/** Flair id of the theme ("theme-titan"). */
		theme: { required: true, type: String },
	},
	{ collection: "theme_piece_grants", timestamps: true }
);
themePieceGrantSchema.index({ givenAt: 1 });

export const ThemePieceGrantModel = defineModel(
	"ThemePieceGrant",
	themePieceGrantSchema
);
export type ThemePieceGrant = InferSchemaType<typeof themePieceGrantSchema>;
